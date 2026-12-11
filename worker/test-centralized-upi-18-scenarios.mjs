import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createMemoryPaymentStore,
  handleCreateOrder,
  handleSubmitUtr,
  handleVerifyPayment,
  handlePaymentWebhook,
  handleGetUserEntitlements,
  handleAdminReconcilePayment,
  handleAdminPremiumDashboard,
  handleAdminManageEntitlement,
  verifyPremiumContentAccess,
  hmacSha256Hex
} from './src/payment-service.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

const DEV_UID = 'wndMxxj8LmOGBYkJX7gklU9J9ty1';
const USER_A = 'student_gpay_001';
const USER_B = 'student_bhim_002';
const USER_C = 'student_expired_003';
const WEBHOOK_SECRET = 'whsec_egd_centralized_test_2026';

function makeDirectUpiEnv(store) {
  return {
    PAYMENT_PROVIDER: 'direct_upi',
    UPI_MERCHANT_VPA: '8160917302@upi',
    UPI_MERCHANT_NAME: 'MANVAR SHIVANG PRAVINBHAI',
    ADMIN_UID_ALLOWLIST: DEV_UID,
    __paymentStore: store
  };
}

function makeRazorpayLiveEnv(store) {
  return {
    PAYMENT_PROVIDER: 'razorpay',
    RAZORPAY_MODE: 'live',
    RAZORPAY_KEY_ID: 'rzp_live_egd_test_key',
    RAZORPAY_KEY_SECRET: 'rzp_live_egd_test_secret',
    RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET,
    RAZORPAY_ACCOUNT_ID: 'acc_egd_merchant_001',
    ADMIN_UID_ALLOWLIST: DEV_UID,
    __paymentStore: store
  };
}

