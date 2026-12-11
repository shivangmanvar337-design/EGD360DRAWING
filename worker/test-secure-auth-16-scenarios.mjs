import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;
import assert from 'node:assert/strict';
import {
  handleSecureAuthRoute,
  maskEmail,
  __getAuditLogsForTest,
  __resetTestStores
} from './src/secure-auth.js';

let virtualNow = 1763900000000;
let sentEmails = [];
let networkDown = false;

const USERS = {
  'shivang@gmail.com': { uid: 'uid_shivang_01', password: 'CorrectPassword@123', displayName: 'Shivang' }
};

function makeEnv() {
  return {
    OTP_HMAC_SECRET: 'test-hmac-secret-key-256bit-0123456789abcdef',
    __now: () => virtualNow,
    __testVerifyCredentials: async (email, password) => {
      if (networkDown) throw new Error('Network unreachable');
      const u = USERS[email];
      if (!u || u.password !== password) return { valid: false };
      return { valid: true, uid: u.uid, email, displayName: u.displayName };
    },
    __testVerifyCaptcha: async (token) => {
      if (token.startsWith('valid-cap-')) return { success: true };
      if (token.startsWith('expired-cap-')) return { success: false, 'error-codes': ['timeout-or-duplicate'] };
      return { success: false, 'error-codes': ['invalid-input-response'] };
    },
    __testSendEmail: async (toEmail, otpCode) => {
      sentEmails.push({ toEmail, otpCode, at: virtualNow });
    },
    __testMintCustomToken: async (uid, claims) => `fb_custom_tok_${uid}_${claims.authMethod}`
  };
}

