import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  verifyAiRecaptchaV3Token,
  handleEgdAiTutor,
  __resetAiTutorStoreForTests
} from './src/ai-egd-tutor-v450.js';
import { handleUnifiedAuthRoute } from './src/unified-auth-security.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

function makeMockKv() {
  const store = new Map();
  return {
    store,
    async get(k) { return store.has(k) ? store.get(k) : null; },
    async put(k, v) { store.set(k, String(v)); },
    async delete(k) { store.delete(k); }
  };
}

function makeReq(body, extraHeaders = {}) {
  return new Request('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/ai/egd-tutor', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...extraHeaders },
    body: JSON.stringify(body)
  });
}

async function run() {
  console.log('=== AI Logic / reCAPTCHA v3 / Worker Security Test Suite ===');
  const kv = makeMockKv();
  const baseEnv = {
    AUTH_KV: kv,
    GEMINI_API_KEY: 'test_gemini_secret_placeholder',
    RECAPTCHA_V3_SECRET_KEY: 'test_recaptcha_v3_secret_placeholder',
    RECAPTCHA_V3_MIN_SCORE: '0.5'
  };
  const student = { uid: 'stu_rc_1', email: 'student@gtu.ac.in' };

  // 1. Fail-closed when required and secret missing
  {
    const res = await verifyAiRecaptchaV3Token('tok', { RECAPTCHA_V3_REQUIRED: 'true' }, fetch);
    assert.equal(res.ok, false);
    assert.equal(res.status, 503);
    assert.equal(res.errorCode, 'RECAPTCHA_V3_NOT_CONFIGURED');
    console.log('  [PASS] 1. Fail-closed when RECAPTCHA_V3_REQUIRED=true without secret');
  }

  // 2. Reject missing token
  {
    __resetAiTutorStoreForTests();
    const res = await handleEgdAiTutor(makeReq({ question: 'Stress and strain?' }), student, baseEnv, {}, async () => {
      throw new Error('Should not call Gemini or siteverify when token missing');
    });
    assert.equal(res.status, 403);
    const j = await res.json();
    assert.equal(j.errorCode, 'RECAPTCHA_TOKEN_MISSING');
    console.log('  [PASS] 2. Missing reCAPTCHA token rejected with 403');
  }

  // 3. Reject failed siteverify
  {
    __resetAiTutorStoreForTests();
    const res = await handleEgdAiTutor(
      makeReq({ question: 'Stress and strain?', recaptchaToken: 'bad_tok' }),
      student,
      baseEnv,
      {},
      async () => new Response(JSON.stringify({ success: false, 'error-codes': ['invalid-input-response'] }), { status: 200 })
    );
    assert.equal(res.status, 403);
    assert.equal((await res.json()).errorCode, 'RECAPTCHA_FAILED');
    console.log('  [PASS] 3. Invalid reCAPTCHA token rejected with 403 RECAPTCHA_FAILED');
  }

  // 4. Reject hostname mismatch
  {
    __resetAiTutorStoreForTests();
    const res = await handleEgdAiTutor(
      makeReq({ question: 'Stress and strain?', recaptchaToken: 'wrong_host' }),
      student,
      baseEnv,
      {},
      async () => new Response(JSON.stringify({ success: true, score: 0.9, hostname: 'evil.example.com', action: 'gtu_ai_tutor' }), { status: 200 })
    );
    assert.equal(res.status, 403);
    assert.equal((await res.json()).errorCode, 'RECAPTCHA_HOSTNAME_MISMATCH');
    console.log('  [PASS] 4. Wrong hostname rejected with 403 RECAPTCHA_HOSTNAME_MISMATCH');
  }

  // 5. Reject action mismatch
  {
    __resetAiTutorStoreForTests();
    const res = await handleEgdAiTutor(
      makeReq({ question: 'Stress and strain?', recaptchaToken: 'wrong_action' }),
      student,
      baseEnv,
      {},
      async () => new Response(JSON.stringify({ success: true, score: 0.9, hostname: 'egd360drawing.web.app', action: 'login_spam' }), { status: 200 })
    );
    assert.equal(res.status, 403);
    assert.equal((await res.json()).errorCode, 'RECAPTCHA_ACTION_MISMATCH');
    console.log('  [PASS] 5. Action mismatch rejected with 403 RECAPTCHA_ACTION_MISMATCH');
  }

  // 6. Reject low score (< 0.5)
  {
    __resetAiTutorStoreForTests();
    const res = await handleEgdAiTutor(
      makeReq({ question: 'Stress and strain?', recaptchaToken: 'bot_tok' }),
      student,
      baseEnv,
      {},
      async () => new Response(JSON.stringify({ success: true, score: 0.2, hostname: 'egd360drawing.web.app', action: 'gtu_ai_tutor' }), { status: 200 })
    );
    assert.equal(res.status, 403);
    assert.equal((await res.json()).errorCode, 'RECAPTCHA_LOW_SCORE');
    console.log('  [PASS] 6. Score < 0.5 rejected with 403 RECAPTCHA_LOW_SCORE');
  }

  // 7. Accept valid reCAPTCHA token & Physics text prompt (gemini-2.5-flash)
  {
    __resetAiTutorStoreForTests();
    kv.store.clear();
    let seenGeminiModel = '';
    let seenPrompt = '';
    const mockFetch = async (url, init) => {
      if (String(url).includes('recaptcha/api/siteverify')) {
        return new Response(JSON.stringify({ success: true, score: 0.9, hostname: 'egd360drawing.web.app', action: 'gtu_ai_tutor' }), { status: 200 });
      }
      if (String(url).includes('generativelanguage.googleapis.com')) {
        seenGeminiModel = String(url);
        seenPrompt = String(init?.body || '');
        return new Response(JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'Stress is internal restoring force per unit area ($\\sigma = \\frac{F}{A}$). Strain is $\\varepsilon = \\frac{\\Delta L}{L}$.' }] } }]
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      throw new Error(`Unexpected URL: ${url}`);
    };
    const res = await handleEgdAiTutor(
      makeReq({
        question: 'What is the definition of stress and strain',
        subjectId: 'physics',
        markType: '4m',
        easyLang: true,
        recaptchaToken: 'good_tok'
      }),
      student,
      baseEnv,
      {},
      mockFetch
    );
    assert.equal(res.status, 200);
    const j = await res.json();
    assert.equal(j.ok, true);
    assert.ok(j.answer.includes('Stress'));
    assert.ok(seenGeminiModel.includes('gemini-2.5-flash'));
    assert.ok(seenPrompt.includes('BE01RR0021'), 'Physics prompt must ground on BE01RR0021');
    console.log('  [PASS] 7. Valid reCAPTCHA (score 0.9) + Physics text prompt routed to gemini-2.5-flash');
  }

  // 8. Accept valid JPEG image doubt & never cache private photo
  {
    __resetAiTutorStoreForTests();
    kv.store.clear();
    const mockFetch = async (url) => {
      if (String(url).includes('recaptcha/api/siteverify')) {
        return new Response(JSON.stringify({ success: true, score: 0.85, hostname: 'egd360drawing.web.app', action: 'gtu_ai_tutor' }), { status: 200 });
      }
      return new Response(JSON.stringify({
        candidates: [{ content: { parts: [{ text: 'Step-by-step image analysis complete.' }] } }]
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    const res = await handleEgdAiTutor(
      makeReq({
        question: 'Solve this photo',
        subjectId: 'physics',
        photoBase64: Buffer.from('FFD8FFE000104A464946', 'hex').toString('base64'),
        photoMimeType: 'image/jpeg',
        recaptchaToken: 'good_img_tok'
      }),
      student,
      baseEnv,
      {},
      mockFetch
    );
    assert.equal(res.status, 200);
    assert.equal((await res.json()).ok, true);
    assert.equal(Array.from(kv.store.keys()).filter((k) => k.startsWith('ai_ans_cache:')).length, 0);
    console.log('  [PASS] 8. Image doubt accepted with valid reCAPTCHA and never cached');
  }

  // 9. Frontend single-init guard, site key, secret hygiene & 3-way asset parity
  {
    const webAi = fs.readFileSync(path.join(ROOT, 'website/gtu_ai_tutor_v490.js'), 'utf8');
    const fbCfg = fs.readFileSync(path.join(ROOT, 'website/firebase-config.js'), 'utf8');
    assert.ok(webAi.includes('__egtFirebaseModularApp') && webAi.includes('__egtFirebaseAppCheckInstance'), 'Single-init window guards required');
    assert.ok(webAi.includes('ReCaptchaEnterpriseProvider') && webAi.includes('6LfOSlMuAAAAAHUlDHDPPnyK3x-TIqZSezHs2L6o'), 'Active Fraud Defense site key required');
    assert.ok(fbCfg.includes('6LfOSlMuAAAAAHUlDHDPPnyK3x-TIqZSezHs2L6o'), 'firebase-config.js must carry verified site key');
    assert.ok(webAi.includes('useLimitedUseAppCheckTokens: true') && webAi.includes('getLimitedUseToken'), 'Limited-use tokens required for Replay protection');
    assert.ok(webAi.includes('gtuAiPhotoInp') && webAi.includes('callWorkerAiFallback'), 'Photo upload & secure Worker fallback must be wired');
    for (const badSecret of ['RECAPTCHA_V3_SECRET_KEY =', 'RECAPTCHA_SECRET_KEY =', 'GEMINI_API_KEY =', 'OTP_HMAC_SECRET =']) {
      assert.ok(!webAi.includes(badSecret) && !fbCfg.includes(badSecret), `Secret assignment ${badSecret} must never appear in frontend`);
    }
    for (const dir of ['android/app/src/main/assets', 'android-developer/app/src/main/assets']) {
      assert.ok(fs.readFileSync(path.join(ROOT, 'website/gtu_ai_tutor_v490.js')).equals(fs.readFileSync(path.join(ROOT, dir, 'gtu_ai_tutor_v490.js'))), `Asset mismatch in ${dir}`);
    }
    const wIdx = fs.readFileSync(path.join(ROOT, 'worker/src/index.js'), 'utf8');
    assert.ok(wIdx.includes('X-Recaptcha-Token') && wIdx.includes('recaptchaV3Configured'), 'Worker CORS & health flag must be updated');
    console.log('  [PASS] 9. Single-init guard, verified key, zero frontend secrets & 3-way asset parity OK');
  }

  // 10. Login & Sign Up reCAPTCHA v3 protection (website strictly checked, android unaffected)
  {
    const memDocs = new Map();
    const authEnv = {
      RECAPTCHA_V3_SECRET_KEY: 'test_recaptcha_v3_secret_placeholder',
      RECAPTCHA_V3_MIN_SCORE: '0.5',
      __testVerifyCredentials: async (email) => ({ valid: true, uid: 'u1', email, displayName: 'Student 1' }),
      __testSignUp: async ({ email, displayName }) => ({ ok: true, uid: 'u2', email, displayName, idToken: 'tok', refreshToken: 'rt' }),
      __paymentStore: {
        async getDoc(p) { return memDocs.get(p) || null; },
        async setDoc(p, d) { memDocs.set(p, { ...d }); },
        async listDocs() { return []; }
      },
      AUTH_KV: makeMockKv()
    };
    const makeAuthReq = (p, body) => new Request(`https://egd-pro-fcm-backend.shivangmanvar337.workers.dev${p}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });

    // Website login missing token -> 403
    const rMiss = await handleUnifiedAuthRoute(
      makeAuthReq('/api/auth/unified-login', { email: 'a@gtu.ac.in', password: 'secret', platform: 'website' }),
      authEnv, new URL('https://x/api/auth/unified-login'), {}, async () => { throw new Error('must not call'); }
    );
    assert.equal(rMiss.status, 403);
    assert.equal((await rMiss.json()).code, 'RECAPTCHA_TOKEN_MISSING');

    // Website signup with login action -> 403 action mismatch
    const rWrongAct = await handleUnifiedAuthRoute(
      makeAuthReq('/api/auth/unified-signup', { name: 'A', email: 'b@gtu.ac.in', password: 'password123', platform: 'website', recaptchaToken: 'tok' }),
      authEnv, new URL('https://x/api/auth/unified-signup'), {},
      async () => new Response(JSON.stringify({ success: true, score: 0.9, hostname: 'egd360drawing.web.app', action: 'auth_login' }), { status: 200 })
    );
    assert.equal(rWrongAct.status, 403);
    assert.equal((await rWrongAct.json()).code, 'RECAPTCHA_ACTION_MISMATCH');

    // Website login with valid auth_login score 0.9 -> 200
    const rOkLogin = await handleUnifiedAuthRoute(
      makeAuthReq('/api/auth/unified-login', { email: 'a@gtu.ac.in', password: 'secret', platform: 'website', recaptchaToken: 'ok_tok' }),
      authEnv, new URL('https://x/api/auth/unified-login'), {},
      async () => new Response(JSON.stringify({ success: true, score: 0.9, hostname: 'egd360drawing.web.app', action: 'auth_login' }), { status: 200 })
    );
    assert.equal(rOkLogin.status, 200);
    assert.equal((await rOkLogin.json()).ok, true);

    // Website signup with valid auth_signup score 0.8 -> 200
    const rOkSignup = await handleUnifiedAuthRoute(
      makeAuthReq('/api/auth/unified-signup', { name: 'B', email: 'b@gtu.ac.in', password: 'password123', platform: 'website', recaptchaToken: 'ok_tok2' }),
      authEnv, new URL('https://x/api/auth/unified-signup'), {},
      async () => new Response(JSON.stringify({ success: true, score: 0.8, hostname: 'egd360drawing.web.app', action: 'auth_signup' }), { status: 200 })
    );
    assert.equal(rOkSignup.status, 200);
    assert.equal((await rOkSignup.json()).ok, true);

    // Android native login bypasses web reCAPTCHA v3 requirement -> 200
    const rAnd = await handleUnifiedAuthRoute(
      makeAuthReq('/api/auth/unified-login', { email: 'a@gtu.ac.in', password: 'secret', platform: 'android' }),
      authEnv, new URL('https://x/api/auth/unified-login'), {}, async () => { throw new Error('must not call siteverify'); }
    );
    assert.equal(rAnd.status, 200);

    // Frontend parity & active key check on egd_unified_auth_v415.js
    const webAuth = fs.readFileSync(path.join(ROOT, 'website/egd_unified_auth_v415.js'), 'utf8');
    assert.ok(webAuth.includes('6LfOSlMuAAAAAHUlDHDPPnyK3x-TIqZSezHs2L6o') && webAuth.includes('auth_login') && webAuth.includes('auth_signup') && webAuth.includes('egdwRecaptchaV3Status'), 'Unified auth JS must wire reCAPTCHA v3 on Login and Sign Up');
    for (const dir of ['android/app/src/main/assets', 'android-developer/app/src/main/assets']) {
      assert.ok(fs.readFileSync(path.join(ROOT, 'website/egd_unified_auth_v415.js')).equals(fs.readFileSync(path.join(ROOT, dir, 'egd_unified_auth_v415.js'))), `egd_unified_auth_v415.js mismatch in ${dir}`);
    }
    console.log('  [PASS] 10. Login & Sign Up reCAPTCHA v3 checks, Android pass-through & 3-way parity OK');
  }

  console.log('\nALL 10/10 AI SECURITY & RECAPTCHA V3 TESTS PASSED (mocked upstream fetch).');
}

run().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
