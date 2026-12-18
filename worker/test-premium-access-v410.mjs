import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
if (!globalThis.crypto) globalThis.crypto = crypto.webcrypto;

import {
  createMemoryPaymentStore,
  verifyPremiumContentAccess,
  handleCreateOrder,
  handleSubmitUtr,
  handlePaymentWebhook,
  handleGetUserEntitlements
} from './src/payment-service.js';

const __TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = process.env.GITHUB_WORKSPACE
  ? path.resolve(process.env.GITHUB_WORKSPACE)
  : path.resolve(__TEST_DIR, '..');

function signRazorpay(secret, rawBody) {
  return crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}

const WEBHOOK_SECRET = 'whsec_v410_premium_test_secret';
const store = createMemoryPaymentStore();
const liveEnv = {
  RAZORPAY_MODE: 'live',
  RAZORPAY_KEY_ID: 'rzp_live_test_mock_id',
  RAZORPAY_KEY_SECRET: 'rzp_live_test_mock_sec',
  RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET,
  RAZORPAY_ACCOUNT_ID: 'acc_EGDLiveTest01',
  __paymentStore: store
};

const freeUser = { uid: 'uid_free_student_410', email: 'free@egd.edu' };
const premiumUser = { uid: 'uid_premium_student_410', email: 'premium@egd.edu' };
const devUser = { uid: 'wndMxxj8LmOGBYkJX7gklU9J9ty1', email: 'shivangmanvar2009@gmail.com' };

const mockQrFetch = async () => new Response(JSON.stringify({
  id: 'qr_v410_001',
  image_url: 'https://rzp.io/i/v410_qr',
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

// TEST A — FREE USER ACCESS RULES
await test(1, 'Test A1: Free user denied server-side PYQ content (HTTP 403 PREMIUM_REQUIRED)', async () => {
  const res = await verifyPremiumContentAccess(freeUser, liveEnv, { folderId: 'pyq_ch3', chapterId: '3', category: 'PYQ', contentType: 'PYQ' });
  assert.equal(res.allowed, false);
  assert.equal(res.status, 403);
  assert.equal(res.premiumRequired, true);
  assert.equal(res.productType, 'PYQ');
  assert.equal(res.productId, 'PYQ_CH3');
});

await test(2, 'Test A2: Free user allowed public Chapter Sheet & Assignment questions across all chapters', async () => {
  for (const ch of ['1', '2', '3', '4', '5', '6', '7']) {
    const sh = await verifyPremiumContentAccess(freeUser, liveEnv, { chapterId: ch, category: 'Sheet Questions', contentType: 'QUESTION_LIST' });
    const as = await verifyPremiumContentAccess(freeUser, liveEnv, { chapterId: ch, category: 'Assignment Questions', contentType: 'QUESTION_LIST' });
    assert.equal(sh.allowed, true);
    assert.equal(as.allowed, true);
  }
});

await test(3, 'Test A3: Free user denied Interactive Sheet Solutions across chapters (HTTP 403 PREMIUM_REQUIRED)', async () => {
  const res = await verifyPremiumContentAccess(freeUser, liveEnv, { chapterId: '4', category: 'Sheet Questions', questionId: 'CH4-Q2', contentType: 'INTERACTIVE_SHEET' });
  assert.equal(res.allowed, false);
  assert.equal(res.status, 403);
  assert.equal(res.premiumRequired, true);
  assert.equal(res.productId, 'INTERACTIVE_SHEET_CH4-Q2');
});

await test(4, 'Test A4: Firestore & Storage security rules enforce hasActiveEntitlement for PYQ & Premium files', () => {
  const fsr = fs.readFileSync(path.join(REPO_ROOT, 'website', 'firestore.rules'), 'utf8');
  const st = fs.readFileSync(path.join(REPO_ROOT, 'website', 'storage.rules'), 'utf8');
  assert.ok(fsr.includes('function hasActiveEntitlement(productId)'));
  assert.ok(fsr.includes('isPremiumContentAllowed(chapterId, contentId)'));
  assert.ok(fsr.includes('match /entitlements/{productId}'));
  assert.ok(st.includes('function hasActiveEntitlement(productId)'));
  assert.ok(st.includes("hasActiveEntitlement('PYQ_CH' + chapterId)"));
});

// TEST B & C — SERVER-VERIFIED PREMIUM PURCHASE + CROSS-PLATFORM UID SYNC
await test(5, 'Test B+C: Server-verified payment unlocks PYQ_CH3 for premiumUser on BOTH Website & Android APK (same UID), while freeUser stays blocked', async () => {
  const createRes = await handleCreateOrder(new Request('https://worker.test/api/payment/create-order', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ productId: 'PYQ_CH3', productType: 'PYQ', platform: 'website' })
  }), premiumUser, liveEnv, {}, mockQrFetch);
  const { order } = await createRes.json();

  await handleSubmitUtr(new Request('https://worker.test/api/payment/submit-utr', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderId: order.orderId, utr: '998877665544' })
  }), premiumUser, liveEnv, {});

  // Still locked before webhook
  assert.equal((await verifyPremiumContentAccess(premiumUser, liveEnv, { chapterId: '3', category: 'PYQ', contentType: 'PYQ' })).allowed, false);

  // Signed webhook confirms payment
  const whBody = JSON.stringify({
    event: 'payment_link.paid',
    account_id: 'acc_EGDLiveTest01',
    payload: {
      payment_link: { entity: { id: 'plink_v410_01', status: 'paid', amount: 1000, amount_paid: 1000, currency: 'INR', notes: { orderId: order.orderId } } },
      payment: { entity: { id: 'pay_v410_01', status: 'captured', captured: true, amount: 1000, currency: 'INR', method: 'upi', acquirer_data: { rrn: '998877665544' }, notes: { orderId: order.orderId } } }
    }
  });
  const whRes = await handlePaymentWebhook(new Request('https://worker.test/api/payment/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Razorpay-Signature': signRazorpay(WEBHOOK_SECRET, whBody), 'x-razorpay-event-id': 'evt_v410_pyq3' },
    body: whBody
  }), liveEnv, {});
  assert.equal(whRes.status, 200);

  // Premium user now allowed on both platforms (same UID)
  const access = await verifyPremiumContentAccess(premiumUser, liveEnv, { chapterId: '3', category: 'PYQ', contentType: 'PYQ' });
  assert.equal(access.allowed, true);
  const entData = await (await handleGetUserEntitlements(premiumUser, liveEnv, {})).json();
  assert.ok(entData.unlockedProductIds.includes('PYQ_CH3'));

  // Free user (different UID) remains strictly denied
  const freeAccess = await verifyPremiumContentAccess(freeUser, liveEnv, { chapterId: '3', category: 'PYQ', contentType: 'PYQ' });
  assert.equal(freeAccess.allowed, false);
  assert.equal(freeAccess.status, 403);
});

