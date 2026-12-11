import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createMemoryPaymentStore,
  handleSyncUserProfile,
  handleCreateOrder,
  handleSubmitUtr,
  handleGetUserEntitlements,
  handleAdminReconcilePayment,
  handleAdminPremiumDashboard,
  handleAdminManageEntitlement,
  verifyPremiumContentAccess,
  handleAdminMigrateExistingUsers
} from './src/payment-service.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

const DEV_UID = 'wndMxxj8LmOGBYkJX7gklU9J9ty1';
const USER_WEB_UID = 'uid_website_signup_001';
const USER_APK_UID = 'uid_android_signup_002';
const USER_REJ_UID = 'uid_rejected_utr_003';
const USER_MANUAL_UID = 'uid_manual_override_004';
const USER_NEW_UID = 'uid_fresh_student_005';

function makeDirectUpiEnv(store) {
  return {
    PAYMENT_PROVIDER: 'direct_upi',
    UPI_MERCHANT_VPA: '8160917302@upi',
    UPI_MERCHANT_NAME: 'MANVAR SHIVANG PRAVINBHAI',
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

async function runTest(num, title, fn) {
  try {
    await fn();
    passed++;
    console.log(`PASS [TEST ${String(num).padStart(2, '0')}] | ${title}`);
  } catch (err) {
    failed++;
    console.error(`FAIL [TEST ${String(num).padStart(2, '0')}] | ${title}: ${err.message}`);
  }
}

const store = createMemoryPaymentStore();
const env = makeDirectUpiEnv(store);
const cors = {};

const adminUser = { uid: DEV_UID, email: 'shivangmanvar337@gmail.com', name: 'Shivang Manvar' };
const webUser = { uid: USER_WEB_UID, email: 'aarav.patel@example.com', name: 'Aarav Patel' };
const apkUser = { uid: USER_APK_UID, email: 'diya.shah@example.com', name: 'Diya Shah' };
const rejUser = { uid: USER_REJ_UID, email: 'rohan.mehta@example.com', name: 'Rohan Mehta' };
const manualUser = { uid: USER_MANUAL_UID, email: 'kavya.joshi@example.com', name: 'Kavya Joshi' };
const newUser = { uid: USER_NEW_UID, email: 'neel.desai@example.com', name: 'Neel Desai' };

let webOrderId = '';
let apkOrderId = '';
let rejOrderId = '';

// TEST 1: Website Signup -> Full Name synced to Firestore & Manage Premium
await runTest(1, 'Website Signup -> Full Name synced to Firestore & Manage Premium', async () => {
  const res = await handleSyncUserProfile(
    makeJsonReq({
      fullName: 'Aarav Patel',
      displayName: 'Aarav Patel',
      email: webUser.email,
      registrationPlatform: 'website'
    }),
    webUser,
    env,
    cors
  );
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.profile.fullName, 'Aarav Patel');
  assert.equal(data.profile.registrationPlatform, 'website');

  const dashRes = await handleAdminPremiumDashboard(
    new URL('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/admin/premium/dashboard?q=Aarav'),
    adminUser,
    env,
    cors
  );
  assert.equal(dashRes.status, 200);
  const dash = await dashRes.json();
  const found = dash.users.find(u => u.uid === USER_WEB_UID);
  assert.ok(found, 'Website user must appear in Manage Premium');
  assert.equal(found.fullName, 'Aarav Patel');
  assert.equal(found.email, 'aarav.patel@example.com');
  assert.equal(found.registrationPlatform, 'website');
});

// TEST 2: Android Signup -> Full Name synced to Firestore & Manage Premium
await runTest(2, 'Android Signup -> Full Name synced to Firestore & Manage Premium', async () => {
  const res = await handleSyncUserProfile(
    makeJsonReq({
      fullName: 'Diya Shah',
      displayName: 'Diya Shah',
      email: apkUser.email,
      registrationPlatform: 'android'
    }),
    apkUser,
    env,
    cors
  );
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.profile.fullName, 'Diya Shah');
  assert.equal(data.profile.registrationPlatform, 'android');

  const dashRes = await handleAdminPremiumDashboard(
    new URL('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/admin/premium/dashboard?q=Diya'),
    adminUser,
    env,
    cors
  );
  const dash = await dashRes.json();
  const found = dash.users.find(u => u.uid === USER_APK_UID);
  assert.ok(found, 'Android user must appear in Manage Premium');
  assert.equal(found.fullName, 'Diya Shah');
  assert.equal(found.registrationPlatform, 'android');
});

