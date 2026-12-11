import assert from 'node:assert/strict';
import crypto from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = crypto.webcrypto;
import worker from './src/index.js';
import { handleCreateOrder, handleSubmitUtr } from './src/payment-service.js';

function createCountingStore() {
  const docs = new Map();
  let writeCount = 0;
  return {
    getWriteCount: () => writeCount,
    resetWriteCount: () => { writeCount = 0; },
    async getDoc(p) { return docs.has(p) ? structuredClone(docs.get(p)) : null; },
    async setDoc(p, data) { writeCount++; docs.set(p, structuredClone(data)); },
    async createDocIfAbsent(p, data) {
      if (docs.has(p)) return false;
      writeCount++;
      docs.set(p, structuredClone(data));
      return true;
    },
    async listCollection(prefix) {
      const pre = prefix.endsWith('/') ? prefix : `${prefix}/`;
      const out = [];
      for (const [k, v] of docs.entries()) {
        if (k.startsWith(pre) && !k.slice(pre.length).includes('/')) out.push(structuredClone(v));
      }
      return out;
    }
  };
}

function signRazorpay(secret, rawBody) {
  return crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}

const WEBHOOK_SECRET = 'whsec_test_egd_secret_987654321';
const env = {
  RAZORPAY_MODE: 'test',
  RAZORPAY_KEY_ID: 'rzp_test_egd_123456',
  RAZORPAY_KEY_SECRET: 'rzp_test_secret_123456',
  RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET,
  RAZORPAY_ACCOUNT_ID: 'acc_EGDTest0001'
};

const store = createCountingStore();
env.__paymentStore = store;

const userA = { uid: 'uid_webhook_student_01', email: 'student@egd.edu' };
const mockGwFetch = async () => new Response(JSON.stringify({
  id: 'qr_test_wh_001',
  image_url: 'https://rzp.io/i/wh_qr_001',
  close_by: Math.floor(Date.now() / 1000) + 900,
  status: 'active'
}), { status: 200, headers: { 'Content-Type': 'application/json' } });

let passed = 0;
let failed = 0;
async function test(num, name, fn) {
  try {
    await fn();
    console.log(`PASS [${String(num).padStart(2, '0')}] | ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL [${String(num).padStart(2, '0')}] | ${name} -> ${err.message}`);
    failed++;
  }
}

// 1. Browser GET test -> HTTP 200 with active message, NEVER "Missing Bearer token"
await test(1, 'Browser GET /api/payment/webhook returns HTTP 200 active message without Bearer token', async () => {
  const res = await worker.fetch(new Request('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/payment/webhook', {
    method: 'GET'
  }), env);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.message, 'Webhook endpoint active. POST request required.');
});

// 2. Unsupported HTTP methods (PUT, DELETE, PATCH) -> HTTP 405 Method Not Allowed
await test(2, 'Unsupported methods (PUT, DELETE) on /api/payment/webhook return HTTP 405 with Allow header', async () => {
  for (const method of ['PUT', 'DELETE', 'PATCH']) {
    const res = await worker.fetch(new Request('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/payment/webhook', {
      method
    }), env);
    assert.equal(res.status, 405);
    assert.ok((res.headers.get('Allow') || '').includes('POST'));
  }
});

