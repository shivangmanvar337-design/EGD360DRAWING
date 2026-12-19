import assert from 'node:assert/strict';
import { generateKeyPairSync, webcrypto } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listFolders } from './src/folder-service.js';

if (!globalThis.crypto) globalThis.crypto = webcrypto;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

async function run() {
  const { privateKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' }
  });

  const mockEnv = {
    FIREBASE_PROJECT_ID: 'gen-lang-client-0312185195',
    FIREBASE_CLIENT_EMAIL: 'test-sa@gen-lang-client-0312185195.iam.gserviceaccount.com',
    FIREBASE_PRIVATE_KEY: privateKey
  };

  const mockRtdbFolders = {
    FLD_ROOT_1: { folderId: 'FLD_ROOT_1', name: 'GTU Main Notes', chapterId: 'ALL', parentFolderId: '', published: true, locked: false, updatedAt: '2026-12-19T01:00:00Z' },
    FLD_CH1_1: { folderId: 'FLD_CH1_1', name: 'Scales IMP', chapterId: '1', parentFolderId: '', published: true, locked: false, updatedAt: '2026-12-19T01:01:00Z' },
    FLD_CH2_1: { folderId: 'FLD_CH2_1', name: 'Curves IMP', chapterId: '2', parentFolderId: '', published: true, locked: false, updatedAt: '2026-12-19T01:02:00Z' },
    FLD_CH7_1: { folderId: 'FLD_CH7_1', name: 'AutoCAD Commands', chapterId: '7', parentFolderId: '', published: true, locked: false, updatedAt: '2026-12-19T01:03:00Z' }
  };

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.includes('oauth2.googleapis.com/token')) {
      return new Response(JSON.stringify({ access_token: 'mock_oauth_token', expires_in: 3600 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }
    return origFetch(url, init);
  };

  const mockFetch429 = async (url) => {
    const u = String(url);
    if (u.includes('firestore.googleapis.com')) {
      return new Response(JSON.stringify({ error: { code: 429, message: 'Quota exceeded' } }), { status: 429 });
    }
    if (u.includes('firebaseio.com/chapter_folders.json')) {
      return new Response(JSON.stringify(mockRtdbFolders), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response('{}', { status: 404 });
  };

  try {
    // 1. Verify Firestore HTTP 429 -> RTDB mirror fallback + strict Root('ALL') vs Chapter 1..7 isolation
    const rootFolders = await listFolders(mockEnv, { isDeveloper: true, chapterId: 'ALL' }, mockFetch429);
    assert.equal(rootFolders.length, 1, 'Root (ALL) must return only root folders');
    assert.equal(rootFolders[0].folderId, 'FLD_ROOT_1');
    assert.equal(rootFolders[0].chapterId, 'ALL');

    const ch1Folders = await listFolders(mockEnv, { isDeveloper: true, chapterId: '1' }, mockFetch429);
    assert.equal(ch1Folders.length, 1, 'Chapter 1 must NOT include root or other chapter folders');
    assert.equal(ch1Folders[0].folderId, 'FLD_CH1_1');

    const ch2Folders = await listFolders(mockEnv, { isDeveloper: true, chapterId: '2' }, mockFetch429);
    assert.equal(ch2Folders.length, 1);
    assert.equal(ch2Folders[0].folderId, 'FLD_CH2_1');

    const ch7Folders = await listFolders(mockEnv, { isDeveloper: true, chapterId: '7' }, mockFetch429);
    assert.equal(ch7Folders.length, 1);
    assert.equal(ch7Folders[0].folderId, 'FLD_CH7_1');
    console.log('✅ Test 1: Firestore HTTP 429 -> RTDB mirror fallback & strict Root(ALL) vs Chapter 1..7 isolation PASSED');

    // 2. Verify Developer client code fixes (Root '+' -> 'ALL', Notification deep-link retry/unfiltered lookup, Backoff retry)
    const devHtml = fs.readFileSync(path.join(repoRoot, 'android-developer/app/src/main/assets/index.html'), 'utf8');
    const devPlus = fs.readFileSync(path.join(repoRoot, 'android-developer/app/src/main/assets/egd_plus_folder_controller_v422.js'), 'utf8');
    const devQf = fs.readFileSync(path.join(repoRoot, 'android-developer/app/src/main/assets/egd_android_questions_folder_v422.js'), 'utf8');

    assert.ok(devPlus.includes("window.openEgdV421CreateFolderDialog(current.screen === 'ALL_CHAPTERS' ? 'ALL' : current.chapterId)"), 'Plus controller passes ALL on Chapters screen');
    assert.ok(devHtml.includes('egd_pending_notif_deep_link'), 'Notification deep-link preserves pending destination across login');
    assert.ok(devHtml.includes('__egdLastNotifNav'), 'Notification deep-link prevents duplicate taps');
    assert.ok(!devHtml.includes("new URLSearchParams({ chapterId: ch, category: categoryValue || 'SHEET_QUESTION' })"), 'Removed restrictive SHEET_QUESTION filter from notification content lookup');
    assert.ok(devQf.includes('const maxAttempts = 3;'), 'Questions folder sync implements 3-attempt exponential backoff');
    console.log('✅ Test 2: Developer client folder routing, notification deep-link sync, and backoff retry PASSED');

    // 3. Verify Developer APK config, Version Bump (4.2.6 / 420), Student App preservation (4.2.5 / 419), and Workflow secrets
    const devGradle = fs.readFileSync(path.join(repoRoot, 'android-developer/app/build.gradle'), 'utf8');
    const stuGradle = fs.readFileSync(path.join(repoRoot, 'android/app/build.gradle'), 'utf8');
    const wf = fs.readFileSync(path.join(repoRoot, '.github/workflows/android-developer-build.yml'), 'utf8');

    assert.match(devGradle, /applicationId\s+"com\.egd360\.app"/);
    const vcMatch = devGradle.match(/versionCode\s+(\d+)/);
    assert.ok(vcMatch && Number(vcMatch[1]) >= 420, 'Developer versionCode must be >= 420');
    assert.match(devGradle, /versionName\s+"4\.2\.(?:6|7|8|9|\d{2,})"/);

    assert.match(stuGradle, /applicationId\s+"com\.egd\.app"/);
    assert.match(stuGradle, /versionCode\s+419/);
    assert.match(stuGradle, /versionName\s+"4\.2\.5"/);

    assert.ok(wf.includes('secrets.EGD_KEYSTORE_BASE64'), 'Developer workflow uses persistent EGD_KEYSTORE_BASE64 secret');
    assert.ok(!wf.includes('secrets.ANDROID_KEYSTORE_BASE64'), 'No stale ANDROID_KEYSTORE_BASE64 secret name');
    console.log('✅ Test 3: Developer v4.2.6 (420) config, persistent keystore secret names, and Student App preservation PASSED');

    console.log('\n🎉 ALL DEVELOPER v4.2.6 MASTER TESTS PASSED (3/3 SUITES)!');
  } finally {
    globalThis.fetch = origFetch;
  }
}

run().catch((err) => {
  console.error('❌ Master test failed:', err);
  process.exit(1);
});