async function callApi(path, body, extraHeaders = {}) {
  const req = new Request(`https://shivangmanvar2009.egd360studio.workers.dev${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.10', ...extraHeaders },
    body: JSON.stringify(body || {})
  });
  const res = await handleSecureAuthRoute(req, makeEnv(), new URL(req.url), { 'Content-Type': 'application/json' });
  const data = await res.json();
  return { status: res.status, data, headers: res.headers };
}

const results = [];
async function runTest(num, name, fn) {
  __resetTestStores();
  sentEmails = [];
  networkDown = false;
  virtualNow = 1763900000000;
  try {
    await fn();
    results.push({ num, name, status: 'PASS' });
    console.log(`✅ [${String(num).padStart(2, '0')}] PASS: ${name}`);
  } catch (err) {
    results.push({ num, name, status: 'FAIL', error: err.message });
    console.error(`❌ [${String(num).padStart(2, '0')}] FAIL: ${name} -> ${err.message}`);
    process.exitCode = 1;
  }
}

// 1. Correct email + correct password + valid CAPTCHA + valid OTP = LOGIN SUCCESS
await runTest(1, 'Correct email + password + valid CAPTCHA + valid OTP = LOGIN SUCCESS', async () => {
  const r1 = await callApi('/api/auth/login', { email: 'shivang@gmail.com', password: 'CorrectPassword@123', captchaToken: 'valid-cap-001' });
  assert.equal(r1.status, 200);
  assert.equal(r1.data.ok, true);
  assert.equal(r1.data.maskedEmail, 'sh*****@gmail.com');
  assert.equal(sentEmails.length, 1);
  assert.match(sentEmails[0].otpCode, /^\d{6}$/);
  assert.equal(JSON.stringify(r1.data).includes(sentEmails[0].otpCode), false, 'OTP must never leak in API response');

  const r2 = await callApi('/api/auth/verify-otp', { txId: r1.data.txId, otp: sentEmails[0].otpCode });
  assert.equal(r2.status, 200);
  assert.equal(r2.data.ok, true);
  assert.ok(r2.data.completionToken);

  const r3 = await callApi('/api/auth/complete-login', { txId: r1.data.txId, completionToken: r2.data.completionToken });
  assert.equal(r3.status, 200);
  assert.equal(r3.data.ok, true);
  assert.ok(r3.data.customToken.startsWith('fb_custom_tok_'));
  assert.ok(r3.headers.get('Set-Cookie').includes('HttpOnly; Secure; SameSite=Lax'));
  // Ensure audit logs never contain plaintext password or OTP
  const logsStr = JSON.stringify(__getAuditLogsForTest());
  assert.equal(logsStr.includes('CorrectPassword@123'), false);
  assert.equal(logsStr.includes(sentEmails[0].otpCode), false);
});

// 2. Incorrect password = LOGIN BLOCKED
await runTest(2, 'Incorrect password = LOGIN BLOCKED (no OTP sent)', async () => {
  const r = await callApi('/api/auth/login', { email: 'shivang@gmail.com', password: 'WrongPassword!', captchaToken: 'valid-cap-002' });
  assert.equal(r.status, 401);
  assert.equal(r.data.ok, false);
  assert.equal(sentEmails.length, 0);
});

// 3. Unregistered email = LOGIN BLOCKED (generic message prevents enumeration)
await runTest(3, 'Unregistered email = LOGIN BLOCKED (generic error)', async () => {
  const r = await callApi('/api/auth/login', { email: 'nobody@gmail.com', password: 'CorrectPassword@123', captchaToken: 'valid-cap-003' });
  assert.equal(r.status, 401);
  assert.equal(r.data.error, 'Invalid email or password.');
  assert.equal(sentEmails.length, 0);
});

// 4. CAPTCHA not completed = OTP NOT SENT
await runTest(4, 'CAPTCHA not completed = OTP NOT SENT', async () => {
  const r = await callApi('/api/auth/login', { email: 'shivang@gmail.com', password: 'CorrectPassword@123', captchaToken: '' });
  assert.equal(r.status, 403);
  assert.equal(sentEmails.length, 0);
});

// 5. Invalid CAPTCHA = LOGIN BLOCKED
await runTest(5, 'Invalid CAPTCHA = LOGIN BLOCKED', async () => {
  const r = await callApi('/api/auth/login', { email: 'shivang@gmail.com', password: 'CorrectPassword@123', captchaToken: 'invalid-cap-999' });
  assert.equal(r.status, 403);
  assert.equal(sentEmails.length, 0);
});

// 6. Expired or Reused CAPTCHA = LOGIN BLOCKED
await runTest(6, 'Expired & Reused CAPTCHA = LOGIN BLOCKED', async () => {
  const rExp = await callApi('/api/auth/login', { email: 'shivang@gmail.com', password: 'CorrectPassword@123', captchaToken: 'expired-cap-001' });
  assert.equal(rExp.status, 403);
  assert.equal(sentEmails.length, 0);

  const rOk = await callApi('/api/auth/login', { email: 'shivang@gmail.com', password: 'CorrectPassword@123', captchaToken: 'valid-cap-replay' });
  assert.equal(rOk.status, 200);
  const rReplay = await callApi('/api/auth/login', { email: 'shivang@gmail.com', password: 'CorrectPassword@123', captchaToken: 'valid-cap-replay' });
  assert.equal(rReplay.status, 403);
});

// 7. Wrong OTP = LOGIN BLOCKED
await runTest(7, 'Wrong OTP = LOGIN BLOCKED', async () => {
  const r1 = await callApi('/api/auth/login', { email: 'shivang@gmail.com', password: 'CorrectPassword@123', captchaToken: 'valid-cap-007' });
  const wrongOtp = sentEmails[0].otpCode === '000000' ? '111111' : '000000';
  const r2 = await callApi('/api/auth/verify-otp', { txId: r1.data.txId, otp: wrongOtp });
  assert.equal(r2.status, 401);
  assert.equal(r2.data.attemptsRemaining, 4);
});

// 8. Expired OTP (> 5 minutes) = LOGIN BLOCKED
await runTest(8, 'Expired OTP (> 5 minutes) = LOGIN BLOCKED', async () => {
  const r1 = await callApi('/api/auth/login', { email: 'shivang@gmail.com', password: 'CorrectPassword@123', captchaToken: 'valid-cap-008' });
  virtualNow += 5 * 60 * 1000 + 1000; // 5m 1s later
  const r2 = await callApi('/api/auth/verify-otp', { txId: r1.data.txId, otp: sentEmails[0].otpCode });
  assert.equal(r2.status, 410);
  assert.equal(r2.data.expired, true);
});

// 9. Reused OTP = LOGIN BLOCKED
await runTest(9, 'Reused OTP = LOGIN BLOCKED (single-use)', async () => {
  const r1 = await callApi('/api/auth/login', { email: 'shivang@gmail.com', password: 'CorrectPassword@123', captchaToken: 'valid-cap-009' });
  const otp = sentEmails[0].otpCode;
  const r2 = await callApi('/api/auth/verify-otp', { txId: r1.data.txId, otp });
  assert.equal(r2.status, 200);
  const r3 = await callApi('/api/auth/verify-otp', { txId: r1.data.txId, otp });
  assert.equal(r3.status, 403);
});

// 10. More than 5 wrong OTP attempts = OTP VERIFICATION LOCKED
await runTest(10, 'More than 5 wrong OTP attempts = OTP VERIFICATION LOCKED', async () => {
  const r1 = await callApi('/api/auth/login', { email: 'shivang@gmail.com', password: 'CorrectPassword@123', captchaToken: 'valid-cap-010' });
  const wrongOtp = sentEmails[0].otpCode === '999999' ? '888888' : '999999';
  for (let i = 1; i <= 5; i++) {
    const rw = await callApi('/api/auth/verify-otp', { txId: r1.data.txId, otp: wrongOtp });
    if (i < 5) assert.equal(rw.status, 401);
    else { assert.equal(rw.status, 423); assert.equal(rw.data.locked, true); }
  }
  // Even the real OTP must now be rejected because transaction is locked
  const rReal = await callApi('/api/auth/verify-otp', { txId: r1.data.txId, otp: sentEmails[0].otpCode });
  assert.equal(rReal.status, 423);
});

// 11. Resend before 60 seconds = BLOCKED
await runTest(11, 'Resend before 60 seconds = BLOCKED', async () => {
  const r1 = await callApi('/api/auth/login', { email: 'shivang@gmail.com', password: 'CorrectPassword@123', captchaToken: 'valid-cap-011' });
  virtualNow += 30 * 1000; // only 30s elapsed
  const rRes = await callApi('/api/auth/resend-otp', { txId: r1.data.txId });
  assert.equal(rRes.status, 429);
  assert.equal(sentEmails.length, 1);
});

// 12. New OTP issued = Previous OTP INVALID
await runTest(12, 'New OTP issued = Previous OTP INVALID', async () => {
  const r1 = await callApi('/api/auth/login', { email: 'shivang@gmail.com', password: 'CorrectPassword@123', captchaToken: 'valid-cap-012' });
  const oldOtp = sentEmails[0].otpCode;
  virtualNow += 61 * 1000; // past 60s cooldown
  const rRes = await callApi('/api/auth/resend-otp', { txId: r1.data.txId });
  assert.equal(rRes.status, 200);
  const newOtp = sentEmails[1].otpCode;
  if (oldOtp !== newOtp) {
    const rOld = await callApi('/api/auth/verify-otp', { txId: r1.data.txId, otp: oldOtp });
    assert.equal(rOld.status, 401);
  }
  const rNew = await callApi('/api/auth/verify-otp', { txId: r1.data.txId, otp: newOtp });
  assert.equal(rNew.status, 200);
});

// 13. Network failure = No unauthorized login
await runTest(13, 'Network failure = No unauthorized login', async () => {
  networkDown = true;
  let threw = false;
  let res = null;
  try {
    res = await callApi('/api/auth/login', { email: 'shivang@gmail.com', password: 'CorrectPassword@123', captchaToken: 'valid-cap-013' });
  } catch (_) {
    threw = true;
  }
  if (!threw) {
    assert.ok(res && res.status >= 500, `Expected HTTP 5xx on network failure, got ${res?.status}`);
    assert.ok(!res.data?.txId && !res.data?.sessionId && !res.data?.authenticated, 'Must never issue txId or session on network failure');
  }
  assert.equal(sentEmails.length, 0);
});

// 14. Direct dashboard URL access without authentication = BLOCKED
await runTest(14, 'Direct dashboard / session access without auth = BLOCKED', async () => {
  const r = await callApi('/api/auth/verify-session', {});
  assert.equal(r.status, 401);
  assert.equal(r.data.authenticated, false);
});

// 15. APK restart = Session handled securely (valid session persists across requests)
await runTest(15, 'APK restart = Validated session persists securely', async () => {
  const r1 = await callApi('/api/auth/login', { email: 'shivang@gmail.com', password: 'CorrectPassword@123', captchaToken: 'valid-cap-015' });
  const r2 = await callApi('/api/auth/verify-otp', { txId: r1.data.txId, otp: sentEmails[0].otpCode });
  const r3 = await callApi('/api/auth/complete-login', { txId: r1.data.txId, completionToken: r2.data.completionToken });
  const rCheck = await callApi('/api/auth/verify-session', { sessionId: r3.data.sessionId });
  assert.equal(rCheck.status, 200);
  assert.equal(rCheck.data.authenticated, true);
  assert.equal(rCheck.data.uid, 'uid_shivang_01');
});

// 16. Logout = Session terminated
await runTest(16, 'Logout = Session terminated & cookie cleared', async () => {
  const r1 = await callApi('/api/auth/login', { email: 'shivang@gmail.com', password: 'CorrectPassword@123', captchaToken: 'valid-cap-016' });
  const r2 = await callApi('/api/auth/verify-otp', { txId: r1.data.txId, otp: sentEmails[0].otpCode });
  const r3 = await callApi('/api/auth/complete-login', { txId: r1.data.txId, completionToken: r2.data.completionToken });
  const rOut = await callApi('/api/auth/logout', { sessionId: r3.data.sessionId });
  assert.equal(rOut.status, 200);
  assert.ok(rOut.headers.get('Set-Cookie').includes('Max-Age=0'));
  const rAfter = await callApi('/api/auth/verify-session', { sessionId: r3.data.sessionId });
  assert.equal(rAfter.status, 401);
  assert.equal(rAfter.data.authenticated, false);
});

console.log(`\n=== SUMMARY: ${results.filter(r => r.status === 'PASS').length}/16 PASSED ===`);