// TEST 3: Same Firebase UID on Website + APK -> Single unified profile (no duplicate, no Unknown/empty overwrite)
await runTest(3, 'Same Firebase UID on Website + APK -> Single unified profile & protected name', async () => {
  const res = await handleSyncUserProfile(
    makeJsonReq({
      fullName: 'Unknown',
      displayName: 'Anonymous',
      email: webUser.email,
      registrationPlatform: 'android'
    }),
    { uid: USER_WEB_UID, email: webUser.email, name: 'Student' },
    env,
    cors
  );
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.profile.fullName, 'Aarav Patel', 'Valid Full Name must not be overwritten by Unknown/Anonymous/Student');
  assert.equal(data.profile.registrationPlatform, 'website', 'Original registrationPlatform preserved');
  assert.equal(data.profile.lastPlatform, 'android', 'Cross-platform activity tracked');

  const dashRes = await handleAdminPremiumDashboard(
    new URL('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/admin/premium/dashboard'),
    adminUser,
    env,
    cors
  );
  const dash = await dashRes.json();
  const matches = dash.users.filter(u => u.uid === USER_WEB_UID);
  assert.equal(matches.length, 1, 'Same Firebase UID must never produce duplicate profiles');
  assert.equal(matches[0].fullName, 'Aarav Patel');
});

// TEST 4: User submits UTR -> Pending Request immediately appears in Manage Premium
await runTest(4, 'User submits UTR -> Pending Request appears with separate Payment UPI ID & UTR', async () => {
  const orderRes = await handleCreateOrder(
    makeJsonReq({
      productId: 'PYQ_ALL',
      productType: 'pyq',
      productTitle: 'All Chapters PYQ Pack',
      paymentMethod: 'BHIM_UPI',
      userName: 'Aarav Patel',
      userEmail: webUser.email,
      platform: 'website'
    }),
    webUser,
    env,
    cors
  );
  assert.equal(orderRes.status, 201);
  const orderData = await orderRes.json();
  webOrderId = orderData.order.orderId;
  assert.equal(orderData.order.merchantVpa, '8160917302@upi');

  const utrRes = await handleSubmitUtr(
    makeJsonReq({ orderId: webOrderId, utr: '412345678901' }),
    webUser,
    env,
    cors
  );
  assert.equal(utrRes.status, 202);
  const utrData = await utrRes.json();
  assert.equal(utrData.unlocked, false, 'Submitting UTR alone must NEVER activate Premium');

  // Confirm content access is still denied
  const accessBefore = await verifyPremiumContentAccess(webUser, env, { category: 'pyq', chapterId: 'ch1' });
  assert.equal(accessBefore.allowed, false, 'Premium content must stay locked until Admin verifies UTR');

  // Confirm Pending Request appears in Developer Dashboard -> Manage Premium
  const dashRes = await handleAdminPremiumDashboard(
    new URL('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/admin/premium/dashboard'),
    adminUser,
    env,
    cors
  );
  const dash = await dashRes.json();
  assert.ok(dash.summary.pendingPaymentRequests >= 1);
  const pending = dash.pendingRequests.find(r => r.orderId === webOrderId);
  assert.ok(pending, 'Pending request must immediately appear in pendingRequests');
  assert.equal(pending.paymentUpiId, '8160917302@upi', 'Payment UPI ID stored separately');
  assert.equal(pending.submittedUTR, '412345678901', 'Actual UTR stored separately from UPI ID');
  assert.notEqual(pending.paymentUpiId, pending.submittedUTR);
  assert.equal(pending.userName, 'Aarav Patel');
  assert.equal(pending.userEmail, 'aarav.patel@example.com');
  assert.equal(pending.uid, USER_WEB_UID);
  assert.equal(pending.paymentStatus, 'PENDING_ADMIN_VERIFICATION');
  assert.equal(pending.userPremiumStatus, 'NOT_ACTIVE');
});

