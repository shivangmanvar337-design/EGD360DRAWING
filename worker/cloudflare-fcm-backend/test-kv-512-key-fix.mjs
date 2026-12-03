import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;
import assert from 'node:assert/strict';
import {
  assertValidKvKey,
  getUtf8ByteLength,
  KV_MAX_KEY_BYTES,
  loadTxState,
  signStatelessToken,
  handleSecureAuthRoute,
  __resetTestStores
} from './src/secure-auth.js';

function createStrictFakeKv() {
  const store = new Map();
  const recordedKeys = [];
  function check(op, key) {
    recordedKeys.push({ op, key, bytes: getUtf8ByteLength(key) });
    if (getUtf8ByteLength(key) > 512) {
      throw new Error(`KV ${op} failed: 414 UTF-8 encoded length of ${getUtf8ByteLength(key)} exceeds key length limit of 512.`);
    }
  }
  return {
    store,
    recordedKeys,
    async get(key) {
      check('GET', key);
      return store.has(key) ? store.get(key) : null;
    },
    async put(key, val) {
      check('PUT', key);
      store.set(key, String(val));
    },
    async delete(key) {
      check('DELETE', key);
      store.delete(key);
    }
  };
}

let passed = 0;
let failed = 0;
async function test(n, name, fn) {
  try {
    await fn();
    console.log(`PASS [${String(n).padStart(2, '0')}] | ${name}`);
    passed++;
  } catch (e) {
    console.error(`FAIL [${String(n).padStart(2, '0')}] | ${name} -> ${e.message}`);
    failed++;
  }
}

const STRONG_SECRET = 'kv-512-test-hmac-secret-0123456789abcdef0123456789abcdef';
const SHORT_TX = 'TX_0123456789abcdef0123456789abcdef';

// 1. Direct short TX_<32 hex> ID reads exact tx:<id> key
await test(1, 'Direct short TX_<32 hex> ID reads only tx:<id> (38 bytes)', async () => {
  __resetTestStores();
  const kv = createStrictFakeKv();
  const rec = { txId: SHORT_TX, uid: 'u1', email: 'a@b.com', credentialsVerified: true, captchaVerified: true };
  await kv.put(`tx:${SHORT_TX}`, JSON.stringify(rec));
  const out = await loadTxState({ AUTH_KV: kv, OTP_HMAC_SECRET: STRONG_SECRET }, SHORT_TX);
  assert.equal(out.txId, SHORT_TX);
  assert.equal(kv.recordedKeys.at(-1).key, `tx:${SHORT_TX}`);
  assert.equal(kv.recordedKeys.at(-1).bytes, 38);
});

// 2–6. Exact 598-byte signed stateless token regression: HMAC-verified FIRST, never sent to KV raw!
await test(2, 'Exact 598+ byte stateless token: HMAC-verified first, resolves via short tx:<id>, NEVER sends raw token to KV', async () => {
  __resetTestStores();
  const kv = createStrictFakeKv();
  const txObj = {
    txId: SHORT_TX,
    uid: 'wndMxxj8LmOGBYkJX7gklU9J9ty1',
    email: 'shivangmanvar2009@gmail.com',
    displayName: 'Shivang Manvar (EGD Drafting Studio Developer Account)',
    credentialsVerified: true,
    captchaVerified: true,
    otpVerified: false,
    completed: false,
    otpHash: 'a'.repeat(64),
    otpSalt: 'b'.repeat(32),
    otpExpiresAt: Date.now() + 300000,
    note: 'padding-to-exceed-598-bytes-'.repeat(8)
  };
  await kv.put(`tx:${SHORT_TX}`, JSON.stringify(txObj));
  const env = { AUTH_KV: kv, OTP_HMAC_SECRET: STRONG_SECRET };
  const token = await signStatelessToken(env, txObj);
  assert.ok(getUtf8ByteLength(`tx:${token}`) > 598, `Expected >598 bytes, got ${getUtf8ByteLength(`tx:${token}`)}`);

  kv.recordedKeys.length = 0;
  const loaded = await loadTxState(env, token);
  assert.equal(loaded.txId, SHORT_TX);
  assert.equal(kv.recordedKeys.length, 1);
  assert.equal(kv.recordedKeys[0].key, `tx:${SHORT_TX}`);
  assert.ok(kv.recordedKeys.every((k) => k.bytes <= KV_MAX_KEY_BYTES));
});

// 7. Tampered token rejected WITHOUT touching KV
await test(3, 'Tampered signed token rejected with ZERO KV calls', async () => {
  const kv = createStrictFakeKv();
  const env = { AUTH_KV: kv, OTP_HMAC_SECRET: STRONG_SECRET };
  const token = await signStatelessToken(env, { txId: SHORT_TX, uid: 'u1', email: 'a@b.com', credentialsVerified: true, captchaVerified: true });
  const tampered = token.slice(0, -2) + (token.endsWith('aa') ? 'bb' : 'aa');
  const res = await loadTxState(env, tampered);
  assert.equal(res, null);
  assert.equal(kv.recordedKeys.length, 0);
});

// 8. Malformed / very long client-supplied txId rejected WITHOUT touching KV
await test(4, 'Malformed and 2000-byte malicious client txId rejected with ZERO KV calls', async () => {
  const kv = createStrictFakeKv();
  const env = { AUTH_KV: kv, OTP_HMAC_SECRET: STRONG_SECRET };
  assert.equal(await loadTxState(env, 'not-a-valid-tx-or-token'), null);
  assert.equal(await loadTxState(env, 'X'.repeat(2000)), null);
  assert.equal(await loadTxState(env, ''), null);
  assert.equal(kv.recordedKeys.length, 0);
});

