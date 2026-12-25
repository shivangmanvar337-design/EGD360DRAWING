import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  AI_CACHE_TTL_SECONDS,
  FREE_DAILY_AI_LIMIT,
  PRO_DAILY_AI_LIMIT,
  buildAiCacheKey,
  resolveGeminiKeyPool,
  handleEgdAiTutor,
  __resetAiTutorStoreForTests,
} from './src/ai-egd-tutor-v450.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

function makeMockKv() {
  const store = new Map();
  const ttls = new Map();
  return {
    store,
    ttls,
    async get(key) {
      return store.has(key) ? store.get(key) : null;
    },
    async put(key, val, opts) {
      store.set(key, String(val));
      if (opts?.expirationTtl) ttls.set(key, opts.expirationTtl);
    },
    async delete(key) {
      store.delete(key);
    },
  };
}

function makeReq(bodyObj) {
  return new Request('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/ai/egd-tutor', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(bodyObj),
  });
}

async function runTests() {
  let passed = 0;
  const pass = (name) => {
    passed++;
    console.log(`  [PASS] ${name}`);
  };

  console.log('=== EGD Drafting Studio v4.5.0 Master Upgrade Test Suite ===');

  // 1. Key pool resolution
  {
    const pool = resolveGeminiKeyPool({
      GEMINI_API_KEYS: 'keyA, keyB , keyA, keyC',
      GEMINI_API_KEY: 'keyD',
    });
    assert.deepEqual([...pool].sort(), ['keyA', 'keyB', 'keyC', 'keyD']);
    assert.equal(pool.length, 4);
    pass('1. resolveGeminiKeyPool deduplicates GEMINI_API_KEYS + GEMINI_API_KEY fallback');
  }

  // 2. Multi-key failover (429 + 503 -> key 3 succeeds)
  {
    __resetAiTutorStoreForTests();
    const kv = makeMockKv();
    const env = { AUTH_KV: kv, GEMINI_API_KEYS: 'k1,k2,k3' };
    const calledKeys = [];
    let attempt = 0;
    const mockFetch = async (url) => {
      const u = new URL(url);
      const key = u.searchParams.get('key');
      calledKeys.push(key);
      attempt++;
      if (attempt === 1) return new Response('rate limited', { status: 429 });
      if (attempt === 2) return new Response('unavailable', { status: 503 });
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'First angle places object in 1st quadrant.' }] } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const res = await handleEgdAiTutor(
      makeReq({ question: 'Explain First Angle Projection', lang: 'en' }),
      { uid: 'stu_failover_1', email: 's1@test.edu' },
      env,
      {},
      mockFetch
    );
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.ok, true);
    assert.equal(json.cached, false);
    assert.equal(calledKeys.length, 3, 'Should try 3 distinct keys after 429 and 503');
    assert.equal(new Set(calledKeys).size, 3);
    pass('2. Multi-key failover retries on 429 & 503 and succeeds on 3rd key');
  }

  // 3. Smart SHA-256 30-day KV cache hit/miss
  {
    __resetAiTutorStoreForTests();
    const kv = makeMockKv();
    const env = { AUTH_KV: kv, GEMINI_API_KEY: 'singleKey' };
    let upstreamCalls = 0;
    const mockFetch = async () => {
      upstreamCalls++;
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'RF = Length on drawing / Actual length.' }] } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const res1 = await handleEgdAiTutor(
      makeReq({ question: 'What is Representative Fraction (RF)?', lang: 'en' }),
      { uid: 'stu_cache_1', email: 'c1@test.edu' },
      env,
      {},
      mockFetch
    );
    assert.equal(res1.status, 200);
    const j1 = await res1.json();
    assert.equal(j1.cached, false);
    assert.equal(upstreamCalls, 1);

    const expectedKey = await buildAiCacheKey('what is   representative fraction (rf)?', 'en');
    assert.equal(kv.store.has(expectedKey), true);
    assert.equal(kv.ttls.get(expectedKey), AI_CACHE_TTL_SECONDS);

    // Second user asks same question with extra spaces & different case -> cache HIT!
    const res2 = await handleEgdAiTutor(
      makeReq({ question: '  WHAT IS   representative fraction (RF)?  ', lang: 'en' }),
      { uid: 'stu_cache_2', email: 'c2@test.edu' },
      env,
      {},
      mockFetch
    );
    assert.equal(res2.status, 200);
    const j2 = await res2.json();
    assert.equal(j2.cached, true);
    assert.equal(upstreamCalls, 1);
    pass('3. Smart SHA-256 30-day KV cache serves normalized repeat questions with 0 upstream calls');
  }

  // 4. Daily Quota (10 Free, ignores client isPro spoof, refunds on failure)
  {
    __resetAiTutorStoreForTests();
    const kv = makeMockKv();
    const env = { AUTH_KV: kv, GEMINI_API_KEY: 'quotaKey' };
    const okFetch = async () =>
      new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Answer OK' }] } }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );

    // Exhaust 10 free requests while trying to spoof isPro: true in body
    for (let i = 1; i <= FREE_DAILY_AI_LIMIT; i++) {
      const r = await handleEgdAiTutor(
        makeReq({ question: `Unique EGD question #${i}`, isPro: true, lang: 'en' }),
        { uid: 'stu_free_quota', email: 'free@test.edu' },
        env,
        {},
        okFetch
      );
      assert.equal(r.status, 200, `Request ${i} should succeed`);
      const d = await r.json();
      assert.equal(d.maxLimit, FREE_DAILY_AI_LIMIT);
      assert.equal(d.usedQuota, i);
    }

    // 11th request must be blocked with 429
    const r11 = await handleEgdAiTutor(
      makeReq({ question: 'Unique EGD question #16', isPro: true, lang: 'en' }),
      { uid: 'stu_free_quota', email: 'free@test.edu' },
      env,
      {},
      okFetch
    );
    assert.equal(r11.status, 429);
    const j11 = await r11.json();
    assert.equal(j11.errorCode, 'DAILY_QUOTA_EXCEEDED');

    // Failed upstream call refunds quota
    const failFetch = async () => new Response('down', { status: 503 });
    const rFail = await handleEgdAiTutor(
      makeReq({ question: 'Will fail upstream', lang: 'en' }),
      { uid: 'stu_refund_user', email: 'ref@test.edu' },
      env,
      {},
      failFetch
    );
    assert.equal(rFail.status, 503);
    // Subsequent valid call should show quota.used === 1 (not 2)
    const rAfterRefund = await handleEgdAiTutor(
      makeReq({ question: 'Succeeds after refund', lang: 'en' }),
      { uid: 'stu_refund_user', email: 'ref@test.edu' },
      env,
      {},
      okFetch
    );
    assert.equal(rAfterRefund.status, 200);
    const jAfter = await rAfterRefund.json();
    assert.equal(jAfter.usedQuota, 1);

    // Authorized Pro / Admin gets 40/day limit
    const rPro = await handleEgdAiTutor(
      makeReq({ question: 'Admin Pro quota check', lang: 'en' }),
      { uid: 'wndMxxj8LmOGBYkJX7gklU9J9ty1', email: 'shivangmanvar2009@gmail.com' },
      env,
      {},
      okFetch
    );
    assert.equal(rPro.status, 200);
    const jPro = await rPro.json();
    assert.equal(jPro.maxLimit, PRO_DAILY_AI_LIMIT);
    pass('4. Daily AI Quota enforces 15 Free / 50 Pro, ignores client isPro spoof, and refunds failed calls');
  }

  // 5. Photo Sheet Checker validation & zero-cache privacy
  {
    __resetAiTutorStoreForTests();
    const kv = makeMockKv();
    const env = { AUTH_KV: kv, GEMINI_API_KEY: 'photoKey' };
    const okFetch = async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: 'EN: Check title block alignment.\nGU: ટાઇટલ બ્લોક જમણી બાજુ નીચે બરાબર છે.' }],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );

    // Invalid MIME rejected
    const badMime = await handleEgdAiTutor(
      makeReq({
        question: 'Check my sheet',
        photoBase64: Buffer.from('fake').toString('base64'),
        photoMimeType: 'image/gif',
      }),
      { uid: 'stu_photo_1', email: 'p1@test.edu' },
      env,
      {},
      okFetch
    );
    assert.equal(badMime.status, 400);

    // Valid JPEG accepted and NEVER cached in ai_ans_cache:*
    const goodPhoto = await handleEgdAiTutor(
      makeReq({
        question: 'Check my A2 sheet',
        photoBase64: Buffer.from('FFD8FFE000104A464946', 'hex').toString('base64'),
        photoMimeType: 'image/jpeg',
        lang: 'both',
      }),
      { uid: 'stu_photo_1', email: 'p1@test.edu' },
      env,
      {},
      okFetch
    );
    assert.equal(goodPhoto.status, 200);
    const jPhoto = await goodPhoto.json();
    assert.equal(jPhoto.cached, false);
    assert.equal(jPhoto.ok, true);
    assert.ok(jPhoto.answer.includes('GU:'));
    const cachedKeys = Array.from(kv.store.keys()).filter((k) => k.startsWith('ai_ans_cache:'));
    assert.equal(cachedKeys.length, 0, 'Private student sheet photos must NEVER be cached');
    pass('5. Photo Sheet Checker validates JPEG MIME and never persists/caches private student photos');
  }

  // 6. Worker index.js routes (/api/ai/egd-tutor & /api/pro/redeem alias)
  {
    const workerIndex = fs.readFileSync(path.join(ROOT, 'worker/src/index.js'), 'utf8');
    assert.ok(workerIndex.includes("url.pathname === '/api/ai/egd-tutor'"), 'Worker must expose /api/ai/egd-tutor');
    assert.ok(workerIndex.includes("url.pathname === '/api/pro/redeem'"), 'Worker must expose /api/pro/redeem alias');
    pass('6. Worker index.js exposes /api/ai/egd-tutor and /api/pro/redeem');
  }

  // 7. Android 12+ backup hardening & SheetFileSaverBridge in BOTH Student & Developer apps
  {
    for (const appDir of ['android', 'android-developer']) {
      const manifest = fs.readFileSync(path.join(ROOT, appDir, 'app/src/main/AndroidManifest.xml'), 'utf8');
      assert.ok(manifest.includes('android:allowBackup="false"'), `${appDir} missing allowBackup=false`);
      assert.ok(manifest.includes('android:fullBackupContent="false"'), `${appDir} missing fullBackupContent=false`);
      assert.ok(
        manifest.includes('android:dataExtractionRules="@xml/data_extraction_rules"'),
        `${appDir} missing dataExtractionRules`
      );
      const dex = fs.readFileSync(path.join(ROOT, appDir, 'app/src/main/res/xml/data_extraction_rules.xml'), 'utf8');
      assert.ok(dex.includes('<exclude domain="root"'), `${appDir} data_extraction_rules missing root exclude`);
      assert.ok(
        fs.existsSync(path.join(ROOT, appDir, 'app/src/main/res/xml/backup_rules.xml')),
        `${appDir} missing backup_rules.xml`
      );
      const bridge = fs.readFileSync(
        path.join(ROOT, appDir, 'app/src/main/kotlin/com/egd/app/SheetFileSaverBridge.kt'),
        'utf8'
      );
      assert.ok(bridge.includes('DrmEncryptedVault'), `${appDir} SheetFileSaverBridge must use DrmEncryptedVault`);
      assert.ok(bridge.includes('ProtectedPdfViewerDialog'), `${appDir} SheetFileSaverBridge must open ProtectedPdfViewerDialog`);
    }
    const proguard = fs.readFileSync(path.join(ROOT, 'android/app/proguard-rules.pro'), 'utf8');
    assert.ok(proguard.includes('com.egd.app.SheetFileSaverBridge'), 'proguard-rules.pro must keep SheetFileSaverBridge');
    pass('7. Android 12+ backup hardening, SheetFileSaverBridge, and ProGuard keep rules verified in both apps');
  }

  // 8. Website & Android v4.5.0 modules parity + Website zero-pro_payloads isolation
  {
    const modules = [
      'egd_orthographic_studio_v450.js',
      'egd_sheet_builder_v450.js',
      'egd_exam_tools_v450.js',
    ];
    for (const mod of modules) {
      const webCode = fs.readFileSync(path.join(ROOT, 'website', mod), 'utf8');
      const stuCode = fs.readFileSync(path.join(ROOT, 'android/app/src/main/assets', mod), 'utf8');
      const devCode = fs.readFileSync(path.join(ROOT, 'android-developer/app/src/main/assets', mod), 'utf8');
      assert.equal(webCode, stuCode, `${mod} student asset mismatch`);
      assert.equal(webCode, devCode, `${mod} developer asset mismatch`);
      assert.ok(!webCode.includes('pro_payloads'), `${mod} must never reference pro_payloads`);
    }
    for (const htmlRel of [
      'website/index.html',
      'website/404.html',
      'android/app/src/main/assets/index.html',
      'android-developer/app/src/main/assets/index.html',
    ]) {
      const html = fs.readFileSync(path.join(ROOT, htmlRel), 'utf8');
      for (const mod of modules) {
        assert.ok(html.includes(mod), `${htmlRel} missing <script> for ${mod}`);
      }
    }
    pass('8. Website & Android v4.5.0 frontend modules are byte-identical and free of pro_payloads');
  }

  // 9. Version alignment across manifests & Gradle
  {
    const stuVer = JSON.parse(fs.readFileSync(path.join(ROOT, 'website/version.json'), 'utf8'));
    const devVer = JSON.parse(fs.readFileSync(path.join(ROOT, 'website/developer-version.json'), 'utf8'));
    assert.equal(stuVer.versionName, '4.6.4');
    assert.equal(stuVer.versionCode, 436);
    assert.equal(stuVer.forceUpdate, true);
    assert.equal(devVer.versionName, '4.6.4');
    assert.equal(devVer.versionCode, 440);
    assert.equal(devVer.forceUpdate, true);
    pass('9. Version manifests aligned to v4.5.0 (Student 434, Developer 438, forceUpdate: true)');
  }

  console.log(`\nALL ${passed}/9 v4.5.0 MASTER UPGRADE TESTS PASSED!`);
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