// TEST 5: Admin approves verified UTR -> Payment VERIFIED, Premium ACTIVE (VERIFIED_PAYMENT), synced on Website & APK
await runTest(5, 'Admin approves verified UTR -> Payment VERIFIED, Premium ACTIVE (VERIFIED_PAYMENT)', async () => {
  const approveRes = await handleAdminReconcilePayment(
    makeJsonReq({
      orderId: webOrderId,
      action: 'approve',
      reason: 'Verified Rs 10 credit in BHIM bank statement for UTR 412345678901'
    }),
    adminUser,
    env,
    cors
  );
  assert.equal(approveRes.status, 200);
  const approveData = await approveRes.json();
  assert.equal(approveData.ok, true);
  assert.equal(approveData.unlocked, true);

  // Check centralized entitlement (used by both Website & Android APK via same UID)
  const entRes = await handleGetUserEntitlements(webUser, env, cors);
  const entData = await entRes.json();
  assert.equal(entData.isPremium, true);
  assert.equal(entData.centralizedEntitlement.premiumStatus, 'ACTIVE');
  assert.equal(entData.centralizedEntitlement.premiumSource, 'VERIFIED_PAYMENT');

  const accessAfter = await verifyPremiumContentAccess(webUser, env, { category: 'pyq', chapterId: 'ch1' });
  assert.equal(accessAfter.allowed, true);
});

// TEST 6: Admin rejects UTR -> Payment REJECTED, Premium stays NOT_ACTIVE
await runTest(6, 'Admin rejects UTR -> Payment REJECTED, Premium stays NOT_ACTIVE', async () => {
  await handleSyncUserProfile(
    makeJsonReq({ fullName: 'Rohan Mehta', email: rejUser.email, registrationPlatform: 'android' }),
    rejUser,
    env,
    cors
  );
  const orderRes = await handleCreateOrder(
    makeJsonReq({
      productId: 'PYQ_ALL',
      productType: 'pyq',
      productTitle: 'All Chapters PYQ Pack',
      paymentMethod: 'GPAY',
      userName: 'Rohan Mehta',
      userEmail: rejUser.email,
      platform: 'android'
    }),
    rejUser,
    env,
    cors
  );
  assert.equal(orderRes.status, 201);
  rejOrderId = (await orderRes.json()).order.orderId;

  await handleSubmitUtr(makeJsonReq({ orderId: rejOrderId, utr: '998877665544' }), rejUser, env, cors);

  const rejectRes = await handleAdminReconcilePayment(
    makeJsonReq({
      orderId: rejOrderId,
      action: 'reject',
      reason: 'UTR 998877665544 not found in BHIM bank credit ledger'
    }),
    adminUser,
    env,
    cors
  );
  assert.equal(rejectRes.status, 200);
  const rejData = await rejectRes.json();
  assert.equal(rejData.ok, true);
  assert.equal(rejData.unlocked, false);

  const entRes = await handleGetUserEntitlements(rejUser, env, cors);
  const entData = await entRes.json();
  assert.equal(entData.isPremium, false);

  const dashRes = await handleAdminPremiumDashboard(
    new URL('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/admin/premium/dashboard?premium=REJECTED'),
    adminUser,
    env,
    cors
  );
  const dash = await dashRes.json();
  assert.ok(dash.summary.rejectedPayments >= 1);
  assert.ok(dash.users.some(u => u.uid === USER_REJ_UID), 'Rejected filter must include rejected user');
});

// TEST 7: Admin manually activates any registered user -> ACTIVE with ADMIN_GRANTED
await runTest(7, 'Admin manually activates registered user -> ACTIVE with premiumSource ADMIN_GRANTED', async () => {
  await handleSyncUserProfile(
    makeJsonReq({ fullName: 'Kavya Joshi', email: manualUser.email, registrationPlatform: 'website' }),
    manualUser,
    env,
    cors
  );
  const actRes = await handleAdminManageEntitlement(
    makeJsonReq({
      targetUid: USER_MANUAL_UID,
      action: 'activate',
      plan: 'PYQ_ALL',
      expiryDays: 365,
      reason: 'Manual developer grant for verified offline cash payment'
    }),
    adminUser,
    env,
    cors
  );
  assert.equal(actRes.status, 200);
  const actData = await actRes.json();
  assert.equal(actData.ok, true);
  assert.equal(actData.entitlement.isPremium, true);
  assert.equal(actData.entitlement.premiumStatus, 'ACTIVE');
  assert.equal(actData.entitlement.premiumSource, 'ADMIN_GRANTED', 'Manual activation must be marked ADMIN_GRANTED, not verified payment');

  const entRes = await handleGetUserEntitlements(manualUser, env, cors);
  const entData = await entRes.json();
  assert.equal(entData.isPremium, true);
  assert.equal(entData.centralizedEntitlement.premiumSource, 'ADMIN_GRANTED');
});

