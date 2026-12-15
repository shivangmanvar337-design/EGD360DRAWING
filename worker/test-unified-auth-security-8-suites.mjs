import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  createMemoryPaymentStore,
  handleAdminPremiumDashboard
} from './src/payment-service.js';
import {
  handleUnifiedAuthRoute,
  checkAndNormalizeAccountLock,
  recordFailedAuthAttempt,
  BLOCK_PRIMARY_MESSAGE,
  BLOCK_SECONDARY_MESSAGE,
  LOCK_DURATION_MS
} from './src/unified-auth-security.js';
import { handleSecureAuthRoute } from './src/secure-auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const WORKER_BASE = 'https://egd-pro-fcm-backend.shivangmanvar337.workers.dev';
const DEV_UID = 'wndMxxj8LmOGBYkJX7gklU9J9ty1';
const BASE_HDRS = { 'Content-Type': 'application/json' };

// ============================================================================
// Mock Firebase Auth Identity Toolkit + Mock Gmail GAS Webhook
// ============================================================================
const mockFirebaseUsersByEmail = new Map();
const mockSentEmails = [];
let mockFirebaseFailureMode = null; // null | 'NETWORK_ERROR' | 'HTTP_503'
let uidSeq = 1000;

const origFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const u = String(url || '');
  const body = init && init.body ? JSON.parse(String(init.body)) : {};

  // Mock Gmail GAS Webhook (security alert email delivery)
  if (u.includes('mock-gas-webhook.local')) {
    mockSentEmails.push(body);
    return new Response(JSON.stringify({ ok: true, id: `gas_${mockSentEmails.length}` }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  // Mock Firebase Auth Identity Toolkit
  if (u.includes('identitytoolkit.googleapis.com/v1/accounts:signUp')) {
    if (mockFirebaseFailureMode === 'NETWORK_ERROR') throw new Error('ECONNRESET simulated');
    if (mockFirebaseFailureMode === 'HTTP_503') {
      return new Response(JSON.stringify({ error: { message: 'INTERNAL_ERROR' } }), { status: 503 });
    }
    const email = String(body.email || '').trim().toLowerCase();
    if (mockFirebaseUsersByEmail.has(email)) {
      return new Response(JSON.stringify({ error: { message: 'EMAIL_EXISTS' } }), { status: 400 });
    }
    const localId = `fb_uid_${++uidSeq}`;
    const rec = {
      localId,
      email,
      password: String(body.password || ''),
      displayName: String(body.displayName || email.split('@')[0]),
      emailVerified: false
    };
    mockFirebaseUsersByEmail.set(email, rec);
    return new Response(JSON.stringify({
      localId,
      email,
      idToken: `mock_id_tok_${localId}`,
      refreshToken: `mock_ref_tok_${localId}`,
      expiresIn: '3600'
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }

  if (u.includes('identitytoolkit.googleapis.com/v1/accounts:update')) {
    const tok = String(body.idToken || '');
    for (const rec of mockFirebaseUsersByEmail.values()) {
      if (`mock_id_tok_${rec.localId}` === tok && body.displayName) {
        rec.displayName = String(body.displayName);
      }
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }

  if (u.includes('identitytoolkit.googleapis.com/v1/accounts:signInWithPassword')) {
    if (mockFirebaseFailureMode === 'NETWORK_ERROR') throw new Error('ETIMEDOUT simulated');
    if (mockFirebaseFailureMode === 'HTTP_503') {
      return new Response(JSON.stringify({ error: { message: 'SERVICE_UNAVAILABLE' } }), { status: 503 });
    }
    const email = String(body.email || '').trim().toLowerCase();
    const rec = mockFirebaseUsersByEmail.get(email);
    if (!rec || rec.password !== String(body.password || '')) {
      return new Response(JSON.stringify({ error: { message: 'INVALID_LOGIN_CREDENTIALS' } }), { status: 400 });
    }
    return new Response(JSON.stringify({
      localId: rec.localId,
      email: rec.email,
      displayName: rec.displayName,
      idToken: `mock_id_tok_${rec.localId}`,
      refreshToken: `mock_ref_tok_${rec.localId}`,
      expiresIn: '3600'
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }

  if (u.includes('identitytoolkit.googleapis.com/v1/accounts:lookup')) {
    const tok = String(body.idToken || '');
    for (const rec of mockFirebaseUsersByEmail.values()) {
      if (`mock_id_tok_${rec.localId}` === tok) {
        return new Response(JSON.stringify({
          users: [{
            localId: rec.localId,
            email: rec.email,
            displayName: rec.displayName,
            emailVerified: rec.emailVerified
          }]
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
    }
    return new Response(JSON.stringify({ users: [] }), { status: 200 });
  }

  return origFetch(url, init);
};

let currentMockTime = Date.parse('2026-12-15T10:00:00.000Z');
const store = createMemoryPaymentStore();
const env = {
  FIREBASE_PROJECT_ID: 'gen-lang-client-0312185195',
  FIREBASE_WEB_API_KEY: 'AIzaMockKeyForUnitTests',
  ADMIN_UID_ALLOWLIST: DEV_UID,
  UPI_MERCHANT_VPA: '8160917302@upi',
  GMAIL_GAS_WEBHOOK_URL: 'https://mock-gas-webhook.local/exec',
  __paymentStore: store,
  __now: () => currentMockTime
};

function postReq(pathName, body) {
  return new Request(`${WORKER_BASE}${pathName}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

async function callUnified(pathName, body) {
  const req = postReq(pathName, body);
  return handleUnifiedAuthRoute(req, env, new URL(req.url), BASE_HDRS, globalThis.fetch);
}

let passed = 0;
let failed = 0;

async function runSuite(code, title, fn) {
  try {
    await fn();
    passed++;
    console.log(`PASS [${code}] | ${title}`);
  } catch (err) {
    failed++;
    console.error(`FAIL [${code}] | ${title}: ${err.stack || err.message}`);
  }
}

let sharedWebUid = '';
let sharedAndroidUid = '';

// ============================================================================
// TEST A: Cross-Platform Account Sync (Website <-> Android, Same UID)
// ============================================================================
await runSuite('TEST A', 'Cross-Platform Unified Account Sync (Website -> Android & Android -> Website)', async () => {
  // 1. Register on Website
  const signupRes = await callUnified('/api/auth/unified-signup', {
      name: 'Riya Patel',
      email: 'riya.student@gmail.com',
      password: 'Password@123',
      platform: 'website',
      deviceId: 'egd_dev_web_chrome_11112222',
      deviceLabel: 'Chrome on Windows'
    });
  const signupData = await signupRes.json();
  assert.equal(signupRes.status, 200);
  assert.equal(signupData.ok, true);
  assert.ok(signupData.uid);
  sharedWebUid = signupData.uid;

  // 2. Log into Android with SAME credentials -> MUST yield exact same UID
  const androidLoginRes = await callUnified('/api/auth/unified-login', {
      email: 'riya.student@gmail.com',
      password: 'Password@123',
      platform: 'android',
      deviceId: 'egd_dev_apk_pixel_33334444',
      deviceLabel: 'Android App (Pixel 8)'
    });
  const androidLoginData = await androidLoginRes.json();
  assert.equal(androidLoginRes.status, 200);
  assert.equal(androidLoginData.ok, true);
  assert.equal(androidLoginData.uid, sharedWebUid, 'Android login MUST return exact same Firebase UID');

  // Verify Firestore users/{uid} synced lastLoginPlatform without duplicating account
  const userDoc = await store.getDoc(`users/${sharedWebUid}`);
  assert.equal(userDoc.registrationPlatform, 'website');
  assert.equal(userDoc.lastLoginPlatform, 'android');

  // 3. Reverse test: Register on Android -> Log into Website -> exact same UID
  const apkSignupRes = await callUnified('/api/auth/unified-signup', {
      name: 'Aarav Shah',
      email: 'aarav.apk@gmail.com',
      password: 'AndroidPass@99',
      platform: 'android',
      deviceId: 'egd_dev_apk_samsung_55556666',
      deviceLabel: 'Android App (Galaxy S24)'
    });
  const apkSignupData = await apkSignupRes.json();
  assert.equal(apkSignupRes.status, 200);
  assert.equal(apkSignupData.ok, true);
  sharedAndroidUid = apkSignupData.uid;

  const webLoginRes = await callUnified('/api/auth/unified-login', {
      email: 'aarav.apk@gmail.com',
      password: 'AndroidPass@99',
      platform: 'website',
      deviceId: 'egd_dev_web_safari_77778888',
      deviceLabel: 'Safari on macOS'
    });
  const webLoginData = await webLoginRes.json();
  assert.equal(webLoginRes.status, 200);
  assert.equal(webLoginData.uid, sharedAndroidUid, 'Website login MUST return exact same Android UID');
});

// ============================================================================
// TEST B: Optional Email Verification (Never Mandatory, Never Blocks Login)
// ============================================================================
await runSuite('TEST B', 'Optional Email Verification (Unverified Login Succeeds + Optional Notice)', async () => {
  // Register & login with emailVerified === false (no Gmail verification, no Email OTP)
  const loginRes = await callUnified('/api/auth/unified-login', {
      email: 'riya.student@gmail.com',
      password: 'Password@123',
      platform: 'website',
      deviceId: 'egd_dev_web_chrome_11112222',
      deviceLabel: 'Chrome on Windows'
    });
  const data = await loginRes.json();
  assert.equal(loginRes.status, 200);
  assert.equal(data.ok, true);
  assert.equal(data.emailVerified, false);
  assert.equal(data.emailVerificationOptional, true);

  // Verify Website & Android HTML have ZERO mandatory emailVerified blocking returns
  for (const rel of ['website/index.html', 'android/app/src/main/assets/index.html']) {
    const html = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
    assert.ok(!html.includes('Please verify your email from Gmail first!'), `${rel} still blocks unverified login`);
    assert.ok(!html.includes('Email not verified yet! Verification link sent'), `${rel} still blocks unverified login`);
    assert.ok(html.includes('egd_unified_auth_v415.js'), `${rel} missing egd_unified_auth_v415.js`);
  }

  // Verify optional banner wording & 3 buttons exist in egd_unified_auth_v415.js
  const clientJs = fs.readFileSync(path.join(REPO_ROOT, 'website/egd_unified_auth_v415.js'), 'utf8');
  assert.ok(clientJs.includes('Your email address is not verified. Verify your email to improve account security.'));
  assert.ok(clientJs.includes('Verify Email'));
  assert.ok(clientJs.includes('Resend Verification Email'));
  assert.ok(clientJs.includes('Continue Without Verification'));
});

// ============================================================================
// TEST C: 4 Wrong Password Attempts = 15-Minute Lockout + Network Error Exclusion
// ============================================================================
await runSuite('TEST C', '4 Wrong Attempts -> 15-Min Lockout (Ignores 5xx/Network, Blocks Correct Password)', async () => {
  const email = 'riya.student@gmail.com';

  // Wrong attempts 1, 2, 3
  for (let i = 1; i <= 3; i++) {
    const r = await callUnified('/api/auth/unified-login', {
        email,
        password: 'WrongPassword!',
        platform: i % 2 === 0 ? 'android' : 'website',
        deviceId: 'egd_dev_web_chrome_11112222'
      });
    const d = await r.json();
    assert.equal(r.status, 401);
    assert.equal(d.failedAttempts, i, `Attempt ${i} should record failedAttempts=${i}`);
    assert.equal(d.isLocked, false);
  }

  // Simulate network failure + HTTP 503 -> MUST NOT increment failedAttempts or trigger lock!
  mockFirebaseFailureMode = 'NETWORK_ERROR';
  const netRes = await callUnified('/api/auth/unified-login', { email, password: 'WrongPassword!', platform: 'website', deviceId: 'egd_dev_web_chrome_11112222' });
  assert.equal(netRes.status, 503);

  mockFirebaseFailureMode = 'HTTP_503';
  const err503Res = await callUnified('/api/auth/unified-login', { email, password: 'WrongPassword!', platform: 'android', deviceId: 'egd_dev_apk_pixel_33334444' });
  assert.equal(err503Res.status, 503);
  mockFirebaseFailureMode = null;

  // Confirm still NOT locked after network/5xx errors
  const statusPre = await callUnified('/api/auth/lock-status', { email });
  const statusPreData = await statusPre.json();
  assert.equal(statusPreData.isLocked, false);
  assert.equal(statusPreData.failedAttempts, 3, 'Network/5xx errors MUST NOT count as wrong attempts');

  // 4th wrong attempt -> MUST lock for exactly 15 minutes with exact messages!
  const r4 = await callUnified('/api/auth/unified-login', {
      email,
      password: 'WrongPassword4!',
      platform: 'android',
      deviceId: 'egd_dev_apk_pixel_33334444'
    });
  const d4 = await r4.json();
  assert.equal(r4.status, 423);
  assert.equal(d4.code, 'ACCOUNT_LOCKED');
  assert.equal(d4.isLocked, true);
  assert.equal(d4.blockMessage, BLOCK_PRIMARY_MESSAGE);
  assert.equal(d4.blockSubMessage, BLOCK_SECONDARY_MESSAGE);
  assert.equal(d4.remainingSec, 900);

  // Even CORRECT password during active 15-min lock MUST remain blocked on BOTH platforms!
  const rCorrectWeb = await callUnified('/api/auth/unified-login', { email, password: 'Password@123', platform: 'website', deviceId: 'egd_dev_web_chrome_11112222' });
  assert.equal(rCorrectWeb.status, 423, 'Correct password on Website MUST be blocked during active 15-min lock');

  const rCorrectApk = await callUnified('/api/auth/unified-login', { email, password: 'Password@123', platform: 'android', deviceId: 'egd_dev_apk_pixel_33334444' });
  assert.equal(rCorrectApk.status, 423, 'Correct password on Android MUST be blocked during active 15-min lock');

  // Direct SDK bypass protection: protected Worker API lock check MUST return isLocked = true
  const directGuard = await checkAndNormalizeAccountLock(env, { uid: sharedWebUid, email });
  assert.equal(directGuard.isLocked, true, 'Protected Worker APIs must block locked UID');
});

// ============================================================================
// TEST D: Automatic Unblock After 15 Minutes (Zero Admin Intervention)
// ============================================================================
await runSuite('TEST D', 'Automatic Unblock After 15 Minutes (No Admin Intervention Required)', async () => {
  // Advance server clock by 14m 59s -> STILL locked (1s left)
  currentMockTime += (14 * 60 + 59) * 1000;
  const stillLocked = await callUnified('/api/auth/unified-login', {
      email: 'riya.student@gmail.com',
      password: 'Password@123',
      platform: 'website',
      deviceId: 'egd_dev_web_chrome_11112222'
    });
  assert.equal(stillLocked.status, 423);

  // Advance 2 more seconds (15m 01s total) -> MUST auto-unblock & allow immediate login!
  currentMockTime += 2000;
  const unlockedRes = await callUnified('/api/auth/unified-login', {
      email: 'riya.student@gmail.com',
      password: 'Password@123',
      platform: 'website',
      deviceId: 'egd_dev_web_chrome_11112222'
    });
  const unlockedData = await unlockedRes.json();
  assert.equal(unlockedRes.status, 200);
  assert.equal(unlockedData.ok, true);

  // Verify lock state & failedAttempts reset to 0 automatically
  const stAfter = await checkAndNormalizeAccountLock(env, { uid: sharedWebUid, email: 'riya.student@gmail.com' });
  assert.equal(stAfter.isLocked, false);
  assert.equal(stAfter.failedAttempts, 0);
});

// ============================================================================
// TEST E: Shared Lockout Across Wrong Password + Wrong OTP
// ============================================================================
await runSuite('TEST E', 'Shared 4-Attempt / 15-Min Lockout Across Password + OTP Failures', async () => {
  const email = 'aarav.apk@gmail.com';
  // 2 wrong password attempts
  await recordFailedAuthAttempt(env, { uid: sharedAndroidUid, email, reason: 'WRONG_PASSWORD', platform: 'website' });
  await recordFailedAuthAttempt(env, { uid: sharedAndroidUid, email, reason: 'WRONG_PASSWORD', platform: 'android' });
  // 2 wrong OTP attempts -> hits 4 total -> triggers exact 15-minute lock
  await recordFailedAuthAttempt(env, { uid: sharedAndroidUid, email, reason: 'WRONG_OTP', platform: 'website' });
  const res4 = await recordFailedAuthAttempt(env, { uid: sharedAndroidUid, email, reason: 'WRONG_OTP', platform: 'website' });

  assert.equal(res4.isLocked, true);
  assert.equal(res4.failedAttempts, 4);
  assert.ok((res4.remainingSeconds || res4.remainingSec) >= 899, 'Expected ~900s lock remaining');

  // Confirm secure-auth.js imports and calls recordFailedAuthAttempt on wrong OTP
  const secureAuthSrc = fs.readFileSync(path.join(REPO_ROOT, 'worker/src/secure-auth.js'), 'utf8');
  assert.ok(secureAuthSrc.includes('recordFailedAuthAttempt'), 'secure-auth.js must wire shared OTP lockout');
});

// ============================================================================
// TEST F: New Device Login Security Email Alert (No Duplicates, No Secrets)
// ============================================================================
await runSuite('TEST F', 'New Device Login Security Email Alert (Exact Format, No Duplicates, No Secrets)', async () => {
  const beforeCount = mockSentEmails.length;

  // 1. Repeat login on ALREADY trusted device -> ZERO new emails
  const repeatRes = await callUnified('/api/auth/unified-login', {
      email: 'riya.student@gmail.com',
      password: 'Password@123',
      platform: 'website',
      deviceId: 'egd_dev_web_chrome_11112222',
      deviceLabel: 'Chrome on Windows'
    });
  const repeatData = await repeatRes.json();
  assert.equal(repeatRes.status, 200);
  assert.equal(repeatData.device.isNewDevice, false);
  assert.equal(mockSentEmails.length, beforeCount, 'Known device MUST NOT send duplicate alert');

  // 2. Login from BRAND NEW device -> MUST send exact security alert email!
  const newDevRes = await callUnified('/api/auth/unified-login', {
      email: 'riya.student@gmail.com',
      password: 'Password@123',
      platform: 'android',
      deviceId: 'egd_dev_brand_new_oneplus_9999',
      deviceLabel: 'Android App (OnePlus 12)'
    });
  const newDevData = await newDevRes.json();
  assert.equal(newDevRes.status, 200);
  assert.equal(newDevData.device.isNewDevice, true);
  assert.equal(newDevData.device.emailAlertSent, true);
  assert.equal(mockSentEmails.length, beforeCount + 1, 'New device MUST trigger 1 security alert email');

  const emailPayload = mockSentEmails[mockSentEmails.length - 1];
  assert.equal(emailPayload.to, 'riya.student@gmail.com');
  assert.equal(emailPayload.subject, 'NEW DEVICE LOGIN ALERT — YOUR EGD ACCOUNT');
  assert.ok(emailPayload.textBody.includes('Android App (OnePlus 12)'));
  assert.ok(emailPayload.textBody.includes('EGD DRAFTING STUDI'));
  assert.ok(emailPayload.textBody.includes('ACCOUNT SECURITY TEAM'));
  assert.ok(!emailPayload.textBody.includes('Password@123'), 'Alert email MUST NEVER contain password');
  assert.ok(!emailPayload.textBody.includes('mock_id_tok_'), 'Alert email MUST NEVER contain auth token');

  // 3. Second login on that SAME newly-registered device -> ZERO duplicate email
  const repeatNewRes = await callUnified('/api/auth/unified-login', {
      email: 'riya.student@gmail.com',
      password: 'Password@123',
      platform: 'android',
      deviceId: 'egd_dev_brand_new_oneplus_9999',
      deviceLabel: 'Android App (OnePlus 12)'
    });
  const repeatNewData = await repeatNewRes.json();
  assert.equal(repeatNewData.device.isNewDevice, false);
  assert.equal(mockSentEmails.length, beforeCount + 1, 'Second login on same device MUST NOT resend alert');
});

// ============================================================================
// TEST G: Developer Dashboard Centralized User Security & Premium Visibility
// ============================================================================
await runSuite('TEST G', 'Developer Dashboard Returns All Security, Verification, Last Login & Premium Fields', async () => {
  const dashRes = await handleAdminPremiumDashboard(
    new URL(`${WORKER_BASE}/api/admin/premium/dashboard`),
    { uid: DEV_UID, email: 'shivangmanvar2009@gmail.com', isAdmin: true },
    env,
    BASE_HDRS
  );
  const dash = await dashRes.json();
  assert.equal(dashRes.status, 200);
  assert.equal(dash.ok, true);

  const aarav = dash.users.find((u) => u.uid === sharedAndroidUid);
  assert.ok(aarav, 'Aarav must appear in centralized dashboard');
  assert.equal(aarav.emailVerified, false);
  assert.equal(aarav.isLocked, true);
  assert.equal(aarav.accountStatus, 'BLOCKED');
  assert.equal(aarav.failedAttempts, 4);
  assert.ok(aarav.lockedUntil, 'lockedUntil must be populated for blocked user');
  assert.ok(aarav.lastLoginAt, 'lastLoginAt must be populated');
  assert.ok(aarav.lastLoginPlatform, 'lastLoginPlatform must be populated');

  const dashJs = fs.readFileSync(path.join(REPO_ROOT, 'website/egd_upi_payment_v413.js'), 'utf8');
  assert.ok(dashJs.includes('Failed Attempts:'));
  assert.ok(dashJs.includes('Not Verified'));
  assert.ok(dashJs.includes('🔒 BLOCKED'));
  assert.ok(dashJs.includes('Last Login:'));
});

// ============================================================================
// TEST H: Firestore Security Rules Protection & Client Isolation
// ============================================================================
await runSuite('TEST H', 'Firestore Security Rules Protect Lockout & Trusted Devices Without Mandatory emailVerified', async () => {
  const rules = fs.readFileSync(path.join(REPO_ROOT, 'website/firestore.rules'), 'utf8');
  assert.ok(rules.includes('match /auth_security/{uid}'), 'Missing auth_security rule');
  assert.ok(rules.includes('match /auth_security_email/{emailHash}'), 'Missing auth_security_email rule');
  assert.ok(rules.includes('match /trustedDevices/{deviceId}'), 'Missing trustedDevices rule');
  assert.ok(rules.includes("'failedAttempts'"), 'failedAttempts must be protected on users/{uid}');
  assert.ok(rules.includes("'lockedUntil'"), 'lockedUntil must be protected on users/{uid}');
  assert.ok(rules.includes("'accountStatus'"), 'accountStatus must be protected on users/{uid}');
  assert.ok(!rules.includes('request.auth.token.email_verified == true'), 'Rules MUST NOT force email_verified == true');

  // Verify Website & Android JS copies are 100% byte-identical
  const webAuthJs = fs.readFileSync(path.join(REPO_ROOT, 'website/egd_unified_auth_v415.js'), 'utf8');
  const apkAuthJs = fs.readFileSync(path.join(REPO_ROOT, 'android/app/src/main/assets/egd_unified_auth_v415.js'), 'utf8');
  assert.equal(webAuthJs, apkAuthJs, 'Website and Android egd_unified_auth_v415.js must be byte-identical');
});

globalThis.fetch = origFetch;
console.log(`\n========================================`);
console.log(`UNIFIED AUTH & SECURITY SUMMARY: ${passed} PASSED, ${failed} FAILED`);
console.log(`========================================`);
if (failed > 0) process.exit(1);
