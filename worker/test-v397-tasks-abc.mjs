import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const __TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = process.env.GITHUB_WORKSPACE
  ? path.resolve(process.env.GITHUB_WORKSPACE)
  : path.resolve(__TEST_DIR, '..');
import { execFileSync } from 'node:child_process';
import { isAuthorizedAdmin, PRIMARY_DEVELOPER_UID } from './src/admin-service.js';
import { resolveCorsHeaders } from './src/index.js';
import { verifyFirebasePassword, classifyFirebasePasswordError } from './src/secure-auth.js';

let passed = 0;
let failed = 0;
async function runTest(name, fn) {
  try {
    await fn();
    console.log(`PASS | ${name}`);
    passed++;
  } catch (e) {
    console.error(`FAIL | ${name} -> ${e.message}`);
    failed++;
  }
}

// === TASK A: Developer UID / Dashboard + Android WebView Origin: null ===
await runTest('A1: Android file:// WebView Origin: null allowed WITHOUT Access-Control-Allow-Credentials', () => {
  const req = new Request('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/auth/verify-role', {
    headers: { Origin: 'null', Authorization: 'Bearer fake_tok' }
  });
  const cors = resolveCorsHeaders(req, {});
  assert.equal(cors.allowed, true);
  assert.equal(cors.headers['Access-Control-Allow-Origin'], 'null');
  assert.equal(cors.headers['Access-Control-Allow-Credentials'], undefined);
});

await runTest('A2: Unknown web origin still denied (CORS 403)', () => {
  const req = new Request('https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/auth/verify-role', {
    headers: { Origin: 'https://attacker.example' }
  });
  const cors = resolveCorsHeaders(req, {});
  assert.equal(cors.allowed, false);
});

await runTest('A3: Intended Developer UID with null/empty photoURL & displayName authorized', () => {
  assert.equal(isAuthorizedAdmin({ uid: PRIMARY_DEVELOPER_UID, email: 'shivangmanvar2009@gmail.com', photoURL: null, displayName: '' }), true);
});

await runTest('A4: Intended email with wrong UID, old 337 UID, and normal Student all rejected', () => {
  assert.equal(isAuthorizedAdmin({ uid: 'wrong_uid', email: 'shivangmanvar2009@gmail.com', admin: true }), false);
  assert.equal(isAuthorizedAdmin({ uid: '0EoG5jitg4RF0kv0uPlYU0yFCCl1', email: 'shivangmanvar337@gmail.com' }), false);
  assert.equal(isAuthorizedAdmin({ uid: 'student_96', email: 'Shivangmanvar96@gmail.com' }), false);
});

// === TASK B: Website Email/Password Error Classification & Exact Password Preservation ===
await runTest('B1: Genuine INVALID_LOGIN_CREDENTIALS / EMAIL_NOT_FOUND -> 401 generic Invalid email or password.', async () => {
  for (const msg of ['INVALID_LOGIN_CREDENTIALS', 'EMAIL_NOT_FOUND']) {
    const res = await verifyFirebasePassword(
      { FIREBASE_WEB_API_KEY: 'AIzaTestKey123456' },
      'shivangmanvar96@gmail.com',
      'WrongPass',
      async () => new Response(JSON.stringify({ error: { message: msg } }), { status: 400 })
    );
    assert.equal(res.valid, false);
    assert.equal(res.category, 'INVALID_CREDENTIALS');
    assert.equal(res.status, 401);
    assert.equal(res.userMessage, 'Invalid email or password.');
  }
});

await runTest('B2: API_KEY_INVALID / API_KEY_HTTP_REFERRER_BLOCKED / OPERATION_NOT_ALLOWED -> 503 BACKEND_CONFIG_ERROR (NOT wrong password)', async () => {
  for (const msg of ['API_KEY_INVALID', 'API_KEY_HTTP_REFERRER_BLOCKED', 'OPERATION_NOT_ALLOWED']) {
    const res = await verifyFirebasePassword(
      { FIREBASE_WEB_API_KEY: 'AIzaTestKey123456' },
      'shivangmanvar96@gmail.com',
      'ValidPass',
      async () => new Response(JSON.stringify({ error: { message: msg } }), { status: 400 })
    );
    assert.equal(res.valid, false);
    assert.equal(res.category, 'BACKEND_CONFIG_ERROR');
    assert.equal(res.status, 503);
    assert.notEqual(res.userMessage, 'Invalid email or password.');
  }
});

await runTest('B3: USER_DISABLED -> 403 ACCOUNT_DISABLED', () => {
  const c = classifyFirebasePasswordError(400, 'USER_DISABLED');
  assert.equal(c.category, 'ACCOUNT_DISABLED');
  assert.equal(c.status, 403);
});

await runTest('B4: Missing FIREBASE_WEB_API_KEY -> 503 BACKEND_CONFIG_ERROR', async () => {
  const res = await verifyFirebasePassword({}, 'shivangmanvar96@gmail.com', 'ValidPass');
  assert.equal(res.valid, false);
  assert.equal(res.category, 'BACKEND_CONFIG_ERROR');
  assert.equal(res.status, 503);
});

await runTest('B5: Valid credentials preserve exact password bytes and return exact Firebase UID', async () => {
  let sentBody = null;
  const res = await verifyFirebasePassword(
    { FIREBASE_WEB_API_KEY: 'AIzaTestKey123456' },
    'shivangmanvar96@gmail.com',
    '  KeepSpaces#96  ',
    async (_url, init) => {
      sentBody = JSON.parse(init.body);
      return new Response(JSON.stringify({ localId: 'uid_96_real', email: 'shivangmanvar96@gmail.com' }), { status: 200 });
    }
  );
  assert.equal(sentBody.password, '  KeepSpaces#96  ');
  assert.equal(res.valid, true);
  assert.equal(res.uid, 'uid_96_real');
});

// === TASK C: Legacy Cleanup & HTML Syntax Integrity ===
await runTest('C1: website/backend/register-and-authorize-developer.js is strictly read-only with zero hardcoded passwords', () => {
  const txt = fs.readFileSync(path.join(REPO_ROOT, 'website', 'backend', 'register-and-authorize-developer.js'), 'utf8');
  assert.equal(txt.includes('EgdStudio#2026'), false);
  assert.equal(txt.includes('createUser'), false);
  assert.equal(txt.includes('setCustomUserClaims'), false);
  assert.equal(txt.includes('wndMxxj8LmOGBYkJX7gklU9J9ty1'), true);
});

await runTest('C2: Android & Website index.html contain canonical role verification & pass node --check', () => {
  for (const p of [path.join(REPO_ROOT, 'android', 'app', 'src', 'main', 'assets', 'index.html'), path.join(REPO_ROOT, 'website', 'index.html')]) {
    const html = fs.readFileSync(p, 'utf8');
    assert.equal(html.includes('id="egdCanonicalRoleVerificationV397"'), true);
    const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
    let idx = 0;
    for (const s of scripts) {
      if (!s.trim()) continue;
      const tmp = `/tmp/abc_chk_${idx++}.js`;
      fs.writeFileSync(tmp, s, 'utf8');
      execFileSync('node', ['--check', tmp]);
    }
  }
});

console.log(`\nTASKS_ABC_SUMMARY: ${passed}/${passed + failed} PASSED, ${failed} FAILED`);
if (failed > 0) process.exit(1);