// 9. Signed token with invalid txId rejected WITHOUT touching KV
await test(5, 'Signed token containing non-TX_ txId rejected with ZERO KV calls', async () => {
  const kv = createStrictFakeKv();
  const env = { AUTH_KV: kv, OTP_HMAC_SECRET: STRONG_SECRET };
  const badTok = await signStatelessToken(env, { txId: '../bad_key', uid: 'u1', email: 'a@b.com', credentialsVerified: true, captchaVerified: true });
  assert.equal(await loadTxState(env, badTok), null);
  assert.equal(kv.recordedKeys.length, 0);
});

// 10–11. Token UID / email mismatch against stored KV record fails closed
await test(6, 'Token UID or email mismatch against stored KV record returns null (fail closed)', async () => {
  const kv = createStrictFakeKv();
  const env = { AUTH_KV: kv, OTP_HMAC_SECRET: STRONG_SECRET };
  await kv.put(`tx:${SHORT_TX}`, JSON.stringify({ txId: SHORT_TX, uid: 'real_uid', email: 'real@example.com', credentialsVerified: true, captchaVerified: true }));
  const wrongUidTok = await signStatelessToken(env, { txId: SHORT_TX, uid: 'other_uid', email: 'real@example.com', credentialsVerified: true, captchaVerified: true });
  const wrongEmailTok = await signStatelessToken(env, { txId: SHORT_TX, uid: 'real_uid', email: 'other@example.com', credentialsVerified: true, captchaVerified: true });
  assert.equal(await loadTxState(env, wrongUidTok), null);
  assert.equal(await loadTxState(env, wrongEmailTok), null);
});

// 12. Expired stateless fallback rejected when KV record is missing
await test(7, 'Expired stateless token rejected when KV record missing', async () => {
  const kv = createStrictFakeKv();
  const env = { AUTH_KV: kv, OTP_HMAC_SECRET: STRONG_SECRET };
  const expiredTok = await signStatelessToken(env, {
    txId: SHORT_TX, uid: 'u1', email: 'a@b.com', credentialsVerified: true, captchaVerified: true,
    otpExpiresAt: Date.now() - 20 * 60 * 1000
  });
  assert.equal(await loadTxState(env, expiredTok), null);
});

// 13. UTF-8 byte length guard accurately measures multi-byte non-ASCII keys
await test(8, 'UTF-8 key length guard measures multi-byte characters (200 Gujarati chars = 600 bytes > 512)', () => {
  const gujaratiKey = 'અ'.repeat(200); // 200 chars, 600 UTF-8 bytes
  assert.equal(gujaratiKey.length, 200);
  assert.equal(getUtf8ByteLength(gujaratiKey), 600);
  assert.throws(() => assertValidKvKey(gujaratiKey), /exceeds 512-byte limit/);
  assert.equal(assertValidKvKey('a'.repeat(512)), 'a'.repeat(512));
});

// 14–16. Full end-to-end Login -> OTP Sent -> Resend -> Verify OTP -> Complete Login with strict 512-byte Fake KV
await test(9, 'Full E2E flow (Login -> Verify OTP -> Complete Login) passes with strict 512-byte Fake KV', async () => {
  __resetTestStores();
  const kv = createStrictFakeKv();
  let sentOtp = '';
  const env = {
    AUTH_KV: kv,
    OTP_HMAC_SECRET: STRONG_SECRET,
    __testVerifyCredentials: async (email) => ({ valid: true, uid: 'wndMxxj8LmOGBYkJX7gklU9J9ty1', email, displayName: 'Shivang' }),
    __testVerifyCaptcha: async () => ({ success: true }),
    __testSendEmail: async (_to, otp) => { sentOtp = otp; },
    __testMintCustomToken: async (uid) => 'custom_tok_' + uid
  };
  const post = async (path, body) => {
    const req = new Request('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev' + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    const r = await handleSecureAuthRoute(req, env, new URL(req.url), { 'Content-Type': 'application/json' });
    return { status: r.status, data: await r.json() };
  };

  const rLogin = await post('/api/auth/login', { email: 'shivangmanvar2009@gmail.com', password: 'ValidPassword', captchaToken: 'cap_tok_1234567890' });
  assert.equal(rLogin.status, 200);
  assert.ok(rLogin.data.txId);
  assert.ok(/^\d{6}$/.test(sentOtp));

  // Verify OTP using the returned signed stateless txId token!
  const rVerify = await post('/api/auth/verify-otp', { txId: rLogin.data.txId, otp: sentOtp });
  assert.equal(rVerify.status, 200);
  assert.equal(rVerify.data.ok, true);
  assert.ok(rVerify.data.completionToken);

  // Reused OTP must fail
  const rReplay = await post('/api/auth/verify-otp', { txId: rLogin.data.txId, otp: sentOtp });
  assert.notEqual(rReplay.status, 200);

  // Complete login
  const rDone = await post('/api/auth/complete-login', { txId: rLogin.data.txId, completionToken: rVerify.data.completionToken });
  assert.equal(rDone.status, 200);
  assert.equal(rDone.data.uid, 'wndMxxj8LmOGBYkJX7gklU9J9ty1');

  // Assert EVERY single KV key touched in the entire flow was <= 512 UTF-8 bytes
  assert.ok(kv.recordedKeys.length > 0);
  assert.ok(kv.recordedKeys.every((k) => k.bytes <= 512));
});

console.log(`\nKV_512_KEY_FIX_SUMMARY: ${passed}/${passed + failed} PASSED, ${failed} FAILED`);
if (failed > 0) process.exit(1);