// TEST 8: Admin deactivates any registered user -> INACTIVE, access immediately revoked
await runTest(8, 'Admin deactivates registered user -> INACTIVE, access immediately revoked', async () => {
  const deactRes = await handleAdminManageEntitlement(
    makeJsonReq({
      targetUid: USER_MANUAL_UID,
      action: 'deactivate',
      reason: 'Revoking manual access after refund confirmation'
    }),
    adminUser,
    env,
    cors
  );
  assert.equal(deactRes.status, 200);
  const deactData = await deactRes.json();
  assert.equal(deactData.entitlement.isPremium, false);
  assert.equal(deactData.entitlement.premiumStatus, 'INACTIVE');
  assert.equal(deactData.entitlement.premiumSource, 'REVOKED');

  const access = await verifyPremiumContentAccess(manualUser, env, { category: 'pyq', chapterId: 'ch2' });
  assert.equal(access.allowed, false, 'Deactivated user must lose Premium access immediately');
});

// TEST 9: Duplicate UTR -> Second approval/submission blocked (HTTP 409)
await runTest(9, 'Duplicate UTR -> Blocked with HTTP 409 on second order', async () => {
  const orderRes = await handleCreateOrder(
    makeJsonReq({
      productId: 'PYQ_ALL',
      productType: 'pyq',
      productTitle: 'All Chapters PYQ Pack',
      paymentMethod: 'BHIM_UPI',
      userName: 'Diya Shah',
      userEmail: apkUser.email,
      platform: 'android'
    }),
    apkUser,
    env,
    cors
  );
  assert.equal(orderRes.status, 201);
  apkOrderId = (await orderRes.json()).order.orderId;

  // Attempt to reuse Aarav's already-redeemed UTR 412345678901
  const dupSubmit = await handleSubmitUtr(
    makeJsonReq({ orderId: apkOrderId, utr: '412345678901' }),
    apkUser,
    env,
    cors
  );
  if (dupSubmit.status === 409) {
    assert.equal(dupSubmit.status, 409);
  } else {
    const dupApprove = await handleAdminReconcilePayment(
      makeJsonReq({
        orderId: apkOrderId,
        action: 'approve',
        reason: 'Attempting duplicate UTR approval check'
      }),
      adminUser,
      env,
      cors
    );
    assert.equal(dupApprove.status, 409, 'Duplicate UTR must be blocked with HTTP 409');
  }

  const apkAccess = await verifyPremiumContentAccess(apkUser, env, { category: 'pyq', chapterId: 'ch1' });
  assert.equal(apkAccess.allowed, false, 'User submitting duplicate UTR must NOT get Premium');
});

// TEST 10: Normal user attempts Admin Manage Premium access -> Denied (HTTP 403)
await runTest(10, 'Normal user attempts Admin Manage Premium access -> Denied (HTTP 403)', async () => {
  const dashRes = await handleAdminPremiumDashboard(
    new URL('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/admin/premium/dashboard'),
    webUser,
    env,
    cors
  );
  assert.equal(dashRes.status, 403);

  const manageRes = await handleAdminManageEntitlement(
    makeJsonReq({
      targetUid: USER_APK_UID,
      action: 'activate',
      reason: 'Unauthorized user attempting privilege escalation'
    }),
    webUser,
    env,
    cors
  );
  assert.equal(manageRes.status, 403);

  const recRes = await handleAdminReconcilePayment(
    makeJsonReq({
      orderId: apkOrderId,
      action: 'approve',
      reason: 'Unauthorized user attempting self-approval'
    }),
    apkUser,
    env,
    cors
  );
  assert.equal(recRes.status, 403);
});

