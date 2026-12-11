import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;
import assert from 'node:assert/strict';
import {
  createMemoryPaymentStore,
  handleCreateOrder,
  handleSubmitUtr,
  handleAdminReconcilePayment,
  verifyPremiumContentAccess,
  getGatewayConfig
} from './src/payment-service.js';

const DEV_UID = 'wndMxxj8LmOGBYkJX7gklU9J9ty1';
const FREE_UID = 'student_upi_test_001';
const SECOND_UID = 'student_upi_test_002';

function makeEnv(store) {
  return {
    PAYMENT_PROVIDER: 'direct_upi',
    UPI_MERCHANT_VPA: '8160917302@upi',
    UPI_MERCHANT_NAME: 'MANVAR SHIVANG PRAVINBHAI',
    ADMIN_UID_ALLOWLIST: DEV_UID,
    __paymentStore: store
  };
}

function makeReq(body) {
  return new Request('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/payment', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`PASS [${String(passed).padStart(2, '0')}] | ${name}`);
  } catch (err) {
    failed++;
    console.error(`FAIL | ${name}: ${err.message}`);
  }
}

const store = createMemoryPaymentStore();
const env = makeEnv(store);
let createdOrderId = '';

await test('Direct UPI config resolves 8160917302@upi in live mode', async () => {
  const cfg = getGatewayConfig(env);
  assert.equal(cfg.provider, 'direct_upi');
  assert.equal(cfg.merchantVpa, '8160917302@upi');
  assert.equal(cfg.livePaymentsEnabled, true);
  assert.equal(cfg.configured, true);
});

await test('Create order returns 8160917302@upi, QR image path, UPI intent URL & exact ₹10 (1000 paise)', async () => {
  const res = await handleCreateOrder(
    makeReq({ productId: 'PYQ_CH3', productType: 'pyq', productTitle: 'Chapter 3 PYQ' }),
    { uid: FREE_UID },
    env,
    {}
  );
  assert.equal(res.status, 201);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.order.gateway, 'direct_upi');
  assert.equal(data.order.merchantVpa, '8160917302@upi');
  assert.equal(data.order.amountPaise, 1000);
  assert.equal(data.order.qrImageUrl, 'upi_qr_8160917302.png');
  assert.ok(data.order.upiIntentUrl.startsWith('upi://pay?pa=8160917302@upi'));
  assert.ok(!data.order.upiIntentUrl.includes('%40'), 'pa must NOT percent-encode @ for BHIM');
  assert.ok(!data.order.upiIntentUrl.includes('&tr='), 'P2P UPI URI must not include merchant-only tr=');
  assert.ok(data.order.upiIntentUrl.includes('am=10.00'));
  createdOrderId = data.order.orderId;
});

await test('Submitting 12-digit UTR NEVER auto-unlocks Premium (stays PENDING_ADMIN_APPROVAL)', async () => {
  const res = await handleSubmitUtr(
    makeReq({ orderId: createdOrderId, utr: '412345678901' }),
    { uid: FREE_UID },
    env,
    {}
  );
  assert.equal(res.status, 202);
  const data = await res.json();
  assert.equal(data.ok, false);
  assert.equal(data.unlocked, false);
  assert.equal(data.pendingAdminApproval, true);
  assert.equal(data.order.verificationStatus, 'PENDING_ADMIN_APPROVAL');

  // Verify PYQ content is STILL locked server-side before Admin approval
  const gate = await verifyPremiumContentAccess({ uid: FREE_UID }, env, { folderId: 'PYQ', chapterId: '3', questionId: 'CH3' });
  assert.equal(gate.allowed, false);
  assert.equal(gate.status, 403);
});

await test('Non-admin user is blocked (HTTP 403) from approving Direct UPI payments', async () => {
  const res = await handleAdminReconcilePayment(
    makeReq({ orderId: createdOrderId, action: 'approve', reason: 'Trying unauthorized approve' }),
    { uid: FREE_UID },
    env,
    {}
  );
  assert.equal(res.status, 403);
});

await test('Verified Admin approval unlocks PYQ_CH3 across Website & Android APK and blocks UTR reuse', async () => {
  const res = await handleAdminReconcilePayment(
    makeReq({ orderId: createdOrderId, action: 'approve', reason: 'Verified Rs 10 received on 8160917302@upi' }),
    { uid: DEV_UID },
    env,
    {}
  );
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.unlocked, true);
  assert.equal(data.order.paymentStatus, 'VERIFIED');

  // Server-side entitlement is now active for this UID
  const gate = await verifyPremiumContentAccess({ uid: FREE_UID }, env, { folderId: 'PYQ', chapterId: '3', questionId: 'CH3' });
  assert.equal(gate.allowed, true);

  // Another user trying to reuse the exact same UTR is rejected (HTTP 409)
  const r2 = await handleCreateOrder(
    makeReq({ productId: 'PYQ_CH3', productType: 'pyq', productTitle: 'Chapter 3 PYQ' }),
    { uid: SECOND_UID },
    env,
    {}
  );
  const d2 = await r2.json();
  const rDup = await handleSubmitUtr(
    makeReq({ orderId: d2.order.orderId, utr: '412345678901' }),
    { uid: SECOND_UID },
    env,
    {}
  );
  assert.equal(rDup.status, 409);
});

console.log(`\nDIRECT_UPI_8160917302_SUITE: ${passed}/${passed + failed} PASSED, ${failed} FAILED`);
if (failed > 0) process.exit(1);