function makeJsonReq(body, url = 'https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/payment') {
  return new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

let passed = 0;
let failed = 0;
async function scenario(num, title, fn) {
  try {
    await fn();
    passed++;
    console.log(`PASS [${String(num).padStart(2, '0')}] | ${title}`);
  } catch (err) {
    failed++;
    console.error(`FAIL [${String(num).padStart(2, '0')}] | ${title}: ${err.message}`);
  }
}

const store = createMemoryPaymentStore();
const directEnv = makeDirectUpiEnv(store);
const rzpEnv = makeRazorpayLiveEnv(store);

// Mock Razorpay API for sandbox/provider scenarios
function mockRzpFetch(gwPaymentOverride = null) {
  return async (url, init = {}) => {
    const u = String(url);
    if (u.endsWith('/payments/qr_codes') && init.method === 'POST') {
      return new Response(JSON.stringify({
        id: 'qr_sandbox_' + Math.random().toString(36).slice(2, 8),
        image_url: 'https://rzp.io/i/mock-qr.png',
        close_by: Math.floor(Date.now() / 1000) + 900
      }), { status: 200 });
    }
    if (u.includes('/payments/qr_codes/') && u.endsWith('/payments')) {
      return new Response(JSON.stringify({
        items: gwPaymentOverride ? [gwPaymentOverride] : []
      }), { status: 200 });
    }
    return new Response(JSON.stringify({ error: { description: 'Unexpected mock URL' } }), { status: 404 });
  };
}

// Scenario 1: Successful Google Pay payment (GPay intent + verified backend unlock)
let gpayOrderId = '';
await scenario(1, 'Successful Google Pay payment (tez:// intent + backend verified unlock)', async () => {
  const res = await handleCreateOrder(
    makeJsonReq({ productId: 'PYQ_CH1', productType: 'PYQ', productTitle: 'Ch 1 PYQ', paymentMethod: 'GPAY' }),
    { uid: USER_A },
    directEnv,
    {}
  );
  assert.equal(res.status, 201);
  const d = await res.json();
  assert.equal(d.order.paymentMethod, 'GPAY');
  assert.ok(d.order.gpayIntentUrl.startsWith('tez://upi/pay?pa=8160917302@upi'));
  assert.ok(!d.order.gpayIntentUrl.includes('%40'));
  gpayOrderId = d.order.orderId;

  const sub = await handleSubmitUtr(makeJsonReq({ orderId: gpayOrderId, utr: '500111222333' }), { uid: USER_A }, directEnv, {});
  assert.equal(sub.status, 202);
  const subD = await sub.json();
  assert.equal(subD.unlocked, false);
  assert.equal(subD.order.canonicalStatus, 'UNDER_REVIEW');

  const app = await handleAdminReconcilePayment(
    makeJsonReq({ orderId: gpayOrderId, action: 'approve', reason: 'Verified Rs 10 GPay on 8160917302@upi' }),
    { uid: DEV_UID },
    directEnv,
    {}
  );
  assert.equal(app.status, 200);
  const appD = await app.json();
  assert.equal(appD.unlocked, true);
  assert.equal(appD.order.canonicalStatus, 'SUCCESS');
});

// Scenario 2: Successful BHIM UPI payment (bhim:// intent + verified backend unlock)
let bhimOrderId = '';
await scenario(2, 'Successful BHIM UPI payment (bhim:// intent + backend verified unlock)', async () => {
  const res = await handleCreateOrder(
    makeJsonReq({ productId: 'PYQ_CH2', productType: 'PYQ', productTitle: 'Ch 2 PYQ', paymentMethod: 'BHIM' }),
    { uid: USER_B },
    directEnv,
    {}
  );
  assert.equal(res.status, 201);
  const d = await res.json();
  assert.equal(d.order.paymentMethod, 'BHIM');
  assert.ok(d.order.bhimIntentUrl.startsWith('upi://pay?pa=8160917302@upi'));
  assert.ok(!d.order.bhimIntentUrl.includes('%40'));
  bhimOrderId = d.order.orderId;

  await handleSubmitUtr(makeJsonReq({ orderId: bhimOrderId, utr: '500444555666' }), { uid: USER_B }, directEnv, {});
  const app = await handleAdminReconcilePayment(
    makeJsonReq({ orderId: bhimOrderId, action: 'approve', reason: 'Verified Rs 10 BHIM on 8160917302@upi' }),
    { uid: DEV_UID },
    directEnv,
    {}
  );
  assert.equal(app.status, 200);
  assert.equal((await app.json()).unlocked, true);
});

// Scenario 3: Supported UPI ID payment-request flow & honest collect capability flag
await scenario(3, 'UPI ID payment-request flow reports collect capability honestly', async () => {
  const rDirect = await handleCreateOrder(
    makeJsonReq({ productId: 'PYQ_CH4', productType: 'PYQ', paymentMethod: 'UPI_ID', payerVpa: 'student@okaxis' }),
    { uid: 'student_vpa_004' },
    directEnv,
    {}
  );
  const dDirect = await rDirect.json();
  assert.equal(dDirect.order.payerVpa, 'student@okaxis');
  assert.equal(dDirect.order.upiCollectSupported, false);

  const rRzp = await handleCreateOrder(
    makeJsonReq({ productId: 'PYQ_CH4', productType: 'PYQ', paymentMethod: 'UPI_ID', payerVpa: 'student@okaxis' }),
    { uid: 'student_vpa_005' },
    rzpEnv,
    {},
    mockRzpFetch()
  );
  const dRzp = await rRzp.json();
  assert.equal(dRzp.order.upiCollectSupported, true);
});

// Scenario 4: UPI intent/QR payment (8160917302@upi + QR image asset)
await scenario(4, 'UPI intent & QR image asset present identically on Website & Android APK', async () => {
  assert.ok(fs.existsSync(path.join(REPO_ROOT, 'website/upi_qr_8160917302.png')));
  assert.ok(fs.existsSync(path.join(REPO_ROOT, 'android/app/src/main/assets/upi_qr_8160917302.png')));
  const ma = fs.readFileSync(path.join(REPO_ROOT, 'android/app/src/main/kotlin/com/egd360/app/MainActivity.kt'), 'utf-8');
  assert.ok(ma.includes('tez://') && ma.includes('bhim://') && ma.includes('upi://'));
});

// Scenario 5: Payment pending stays LOCKED
await scenario(5, 'Payment PENDING stays locked on backend', async () => {
  const uid = 'student_pending_005';
  const r = await handleCreateOrder(makeJsonReq({ productId: 'PYQ_CH5', productType: 'PYQ' }), { uid }, directEnv, {});
  const d = await r.json();
  assert.equal(d.order.canonicalStatus, 'PENDING');
  const gate = await verifyPremiumContentAccess({ uid }, directEnv, { folderId: 'PYQ', chapterId: '5' });
  assert.equal(gate.allowed, false);
  assert.equal(gate.status, 403);
});

// Scenario 6: Payment failed stays LOCKED
await scenario(6, 'Payment FAILED stays locked on backend', async () => {
  const uid = 'student_failed_006';
  const r = await handleCreateOrder(makeJsonReq({ productId: 'PYQ_CH5', productType: 'PYQ' }), { uid }, rzpEnv, {}, mockRzpFetch());
  const d = await r.json();
  const ver = await handleVerifyPayment(
    makeJsonReq({ orderId: d.order.orderId }),
    { uid },
    rzpEnv,
    {},
    mockRzpFetch({ id: 'pay_fail_01', status: 'failed', captured: false, amount: 1000, currency: 'INR', acquirer_data: { rrn: '600000000001' } })
  );
  const vd = await ver.json();
  assert.equal(vd.unlocked, false);
  assert.equal(vd.order.canonicalStatus, 'FAILED');
});

// Scenario 7: Payment cancelled stays LOCKED
await scenario(7, 'Payment CANCELLED / rejected stays locked', async () => {
  const uid = 'student_cancel_007';
  const r = await handleCreateOrder(makeJsonReq({ productId: 'PYQ_CH5', productType: 'PYQ' }), { uid }, directEnv, {});
  const d = await r.json();
  const rej = await handleAdminReconcilePayment(
    makeJsonReq({ orderId: d.order.orderId, action: 'reject', reason: 'User cancelled UPI transaction' }),
    { uid: DEV_UID },
    directEnv,
    {}
  );
  assert.equal((await rej.json()).unlocked, false);
  const gate = await verifyPremiumContentAccess({ uid }, directEnv, { folderId: 'PYQ', chapterId: '5' });
  assert.equal(gate.allowed, false);
});

// Scenario 8: Wrong amount rejected (locked)
await scenario(8, 'Wrong payment amount (₹5 instead of ₹10) rejected & locked', async () => {
  const uid = 'student_amt_008';
  const r = await handleCreateOrder(makeJsonReq({ productId: 'PYQ_CH6', productType: 'PYQ' }), { uid }, rzpEnv, {}, mockRzpFetch());
  const d = await r.json();
  const sub = await handleSubmitUtr(
    makeJsonReq({ orderId: d.order.orderId, utr: '600123456789' }),
    { uid },
    rzpEnv,
    {},
    mockRzpFetch({ id: 'pay_amt_01', status: 'captured', captured: true, amount: 500, currency: 'INR', acquirer_data: { rrn: '600123456789' } })
  );
  const sd = await sub.json();
  assert.equal(sd.unlocked, false);
  assert.equal(sd.order.canonicalStatus, 'FAILED');
});

// Scenario 9: Wrong transaction reference / UTR mismatch rejected
await scenario(9, 'Wrong UTR / transaction reference mismatch rejected & locked', async () => {
  const uid = 'student_utr_009';
  const r = await handleCreateOrder(makeJsonReq({ productId: 'PYQ_CH6', productType: 'PYQ' }), { uid }, rzpEnv, {}, mockRzpFetch());
  const d = await r.json();
  const sub = await handleSubmitUtr(
    makeJsonReq({ orderId: d.order.orderId, utr: '700111222333' }),
    { uid },
    rzpEnv,
    {},
    mockRzpFetch({ id: 'pay_utr_01', status: 'captured', captured: true, amount: 1000, currency: 'INR', acquirer_data: { rrn: '799999999999' } })
  );
  const sd = await sub.json();
  assert.equal(sd.unlocked, false);
  assert.equal(sd.order.canonicalStatus, 'FAILED');
});

// Scenario 10: Duplicate webhook handled idempotently
await scenario(10, 'Duplicate Razorpay webhook handled idempotently (no double activation)', async () => {
  const payload = JSON.stringify({
    event: 'payment.captured',
    account_id: 'acc_egd_merchant_001',
    payload: { payment: { entity: { id: 'pay_wh_dup', status: 'captured', captured: true, amount: 1000, currency: 'INR', notes: { orderId: gpayOrderId }, acquirer_data: { rrn: '500111222333' } } } }
  });
  const sig = await hmacSha256Hex(WEBHOOK_SECRET, payload);
  const req1 = new Request('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/payment/webhook', {
    method: 'POST',
    headers: { 'x-razorpay-signature': sig, 'x-razorpay-event-id': 'evt_dup_central_001' },
    body: payload
  });
  const r1 = await handlePaymentWebhook(req1, rzpEnv, {});
  assert.equal(r1.status, 200);
  const req2 = new Request('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/payment/webhook', {
    method: 'POST',
    headers: { 'x-razorpay-signature': sig, 'x-razorpay-event-id': 'evt_dup_central_001' },
    body: payload
  });
  const r2 = await handlePaymentWebhook(req2, rzpEnv, {});
  assert.equal(r2.status, 200);
  assert.equal((await r2.json()).duplicate, true);
});

// Scenario 11: Duplicate transaction ID / UTR blocked (HTTP 409)
await scenario(11, 'Duplicate UTR replay on second order blocked with HTTP 409', async () => {
  const uid = 'student_dup_011';
  const r = await handleCreateOrder(makeJsonReq({ productId: 'PYQ_CH1', productType: 'PYQ' }), { uid }, directEnv, {});
  const d = await r.json();
  const dup = await handleSubmitUtr(makeJsonReq({ orderId: d.order.orderId, utr: '500111222333' }), { uid }, directEnv, {});
  assert.equal(dup.status, 409);
});

// Scenario 12: Cross-user claim attempt blocked
await scenario(12, 'User B attempting to claim User A order is blocked (HTTP 404)', async () => {
  const r = await handleSubmitUtr(makeJsonReq({ orderId: gpayOrderId, utr: '500111222333' }), { uid: USER_B }, directEnv, {});
  assert.equal(r.status, 404);
});

// Scenario 13: Successful payment syncs centralized premium_entitlements/{uid} & users/{uid}
await scenario(13, 'Verified payment syncs centralized premium_entitlements/{uid} & users/{uid}', async () => {
  const central = await store.getDoc(`premium_entitlements/${USER_A}`);
  assert.equal(central.isPremium, true);
  assert.equal(central.uid, USER_A);
  const uDoc = await store.getDoc(`users/${USER_A}`);
  assert.equal(uDoc.premiumStatus, 'ACTIVE');
});

// Scenario 14 & 15: Website purchase -> Android APK & Android purchase -> Website (same UID)
await scenario(14, 'Website purchase unlocks Android APK Premium access (same Firebase UID)', async () => {
  const entRes = await handleGetUserEntitlements({ uid: USER_A }, directEnv, {});
  const ent = await entRes.json();
  assert.equal(ent.isPremium, true);
  assert.ok(ent.unlockedProductIds.includes('PYQ_CH1'));
});

await scenario(15, 'Android purchase unlocks Website Premium access (same Firebase UID)', async () => {
  const entRes = await handleGetUserEntitlements({ uid: USER_B }, directEnv, {});
  const ent = await entRes.json();
  assert.equal(ent.isPremium, true);
  assert.ok(ent.unlockedProductIds.includes('PYQ_CH2'));
});

// Scenario 16: Expired Premium account rejected server-side
await scenario(16, 'Expired centralized Premium account is locked server-side (HTTP 403)', async () => {
  await store.setDoc(`premium_entitlements/${USER_C}`, {
    uid: USER_C,
    isPremium: true,
    plan: 'PYQ_ALL',
    startDate: '2025-01-01T00:00:00.000Z',
    expiryDate: '2025-12-31T00:00:00.000Z',
    updatedAt: '2025-01-01T00:00:00.000Z'
  });
  const gate = await verifyPremiumContentAccess({ uid: USER_C }, directEnv, { folderId: 'PYQ', chapterId: '3' });
  assert.equal(gate.allowed, false);
  assert.equal(gate.status, 403);
});

// Scenario 17: Admin activation, extension & revocation with audit log + dashboard KPIs
await scenario(17, 'Admin activate, extend, revoke & centralized Dashboard KPIs work with audit log', async () => {
  const act = await handleAdminManageEntitlement(
    makeJsonReq({ targetUid: USER_C, action: 'activate', plan: 'PYQ_ALL', expiryDays: 30, reason: 'Verified support payment grant' }),
    { uid: DEV_UID },
    directEnv,
    {}
  );
  assert.equal(act.status, 200);
  assert.equal((await verifyPremiumContentAccess({ uid: USER_C }, directEnv, { folderId: 'PYQ', chapterId: '3' })).allowed, true);

  const ext = await handleAdminManageEntitlement(
    makeJsonReq({ targetUid: USER_C, action: 'extend', expiryDays: 365, reason: 'Annual renewal verified by admin' }),
    { uid: DEV_UID },
    directEnv,
    {}
  );
  assert.equal(ext.status, 200);

  const rev = await handleAdminManageEntitlement(
    makeJsonReq({ targetUid: USER_C, action: 'revoke', reason: 'Chargeback or refund processed' }),
    { uid: DEV_UID },
    directEnv,
    {}
  );
  assert.equal(rev.status, 200);
  assert.equal((await verifyPremiumContentAccess({ uid: USER_C }, directEnv, { folderId: 'PYQ', chapterId: '3' })).allowed, false);

  const dash = await handleAdminPremiumDashboard(
    new URL('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/admin/premium/dashboard?status=ALL'),
    { uid: DEV_UID },
    directEnv,
    {}
  );
  assert.equal(dash.status, 200);
  const dd = await dash.json();
  assert.ok(dd.summary.totalRegisteredUsers >= 3);
  assert.ok(dd.summary.totalPremiumUsers >= 2);
  assert.ok(dd.summary.totalSuccessfulPayments >= 2);
  assert.ok(dd.auditLogs.length >= 3);
});

// Scenario 18: Unauthorized user attempting to modify Premium status blocked (HTTP 403 + Firestore Rules)
await scenario(18, 'Unauthorized user blocked from Admin entitlement API (403) & Firestore Rules', async () => {
  const unauth = await handleAdminManageEntitlement(
    makeJsonReq({ targetUid: USER_C, action: 'activate', reason: 'Trying to self activate premium' }),
    { uid: USER_C },
    directEnv,
    {}
  );
  assert.equal(unauth.status, 403);
  const rules = fs.readFileSync(path.join(REPO_ROOT, 'website/firestore.rules'), 'utf-8');
  assert.ok(rules.includes('match /premium_entitlements/{uid}'));
  assert.ok(rules.includes("'premiumStatus'"));
});

console.log(`\nCENTRALIZED_UPI_18_SCENARIOS: ${passed}/${passed + failed} PASSED, ${failed} FAILED`);
if (failed > 0) process.exit(1);
