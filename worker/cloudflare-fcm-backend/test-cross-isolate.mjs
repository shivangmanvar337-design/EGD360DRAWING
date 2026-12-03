import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;
import assert from 'node:assert/strict';
import { handleSecureAuthRoute, __resetTestStores } from './src/secure-auth.js';

let sentOtp = '';
const env = {
  OTP_HMAC_SECRET: 'test-cross-isolate-secret-key-at-least-32-characters',
  __testVerifyCredentials: async (email, pass) => ({ valid: true, uid: 'u1', email, displayName: 'Shivang' }),
  __testVerifyCaptcha: async () => ({ success: true }),
  __testSendEmail: async (to, otp) => { sentOtp = otp; },
  __testMintCustomToken: async (uid) => 'fb_tok_' + uid
};

async function post(path, body) {
  const req = new Request('https://egd.workers.dev' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const r = await handleSecureAuthRoute(req, env, new URL(req.url), { 'Content-Type': 'application/json' });
  return { status: r.status, data: await r.json() };
}

// 1. Login on Isolate A
const r1 = await post('/api/auth/login', { email: 'shivang@gmail.com', password: 'pw', captchaToken: 'cap_1234567890' });
assert.equal(r1.status, 200);
assert.match(sentOtp, /^\d{6}$/);

// SIMULATE CLOUDFLARE EDGE ISOLATE EVICTION (wipe all RAM!)
__resetTestStores();

// 2. Verify OTP on Isolate B (zero shared RAM!)
const r2 = await post('/api/auth/verify-otp', { txId: r1.data.txId, otp: sentOtp });
assert.equal(r2.status, 200, 'Verify OTP must succeed across Cloudflare isolates: ' + JSON.stringify(r2.data));

// SIMULATE SECOND ISOLATE EVICTION BEFORE COMPLETE-LOGIN!
__resetTestStores();

// 3. Complete Login on Isolate C (zero shared RAM!)
const r3 = await post('/api/auth/complete-login', { txId: r1.data.txId, completionToken: r2.data.completionToken });
assert.equal(r3.status, 200, 'Complete Login must succeed across Cloudflare isolates: ' + JSON.stringify(r3.data));
assert.equal(r3.data.ok, true);
console.log('✅ Cross-Isolate Stateless OTP + Complete-Login Test: PASSED!');
