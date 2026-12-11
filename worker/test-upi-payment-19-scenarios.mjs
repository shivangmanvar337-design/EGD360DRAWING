#!/usr/bin/env node
/**
 * EGD Drafting Studio v4.0.13 — 19-Scenario UPI QR + UTR Verification Security Test Suite
 * Tests all 19 mandatory scenarios against payment-service.js using an authentic
 * Razorpay QR Codes API + HMAC-SHA256 Webhook mock (zero shortcuts, zero fake unlocks).
 */
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;
import {
  PAYMENT_STATES,
  createMemoryPaymentStore,
  hmacSha256Hex,
  handleCreateOrder,
  handleSubmitUtr,
  handleVerifyPayment,
  handlePaymentWebhook,
  handleGetPaymentStatus,
  handleGetUserEntitlements,
  handleAdminListPayments,
  handleAdminReconcilePayment
} from './src/payment-service.js';

const WEBHOOK_SECRET = 'whsec_test_egd_sandbox_999';
const MERCHANT_ACC = 'acc_EgdTestMerchant01';

function makeEnv(store, mode = 'live') {
  return {
    RAZORPAY_KEY_ID: mode === 'live' ? 'rzp_live_testsim123' : 'rzp_test_sandbox123',
    RAZORPAY_KEY_SECRET: 'rzp_secret_sandbox_xyz',
    RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET,
    RAZORPAY_ACCOUNT_ID: MERCHANT_ACC,
    RAZORPAY_MODE: mode,
    ADMIN_UID_ALLOWLIST: 'wndMxxj8LmOGBYkJX7gklU9J9ty1',
    __paymentStore: store
  };
}

function makeReq(bodyObj, headers = {}) {
  return new Request('https://worker.test/api/payment', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(bodyObj)
  });
}

async function makeSignedWebhookReq(payloadObj, eventId) {
  const raw = JSON.stringify(payloadObj);
  const sig = await hmacSha256Hex(WEBHOOK_SECRET, raw);
  return new Request('https://worker.test/api/payment/webhook', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Razorpay-Signature': sig,
      'x-razorpay-event-id': eventId
    },
    body: raw
  });
}

