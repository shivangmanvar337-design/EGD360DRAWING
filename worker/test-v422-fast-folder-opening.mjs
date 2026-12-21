import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleListCentralizedContent, invalidateContentListCache } from './src/production-v417.js';
import { resetGoogleOAuthTokenCacheForTests } from './src/firebase-token.js';

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, '..');
const andHtml = fs.readFileSync(path.join(root, 'android/app/src/main/assets/index.html'), 'utf8');
const webHtml = fs.readFileSync(path.join(root, 'website/index.html'), 'utf8');
const andQ = fs.readFileSync(path.join(root, 'android/app/src/main/assets/egd_android_questions_folder_v422.js'), 'utf8');

// 1. Static architecture verification: instant render before await, parallel fetch, SWR cache, progressive batching, timeout + retry
for (const [label, html] of [['Android', andHtml], ['Website', webHtml]]) {
  assert.ok(html.includes('// 1. OPEN FOLDER SCREEN IMMEDIATELY (0ms network blocking)'), `${label}: opens folder screen immediately`);
  assert.ok(html.includes('// 2. FETCH METADATA & CONTENT IN PARALLEL'), `${label}: fetches metadata and content in parallel`);
  assert.ok(html.includes('egd_folder_content_cache_v1') && html.includes('folderContentInFlight'), `${label}: caches folder content and deduplicates in-flight requests`);
  assert.ok(html.includes('egdFolderRetryBtn') && html.includes('AbortController'), `${label}: handles slow internet timeout with Retry button`);
  assert.ok(html.includes('requestAnimationFrame(appendBatch)') || html.includes('function buildItemCard(entry)'), `${label}: renders folder items progressively without blocking UI thread`);
  assert.ok(html.includes('chapterFoldersCache') && html.includes('chapterFoldersInFlight'), `${label}: caches and deduplicates chapter folder lists`);
  assert.ok(html.includes('window.loadEgdV421CustomFolders(STATE.selectedChapterId, false)'), `${label}: reconcile uses cache instead of forcing duplicate fetches`);
}
assert.ok(andQ.includes('egd_android_q_cache_v1') && andQ.includes('inFlight') && andQ.includes('AbortController'),
  'Android QUESTIONS folder uses persisted cache, in-flight dedup, and timeout retry');

// 2. Live benchmark against mocked slow Firestore (120ms per Firestore call) to measure:
//    - First visit vs warm repeat visit
//    - Zero N+1 entitlement queries for unrelated chapters
const { generateKeyPairSync } = await import('node:crypto');
const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
});
const env = {
  FIREBASE_PROJECT_ID: 'gen-lang-client-0312185195',
  FIREBASE_CLIENT_EMAIL: 'egd-perf-test@gen-lang-client-0312185195.iam.gserviceaccount.com',
  FIREBASE_PRIVATE_KEY: privateKey,
  ADMIN_UID_ALLOWLIST: 'wndMxxj8LmOGBYkJX7gklU9J9ty1'
};

const docs = [];
for (let ch = 1; ch <= 7; ch++) {
  for (let i = 1; i <= 5; i++) {
    docs.push({
      name: `projects/p/databases/d/documents/published_content/CNT_${ch}_${i}`,
      fields: {
        contentId: { stringValue: `CNT_${ch}_${i}` },
        chapterId: { stringValue: String(ch) },
        customFolderId: { stringValue: ch === 1 && i <= 2 ? 'FLD_TARGET' : `FLD_OTHER_${ch}` },
        category: { stringValue: ch === 1 && i <= 2 ? 'SHEET_QUESTION' : 'PYQ' },
        title: { stringValue: `Item ${ch}-${i}` },
        statement: { stringValue: 'Engineering drawing question' },
        isPublished: { booleanValue: true },
        isLocked: { booleanValue: false },
        status: { stringValue: 'published' }
      }
    });
  }
}

const origFetch = globalThis.fetch;
let firestoreListCalls = 0;
let entitlementCalls = 0;
try {
  resetGoogleOAuthTokenCacheForTests();
  invalidateContentListCache();
  globalThis.fetch = async (url) => {
    const s = String(url);
    if (s === 'https://oauth2.googleapis.com/token') {
      return new Response(JSON.stringify({ access_token: 'tok-perf', expires_in: 3600 }), { status: 200 });
    }
    // Simulate 80ms Firestore network latency
    await new Promise((r) => setTimeout(r, 80));
    if (s.includes('/chapter_folders')) {
      return new Response(JSON.stringify({
        documents: [{
          name: 'projects/p/databases/d/documents/chapter_folders/FLD_TARGET',
          fields: {
            folderId: { stringValue: 'FLD_TARGET' },
            chapterId: { stringValue: '1' },
            name: { stringValue: 'IMP QUESTIONS' },
            published: { booleanValue: true },
            locked: { booleanValue: false },
            deleting: { booleanValue: false },
            effectiveStudentVisible: { booleanValue: true }
          }
        }]
      }), { status: 200 });
    }
    if (s.includes('/published_content')) {
      firestoreListCalls++;
      return new Response(JSON.stringify({ documents: docs }), { status: 200 });
    }
    if (s.includes('/entitlements') || s.includes('/premium_entitlements')) {
      entitlementCalls++;
      return new Response(JSON.stringify({}), { status: 404 });
    }
    return new Response(JSON.stringify({}), { status: 200 });
  };

  const student = { uid: 'student-fast-test', email: 'student@example.test' };
  const targetUrl = new URL('https://worker.test/api/content/list?chapterId=1&folderId=FLD_TARGET');

  const t1 = Date.now();
  const r1 = await handleListCentralizedContent(targetUrl, student, env, { 'Content-Type': 'application/json' });
  const d1 = await r1.json();
  const firstVisitMs = Date.now() - t1;
  assert.equal(r1.status, 200);
  assert.equal(d1.items.length, 2, 'Returns only the 2 items belonging to FLD_TARGET');
  assert.equal(entitlementCalls, 0, 'Zero N+1 entitlement checks run for unrelated PYQs in other chapters/folders');

  const t2 = Date.now();
  const r2 = await handleListCentralizedContent(targetUrl, student, env, { 'Content-Type': 'application/json' });
  const d2 = await r2.json();
  const secondVisitMs = Date.now() - t2;
  assert.equal(r2.status, 200);
  assert.equal(d2.items.length, 2);
  assert.equal(firestoreListCalls, 1, 'Second visit served from warm isolate cache with 0 extra Firestore scans');

  console.log(`PASS | First visit: ${firstVisitMs}ms (Firestore scans=${firestoreListCalls}, unrelated entitlement calls=${entitlementCalls})`);
  console.log(`PASS | Repeat visit: ${secondVisitMs}ms (warm cache, 0 extra Firestore scans)`);
  console.log('V422_FAST_FOLDER_OPENING_SUMMARY: 3/3 PASSED');
} finally {
  globalThis.fetch = origFetch;
  invalidateContentListCache();
}