// TEST 11: New user registers -> Full Name properly displayed (never UID/Anonymous/Unknown)
await runTest(11, 'New user registers -> Full Name properly displayed (never UID/Anonymous/Unknown)', async () => {
  const syncRes = await handleSyncUserProfile(
    makeJsonReq({
      fullName: 'Neel Desai',
      email: newUser.email,
      registrationPlatform: 'website'
    }),
    newUser,
    env,
    cors
  );
  assert.equal(syncRes.status, 200);

  const dashRes = await handleAdminPremiumDashboard(
    new URL('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/admin/premium/dashboard?q=neel.desai@example.com'),
    adminUser,
    env,
    cors
  );
  const dash = await dashRes.json();
  const found = dash.users.find(u => u.uid === USER_NEW_UID);
  assert.ok(found);
  assert.equal(found.fullName, 'Neel Desai');
  assert.notEqual(found.fullName, USER_NEW_UID);
  assert.doesNotMatch(found.fullName, /^(anonymous|unknown|student)$/i);
});

// TEST 12: Refresh / Logout / Login -> Correct Premium status persists from centralized store + UI hooks present
await runTest(12, 'Refresh / Logout / Login -> Persistent Premium state & Manage Premium UI parity', async () => {
  const webSession = await handleGetUserEntitlements({ uid: USER_WEB_UID, email: webUser.email }, env, cors);
  const webJson = await webSession.json();
  assert.equal(webJson.isPremium, true);
  assert.equal(webJson.centralizedEntitlement.premiumStatus, 'ACTIVE');

  const manualSession = await handleGetUserEntitlements({ uid: USER_MANUAL_UID, email: manualUser.email }, env, cors);
  const manualJson = await manualSession.json();
  assert.equal(manualJson.isPremium, false);
  assert.equal(manualJson.centralizedEntitlement.premiumStatus, 'INACTIVE');

  // Verify Website & Android JS bundles are byte-identical and contain Manage Premium UI + sync hook
  const webJs = fs.readFileSync(path.join(REPO_ROOT, 'website', 'egd_upi_payment_v413.js'), 'utf8');
  const apkJs = fs.readFileSync(path.join(REPO_ROOT, 'android', 'app', 'src', 'main', 'assets', 'egd_upi_payment_v413.js'), 'utf8');
  assert.equal(webJs, apkJs, 'Website and Android payment/admin JS must be byte-identical');
  assert.ok(webJs.includes('Manage Premium'), 'Manage Premium tab label must exist');
  assert.ok(webJs.includes('/api/user/sync-profile'), 'User profile sync endpoint must be called');
  assert.ok(webJs.includes('/api/admin/premium/dashboard'), 'Admin Manage Premium dashboard endpoint must be wired');
  assert.ok(webJs.includes('PENDING_ADMIN_VERIFICATION') || webJs.includes('Pending Payment Requests'), 'Pending Payment Requests UI must exist');
});


// BONUS SECTION 9 CHECK: Existing legacy student profile migrated without data loss + non-admin blocked
await runTest(13, 'Section 9 Migration -> Backfills legacy students/{uid} into users/{uid} without deleting data', async () => {
  await store.setDoc('students/uid_legacy_student_006', {
    uid: 'uid_legacy_student_006',
    name: 'Priya Parmar',
    email: 'priya.parmar@example.com',
    platform: 'android',
    createdAt: '2026-01-15T10:00:00.000Z'
  });
  const blocked = await handleAdminMigrateExistingUsers(makeJsonReq({}), webUser, env, cors);
  assert.equal(blocked.status, 403, 'Non-admin must not run user migration');

  const migRes = await handleAdminMigrateExistingUsers(makeJsonReq({}), adminUser, env, cors);
  assert.equal(migRes.status, 200);
  const mig = await migRes.json();
  assert.equal(mig.ok, true);
  assert.ok(mig.created >= 1, 'Legacy student must be created in users/{uid}');
  const migrated = await store.getDoc('users/uid_legacy_student_006');
  assert.equal(migrated.fullName, 'Priya Parmar');
  assert.equal(migrated.registrationPlatform, 'android');
});

console.log(`\nManage Premium & Firebase User Sync Summary: ${passed}/${passed + failed} PASSED`);
if (failed > 0) process.exit(1);