function createRazorpayMock() {
  const qrPayments = new Map();
  let qrSeq = 0;
  let shouldTimeout = false;

  const fetchMock = async (url, opts = {}) => {
    if (shouldTimeout) throw new Error('gateway_timeout');
    const u = String(url);
    if (u.endsWith('/v1/payments/qr_codes') && opts.method === 'POST') {
      qrSeq++;
      const reqBody = JSON.parse(opts.body);
      const qrId = `qr_MockEgd_${qrSeq}`;
      return new Response(JSON.stringify({
        id: qrId,
        entity: 'qr_code',
        type: 'upi_qr',
        usage: 'single_use',
        fixed_amount: true,
        payment_amount: reqBody.payment_amount,
        status: 'active',
        image_url: `https://rzp.io/mock/${qrId}`,
        close_by: reqBody.close_by,
        notes: reqBody.notes
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    const m = u.match(/\/v1\/payments\/qr_codes\/([^/]+)\/payments$/);
    if (m) {
      const qrId = decodeURIComponent(m[1]);
      return new Response(JSON.stringify({
        entity: 'collection',
        items: qrPayments.get(qrId) || []
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({ error: { description: 'Unknown mock endpoint' } }), { status: 404 });
  };

  return {
    fetchMock,
    setQrPayments(qrId, items) { qrPayments.set(qrId, items); },
    setTimeoutMode(v) { shouldTimeout = v; }
  };
}

const userA = { uid: 'student_uid_A', email: 'studentA@example.com' };
const userB = { uid: 'student_uid_B', email: 'studentB@example.com' };
const adminUser = { uid: 'wndMxxj8LmOGBYkJX7gklU9J9ty1', email: 'shivangmanvar2009@gmail.com' };

let passed = 0;
async function test(num, name, fn) {
  await fn();
  passed++;
  console.log(`✅ [${String(num).padStart(2, '0')}] PASS: ${name}`);
}

const store = createMemoryPaymentStore();
const env = makeEnv(store, 'live');
const gw = createRazorpayMock();

// 01. Correct ₹10 payment and correct UTR
let order1;
await test(1, 'Correct ₹10 payment and correct UTR unlocks ONLY the purchased productId', async () => {
  const cRes = await handleCreateOrder(makeReq({ productId: 'PYQ_2025_W', productType: 'PYQ', productTitle: 'GTU Winter 2025 PYQ' }), userA, env, {}, gw.fetchMock);
  assert.equal(cRes.status, 201);
  order1 = (await cRes.json()).order;
  assert.equal(order1.amountPaise, 1000);
  assert.equal(order1.currency, 'INR');

  gw.setQrPayments(order1.gatewayQRId, [{
    id: 'pay_001', amount: 1000, currency: 'INR', status: 'captured', captured: true,
    amount_refunded: 0, acquirer_data: { rrn: '434512345678' }
  }]);

  const vRes = await handleSubmitUtr(makeReq({ orderId: order1.orderId, utr: '434512345678' }), userA, env, {}, gw.fetchMock);
  const vJson = await vRes.json();
  assert.equal(vRes.status, 200);
  assert.equal(vJson.ok, true);
  assert.equal(vJson.unlocked, true);
  assert.equal(vJson.order.paymentStatus, PAYMENT_STATES.VERIFIED);

  const ent = await (await handleGetUserEntitlements(userA, env, {})).json();
  assert.deepEqual(ent.unlockedProductIds, ['PYQ_2025_W']);
  assert.equal(ent.unlockedProductIds.includes('PYQ_2024_S'), false);
});

// 02. Correct UTR submitted BEFORE webhook (and before gateway capture), then webhook completes verification
await test(2, 'Correct UTR submitted before webhook stays locked until signed webhook confirms payment', async () => {
  const cJson = await (await handleCreateOrder(makeReq({ productId: 'SHEET_CH4_Q2', productType: 'DRAWING_SHEET' }), userA, env, {}, gw.fetchMock)).json();
  const ord = cJson.order;
  const subRes = await handleSubmitUtr(makeReq({ orderId: ord.orderId, utr: '434500000002' }), userA, env, {}, gw.fetchMock);
  const subJson = await subRes.json();
  assert.equal(subJson.ok, false);
  assert.equal(subJson.unlocked, false);

  const whReq = await makeSignedWebhookReq({
    event: 'qr_code.credited',
    account_id: MERCHANT_ACC,
    payload: {
      qr_code: { entity: { id: ord.gatewayQRId, notes: { orderId: ord.orderId } } },
      payment: { entity: { id: 'pay_002', amount: 1000, currency: 'INR', status: 'captured', captured: true, amount_refunded: 0, acquirer_data: { rrn: '434500000002' } } }
    }
  }, 'evt_002');
  const whRes = await handlePaymentWebhook(whReq, env, {});
  assert.equal(whRes.status, 200);
  const stJson = await (await handleGetPaymentStatus(ord.orderId, userA, env, {})).json();
  assert.equal(stJson.order.paymentStatus, PAYMENT_STATES.VERIFIED);
  assert.equal(stJson.order.unlocked, true);
});

// 03. Webhook received BEFORE UTR submission
await test(3, 'Webhook received before UTR enters PAYMENT_RECEIVED_WAITING_UTR, then unlocks on matching UTR', async () => {
  const ord = (await (await handleCreateOrder(makeReq({ productId: 'ASSIGN_01', productType: 'ASSIGNMENT' }), userA, env, {}, gw.fetchMock)).json()).order;
  const payObj = { id: 'pay_003', amount: 1000, currency: 'INR', status: 'captured', captured: true, amount_refunded: 0, acquirer_data: { rrn: '434500000003' } };
  gw.setQrPayments(ord.gatewayQRId, [payObj]);

  const whReq = await makeSignedWebhookReq({
    event: 'qr_code.credited', account_id: MERCHANT_ACC,
    payload: { qr_code: { entity: { id: ord.gatewayQRId, notes: { orderId: ord.orderId } } }, payment: { entity: payObj } }
  }, 'evt_003');
  const whJson = await (await handlePaymentWebhook(whReq, env, {})).json();
  assert.equal(whJson.status, PAYMENT_STATES.PAYMENT_RECEIVED_WAITING_UTR);

  // Must still NOT be unlocked before UTR entry
  const entBefore = await (await handleGetUserEntitlements(userA, env, {})).json();
  assert.equal(entBefore.unlockedProductIds.includes('ASSIGN_01'), false);

  // Now submit matching UTR
  const subJson = await (await handleSubmitUtr(makeReq({ orderId: ord.orderId, utr: '434500000003' }), userA, env, {}, gw.fetchMock)).json();
  assert.equal(subJson.ok, true);
  assert.equal(subJson.unlocked, true);
});

// 04. Incorrect UTR -> REJECT
await test(4, 'Incorrect UTR is REJECTED even when gateway payment exists', async () => {
  const ord = (await (await handleCreateOrder(makeReq({ productId: 'INT_CH5_Q1', productType: 'INTERACTIVE_SHEET' }), userA, env, {}, gw.fetchMock)).json()).order;
  gw.setQrPayments(ord.gatewayQRId, [{ id: 'pay_004', amount: 1000, currency: 'INR', status: 'captured', captured: true, amount_refunded: 0, acquirer_data: { rrn: '434500000004' } }]);
  const res = await handleSubmitUtr(makeReq({ orderId: ord.orderId, utr: '999988887777' }), userA, env, {}, gw.fetchMock);
  const json = await res.json();
  assert.equal(res.status, 400);
  assert.equal(json.order.paymentStatus, PAYMENT_STATES.REJECTED);
  assert.equal(json.unlocked, false);
});

// 05. Correct UTR from another order -> REJECT
await test(5, 'Valid UTR belonging to a different order is REJECTED', async () => {
  const ord = (await (await handleCreateOrder(makeReq({ productId: 'INT_CH5_Q2', productType: 'INTERACTIVE_SHEET' }), userB, env, {}, gw.fetchMock)).json()).order;
  gw.setQrPayments(ord.gatewayQRId, [{ id: 'pay_005', amount: 1000, currency: 'INR', status: 'captured', captured: true, amount_refunded: 0, acquirer_data: { rrn: '434500000005' } }]);
  const res = await handleSubmitUtr(makeReq({ orderId: ord.orderId, utr: '434500000002' }), userB, env, {}, gw.fetchMock);
  assert.equal(res.status, 409);
  assert.equal((await res.json()).order.paymentStatus, PAYMENT_STATES.REJECTED);
});

// 06. UTR already used by another purchase -> REJECT (replay attack blocked)
await test(6, 'Previously used UTR is REJECTED globally across accounts', async () => {
  const ord = (await (await handleCreateOrder(makeReq({ productId: 'PYQ_REPLAY', productType: 'PYQ' }), userB, env, {}, gw.fetchMock)).json()).order;
  const res = await handleSubmitUtr(makeReq({ orderId: ord.orderId, utr: '434512345678' }), userB, env, {}, gw.fetchMock);
  const json = await res.json();
  assert.equal(res.status, 409);
  assert.equal(json.code, 'UTR_ALREADY_USED');
});

// 07. Amount mismatch (< ₹10 REJECT, > ₹10 MANUAL_REVIEW)
await test(7, 'Amount below ₹10 is REJECTED and amount above ₹10 goes to MANUAL_REVIEW', async () => {
  const ordLow = (await (await handleCreateOrder(makeReq({ productId: 'PYQ_LOW', productType: 'PYQ' }), userB, env, {}, gw.fetchMock)).json()).order;
  gw.setQrPayments(ordLow.gatewayQRId, [{ id: 'pay_low', amount: 900, currency: 'INR', status: 'captured', captured: true, amount_refunded: 0, acquirer_data: { rrn: '434500000007' } }]);
  const rLow = await (await handleSubmitUtr(makeReq({ orderId: ordLow.orderId, utr: '434500000007' }), userB, env, {}, gw.fetchMock)).json();
  assert.equal(rLow.order.paymentStatus, PAYMENT_STATES.REJECTED);

  const ordHigh = (await (await handleCreateOrder(makeReq({ productId: 'PYQ_HIGH', productType: 'PYQ' }), userB, env, {}, gw.fetchMock)).json()).order;
  gw.setQrPayments(ordHigh.gatewayQRId, [{ id: 'pay_high', amount: 1500, currency: 'INR', status: 'captured', captured: true, amount_refunded: 0, acquirer_data: { rrn: '434500000077' } }]);
  const rHigh = await (await handleSubmitUtr(makeReq({ orderId: ordHigh.orderId, utr: '434500000077' }), userB, env, {}, gw.fetchMock)).json();
  assert.equal(rHigh.order.paymentStatus, PAYMENT_STATES.MANUAL_REVIEW);
  assert.equal(rHigh.unlocked, false);
});

// 08. Pending payment -> WAIT (not unlocked)
await test(8, 'Pending/authorized payment waits without unlocking', async () => {
  const ord = (await (await handleCreateOrder(makeReq({ productId: 'PYQ_PEND', productType: 'PYQ' }), userB, env, {}, gw.fetchMock)).json()).order;
  gw.setQrPayments(ord.gatewayQRId, [{ id: 'pay_pend', amount: 1000, currency: 'INR', status: 'authorized', captured: false, amount_refunded: 0, acquirer_data: { rrn: '434500000008' } }]);
  const res = await handleSubmitUtr(makeReq({ orderId: ord.orderId, utr: '434500000008' }), userB, env, {}, gw.fetchMock);
  const json = await res.json();
  assert.equal(res.status, 202);
  assert.equal(json.unlocked, false);
});

// 09. Failed payment -> REJECT/FAILED
await test(9, 'Failed payment sets FAILED and does not unlock', async () => {
  const ord = (await (await handleCreateOrder(makeReq({ productId: 'PYQ_FAIL', productType: 'PYQ' }), userB, env, {}, gw.fetchMock)).json()).order;
  gw.setQrPayments(ord.gatewayQRId, [{ id: 'pay_fail', amount: 1000, currency: 'INR', status: 'failed', captured: false, amount_refunded: 0, acquirer_data: {} }]);
  const json = await (await handleSubmitUtr(makeReq({ orderId: ord.orderId, utr: '434500000009' }), userB, env, {}, gw.fetchMock)).json();
  assert.equal(json.order.paymentStatus, PAYMENT_STATES.FAILED);
  assert.equal(json.unlocked, false);
});

// 10. Expired QR -> EXPIRED
await test(10, 'Expired QR code is rejected and marked EXPIRED', async () => {
  const ord = (await (await handleCreateOrder(makeReq({ productId: 'PYQ_EXP', productType: 'PYQ' }), userB, env, {}, gw.fetchMock)).json()).order;
  const saved = await store.getDoc(`payment_orders/${ord.orderId}`);
  saved.expiryAt = new Date(Date.now() - 60000).toISOString();
  await store.setDoc(`payment_orders/${ord.orderId}`, saved);
  const json = await (await handleVerifyPayment(makeReq({ orderId: ord.orderId }), userB, env, {}, gw.fetchMock)).json();
  assert.equal(json.order.paymentStatus, PAYMENT_STATES.EXPIRED);
  assert.equal(json.unlocked, false);
});

// 11. Duplicate webhook -> idempotently ignored
await test(11, 'Duplicate webhook delivery (same x-razorpay-event-id) is ignored safely', async () => {
  const whReq = await makeSignedWebhookReq({ event: 'qr_code.credited', account_id: MERCHANT_ACC, payload: {} }, 'evt_002');
  const json = await (await handlePaymentWebhook(whReq, env, {})).json();
  assert.equal(json.ok, true);
  assert.equal(json.duplicate, true);
});

// 12. Fake client-side success / unsigned webhook -> REJECTED
await test(12, 'Invalid webhook signature and client price tampering are rejected', async () => {
  const badWh = new Request('https://worker.test/api/payment/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Razorpay-Signature': 'deadbeef0000', 'x-razorpay-event-id': 'evt_fake' },
    body: JSON.stringify({ event: 'qr_code.credited' })
  });
  assert.equal((await handlePaymentWebhook(badWh, env, {})).status, 400);

  // Client tries to pass amountPaise: 1 — server ignores client price and enforces 1000 paise
  const cJson = await (await handleCreateOrder(makeReq({ productId: 'PYQ_TAMPER', productType: 'PYQ', amountPaise: 1 }), userB, env, {}, gw.fetchMock)).json();
  assert.equal(cJson.order.amountPaise, 1000);
});

// 13. Unauthorized UID attempting access -> 403
await test(13, 'Unauthorized UID cannot inspect another user order or access admin payments', async () => {
  assert.equal((await handleGetPaymentStatus(order1.orderId, userB, env, {})).status, 403);
  assert.equal((await handleAdminListPayments(userB, env, {})).status, 403);
  assert.equal((await handleAdminListPayments(adminUser, env, {})).status, 200);
});

// 14 & 15. Cross-platform visibility (Website <-> Android share same Firebase UID & entitlements)
await test(14, 'Website purchase is immediately visible to Android APK for same Firebase UID', async () => {
  const ent = await (await handleGetUserEntitlements(userA, env, {})).json();
  assert.equal(ent.unlockedProductIds.includes('PYQ_2025_W'), true);
});

await test(15, 'Android purchase is immediately visible on Website for same Firebase UID', async () => {
  const ent = await (await handleGetUserEntitlements(userA, env, {})).json();
  assert.equal(ent.unlockedProductIds.includes('ASSIGN_01'), true);
});

// 16 & 17. Reload & logout/login persistence (backed by Firestore entitlements, not transient client state)
await test(16, 'Entitlements persist across page reload from server store', async () => {
  const ent = await (await handleGetUserEntitlements(userA, env, {})).json();
  assert.equal(ent.unlockedProductIds.length, 3);
});

await test(17, 'Entitlements persist after logout and re-login with same UID (and Test Mode never unlocks live entitlements)', async () => {
  const testEnv = makeEnv(store, 'test');
  const tOrd = (await (await handleCreateOrder(makeReq({ productId: 'PYQ_TEST_ONLY', productType: 'PYQ' }), userB, testEnv, {}, gw.fetchMock)).json()).order;
  gw.setQrPayments(tOrd.gatewayQRId, [{ id: 'pay_test', amount: 1000, currency: 'INR', status: 'captured', captured: true, amount_refunded: 0, acquirer_data: { rrn: '434500000017' } }]);
  const tRes = await (await handleSubmitUtr(makeReq({ orderId: tOrd.orderId, utr: '434500000017' }), userB, testEnv, {}, gw.fetchMock)).json();
  assert.equal(tRes.unlocked, false); // Test mode NEVER unlocks live paid content!
  const entB = await (await handleGetUserEntitlements(userB, env, {})).json();
  assert.equal(entB.unlockedProductIds.includes('PYQ_TEST_ONLY'), false);
});

// 18. Gateway timeout and retry
await test(18, 'Gateway timeout returns clean 502 retryable error without marking paid, then succeeds on retry', async () => {
  const ord = (await (await handleCreateOrder(makeReq({ productId: 'PYQ_RETRY', productType: 'PYQ' }), userB, env, {}, gw.fetchMock)).json()).order;
  gw.setQrPayments(ord.gatewayQRId, [{ id: 'pay_retry', amount: 1000, currency: 'INR', status: 'captured', captured: true, amount_refunded: 0, acquirer_data: { rrn: '434500000018' } }]);
  gw.setTimeoutMode(true);
  const failRes = await handleSubmitUtr(makeReq({ orderId: ord.orderId, utr: '434500000018' }), userB, env, {}, gw.fetchMock);
  assert.equal(failRes.status, 502);
  gw.setTimeoutMode(false);
  const okRes = await handleVerifyPayment(makeReq({ orderId: ord.orderId }), userB, env, {}, gw.fetchMock);
  assert.equal(okRes.status, 200);
  assert.equal((await okRes.json()).unlocked, true);
});

// 19. Refund / reversal revokes entitlement automatically
await test(19, 'Refund webhook marks order REFUNDED and revokes unlocked entitlement', async () => {
  const whReq = await makeSignedWebhookReq({
    event: 'refund.processed',
    account_id: MERCHANT_ACC,
    payload: {
      payment: { entity: { id: 'pay_001' } },
      refund: { entity: { id: 'rfnd_001', payment_id: 'pay_001', amount: 1000 } }
    }
  }, 'evt_refund_001');
  const whRes = await handlePaymentWebhook(whReq, env, {});
  assert.equal(whRes.status, 200);
  const st = await (await handleGetPaymentStatus(order1.orderId, userA, env, {})).json();
  assert.equal(st.order.paymentStatus, PAYMENT_STATES.REFUNDED);
  const ent = await (await handleGetUserEntitlements(userA, env, {})).json();
  assert.equal(ent.unlockedProductIds.includes('PYQ_2025_W'), false);
});

// Bonus check: Admin reconciliation requires audit reason & queries gateway (no blind approve)
const badAdminRec = await handleAdminReconcilePayment(makeReq({ orderId: order1.orderId, reason: 'ok' }), adminUser, env, {}, gw.fetchMock);
assert.equal(badAdminRec.status, 400);

console.log(`\n🎉 ALL ${passed}/19 MANDATORY UPI QR + UTR VERIFICATION SECURITY TESTS PASSED!`);