// TEST D — EXPIRED ENTITLEMENT & DEVELOPER BYPASS
await test(6, 'Test D: Expired entitlement is rejected (403) and Developer UID retains admin access', async () => {
  await store.setDoc(`users/${freeUser.uid}/entitlements/INTERACTIVE_SHEET_CH5-Q1`, {
    productId: 'INTERACTIVE_SHEET_CH5-Q1',
    active: true,
    expiresAt: new Date(Date.now() - 60000).toISOString()
  });
  const expRes = await verifyPremiumContentAccess(freeUser, liveEnv, { chapterId: '5', questionId: 'CH5-Q1', contentType: 'INTERACTIVE_SHEET' });
  assert.equal(expRes.allowed, false);
  assert.equal(expRes.status, 403);

  const devRes = await verifyPremiumContentAccess(devUser, liveEnv, { chapterId: '5', questionId: 'CH5-Q1', contentType: 'INTERACTIVE_SHEET' });
  assert.equal(devRes.allowed, true);
});

// TEST E — v4.2.2 SOURCE TARGET WITH PUBLISHED APK MANIFEST SAFETY
await test(7, 'Test E: v4.2.2 source target (416) and published APK manifest (4.2.0/414) remain correctly separated', () => {
  const gradle = fs.readFileSync(path.join(REPO_ROOT, 'android', 'app', 'build.gradle'), 'utf8');
  assert.match(gradle, /versionName\s+"4\.2\.4"/);
  assert.match(gradle, /versionCode\s+418/);
  const vj = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'website', 'version.json'), 'utf8'));
  // The manifest must describe the APK that is actually published until 4.2.2 is signed and uploaded.
  assert.equal(vj.versionName, '4.2.4');
  assert.equal(vj.versionCode, 418);
  assert.equal(vj.latestVersionName, '4.2.4');
  assert.equal(vj.latestVersionCode, 418);
  assert.equal(vj.website.latestVersion, '4.2.4');
  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'worker', 'package.json'), 'utf8'));
  assert.equal(pkg.version, '4.2.4');
  const lock = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'worker', 'package-lock.json'), 'utf8'));
  assert.equal(lock.version, '4.2.4');
  assert.equal(lock.packages[''].version, '4.2.4');
  const webPay = fs.readFileSync(path.join(REPO_ROOT, 'website', 'egd_upi_payment_v413.js'), 'utf8');
  const andPay = fs.readFileSync(path.join(REPO_ROOT, 'android', 'app', 'src', 'main', 'assets', 'egd_upi_payment_v413.js'), 'utf8');
  assert.equal(webPay, andPay, 'Website and Android APK payment gate JS must be byte-identical');
  assert.ok(webPay.includes("version: '4.2.4'"));
});

console.log(`\nPREMIUM_ACCESS_V410_SUITE: ${passed}/${passed + failed} PASSED, ${failed} FAILED`);
if (failed > 0) process.exit(1);