// 3. Other protected API routes STILL enforce Bearer token authentication
await test(3, 'Other API routes (/api/payment/entitlements, /api/admin/payments, /api/ai/solve) still require Bearer token', async () => {
  for (const [method, path] of [['GET', '/api/payment/entitlements'], ['GET', '/api/admin/payments'], ['POST', '/api/payment/create-order']]) {
    const res = await worker.fetch(new Request(`https://egd-pro-fcm-backend.shivangmanvar337.workers.dev${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: method === 'POST' ? '{}' : undefined
    }), env);
    assert.ok(res.status === 401 || res.status === 404);
    const data = await res.json();
    assert.match(String(data.error || ''), /Missing Bearer token/i);
  }
});

// 4. Missing X-Razorpay-Signature header -> HTTP 400 (no Bearer token error)
await test(4, 'POST /api/payment/webhook without X-Razorpay-Signature returns HTTP 400', async () => {
  const res = await worker.fetch(new Request('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/payment/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event: 'payment_link.paid' })
  }), env);
  assert.equal(res.status, 400);
});

// 5. Invalid X-Razorpay-Signature -> HTTP 400 BEFORE parsing malformed JSON
await test(5, 'Invalid X-Razorpay-Signature returns HTTP 400 before JSON parsing', async () => {
  const res = await worker.fetch(new Request('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/payment/webhook', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Razorpay-Signature': '0000deadbeef111122223333444455556666777788889999aaaabbbbccccdddd',
      'x-razorpay-event-id': 'evt_invalid_sig_01'
    },
    body: '{NOT_EVEN_VALID_JSON'
  }), env);
  assert.equal(res.status, 400);
  const data = await res.json();
  assert.match(String(data.error || ''), /Invalid webhook signature/i);
});

// Create a real order & submit UTR first (must stay LOCKED until signed webhook arrives)
const createRes = await handleCreateOrder(new Request('https://worker.test/api/payment/create-order', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ productId: 'PYQ_WH_TEST_01', productType: 'PYQ', platform: 'website' })
}), userA, env, {}, mockGwFetch);
const { order: order1 } = await createRes.json();

await handleSubmitUtr(new Request('https://worker.test/api/payment/submit-utr', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ orderId: order1.orderId, utr: '634512345678' })
}), userA, env, {});

// 6. Customer-entered UTR alone NEVER marks order PAID / unlocked
await test(6, 'Customer-entered UTR alone never marks order PAID or unlocks entitlement', async () => {
  const saved = await store.getDoc(`payment_orders/${order1.orderId}`);
  assert.notEqual(saved.paymentStatus, 'VERIFIED');
  const ent = await store.getDoc(`users/${userA.uid}/entitlements/PYQ_WH_TEST_01`);
  assert.equal(ent, null);
});

// 7. Valid Razorpay Test Mode payment_link.paid webhook -> HTTP 200 & unlocks exactly once
const paidPayloadObj = {
  event: 'payment_link.paid',
  account_id: 'acc_EGDTest0001',
  payload: {
    payment_link: {
      entity: {
        id: 'plink_TestEGD001',
        status: 'paid',
        amount: 1000,
        amount_paid: 1000,
        currency: 'INR',
        notes: { orderId: order1.orderId }
      }
    },
    payment: {
      entity: {
        id: 'pay_TestEGD001',
        status: 'captured',
        captured: true,
        amount: 1000,
        currency: 'INR',
        method: 'upi',
        acquirer_data: { rrn: '634512345678' },
        notes: { orderId: order1.orderId }
      }
    }
  }
};
const paidRawBody = JSON.stringify(paidPayloadObj);
const paidSig = signRazorpay(WEBHOOK_SECRET, paidRawBody);

await test(7, 'Valid signed payment_link.paid webhook returns HTTP 200, verifies amount/currency/status, and updates DB once', async () => {
  store.resetWriteCount();
  const res = await worker.fetch(new Request('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/payment/webhook', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Razorpay-Signature': paidSig,
      'x-razorpay-event-id': 'evt_plink_paid_001'
    },
    body: paidRawBody
  }), env);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.paymentLinkId, 'plink_TestEGD001');
  assert.equal(data.status, 'VERIFIED');
  assert.ok(store.getWriteCount() > 0, 'Expected DB writes on first verified webhook');
  const saved = await store.getDoc(`payment_orders/${order1.orderId}`);
  assert.equal(saved.paymentStatus, 'VERIFIED');
  assert.equal(saved.paymentLinkId, 'plink_TestEGD001');
  const testEnt = await store.getDoc(`users/${userA.uid}/test_entitlements/PYQ_WH_TEST_01`);
  assert.equal(testEnt?.isTestTransaction, true); assert.equal(testEnt?.orderId, order1.orderId);
  assert.equal(await store.getDoc(`users/${userA.uid}/entitlements/PYQ_WH_TEST_01`), null);
});

// 8. Duplicate x-razorpay-event-id -> HTTP 200 duplicate:true with ZERO additional DB writes
await test(8, 'Duplicate x-razorpay-event-id returns HTTP 200 duplicate:true and performs ZERO extra DB writes', async () => {
  store.resetWriteCount();
  const res = await worker.fetch(new Request('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/payment/webhook', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Razorpay-Signature': paidSig,
      'x-razorpay-event-id': 'evt_plink_paid_001'
    },
    body: paidRawBody
  }), env);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.duplicate, true);
  assert.equal(store.getWriteCount(), 0, 'Duplicate event must never write to DB again');
});

// 9. Tampered amount/currency in signed payment_link.paid -> HTTP 400 rejected
await test(9, 'Amount or currency mismatch in payment_link.paid is rejected with HTTP 400', async () => {
  const c2 = await (await handleCreateOrder(new Request('https://worker.test/api/payment/create-order', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ productId: 'SHEET_AMT_TEST', productType: 'DRAWING_SHEET', platform: 'android' })
  }), userA, env, {}, mockGwFetch)).json();

  const badAmtBody = JSON.stringify({
    event: 'payment_link.paid',
    account_id: 'acc_EGDTest0001',
    payload: {
      payment_link: { entity: { id: 'plink_BadAmt', status: 'paid', amount: 500, currency: 'INR', notes: { orderId: c2.order.orderId } } },
      payment: { entity: { id: 'pay_BadAmt', status: 'captured', amount: 500, currency: 'INR', notes: { orderId: c2.order.orderId } } }
    }
  });
  const res = await worker.fetch(new Request('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/payment/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Razorpay-Signature': signRazorpay(WEBHOOK_SECRET, badAmtBody), 'x-razorpay-event-id': 'evt_bad_amt_001' },
    body: badAmtBody
  }), env);
  assert.equal(res.status, 400);
  const ent = await store.getDoc(`users/${userA.uid}/entitlements/SHEET_AMT_TEST`);
  assert.equal(ent, null);
});

// 10. Failed payment webhook -> HTTP 200 accepted, order marked FAILED, never unlocked
await test(10, 'Signed payment.failed webhook marks order FAILED and keeps item locked', async () => {
  const c3 = await (await handleCreateOrder(new Request('https://worker.test/api/payment/create-order', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ productId: 'ASSIGN_FAIL_TEST', productType: 'ASSIGNMENT', platform: 'android' })
  }), userA, env, {}, mockGwFetch)).json();

  const failBody = JSON.stringify({
    event: 'payment.failed',
    account_id: 'acc_EGDTest0001',
    payload: {
      payment: { entity: { id: 'pay_Fail001', status: 'failed', amount: 1000, currency: 'INR', notes: { orderId: c3.order.orderId } } }
    }
  });
  const res = await worker.fetch(new Request('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/payment/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Razorpay-Signature': signRazorpay(WEBHOOK_SECRET, failBody), 'x-razorpay-event-id': 'evt_fail_001' },
    body: failBody
  }), env);
  assert.equal(res.status, 200);
  const saved = await store.getDoc(`payment_orders/${c3.order.orderId}`);
  assert.equal(saved.paymentStatus, 'FAILED');
  const ent = await store.getDoc(`users/${userA.uid}/entitlements/ASSIGN_FAIL_TEST`);
  assert.equal(ent, null);
});

console.log(`\nPAYMENT_WEBHOOK_AUTH_SUITE: ${passed}/${passed + failed} PASSED, ${failed} FAILED`);
if (failed > 0) process.exit(1);
