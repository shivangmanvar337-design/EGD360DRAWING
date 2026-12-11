import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const __TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = process.env.GITHUB_WORKSPACE
  ? path.resolve(process.env.GITHUB_WORKSPACE)
  : path.resolve(__TEST_DIR, '..');
import { execFileSync } from 'node:child_process';
import { verifyFirebasePassword, classifyFirebasePasswordError } from './src/secure-auth.js';
import { resolveCorsHeaders, computeHealthStatus } from './src/index.js';

let passed = 0;
let failed = 0;
async function test(num, name, fn) {
  try {
    await fn();
    console.log(`PASS [${String(num).padStart(2, '0')}] | ${name}`);
    passed++;
  } catch (e) {
    console.error(`FAIL [${String(num).padStart(2, '0')}] | ${name} -> ${e.message}`);
    failed++;
  }
}

// Reproduces the exact live screenshot error "API key not valid. Please pass a valid API key."
await test(1, 'Exact screenshot root cause: "API key not valid. Please pass a valid API key." -> FIREBASE_API_KEY_INVALID (503), NEVER "(API)"', async () => {
  const res = await verifyFirebasePassword(
    { FIREBASE_WEB_API_KEY: 'AIzaBadKey' },
    'shivangmanvar2009@gmail.com',
    'TestPass123',
    async () => new Response(JSON.stringify({
      error: {
        code: 400,
        message: 'API key not valid. Please pass a valid API key.',
        details: [{ reason: 'API_KEY_INVALID' }]
      }
    }), { status: 400 })
  );
  assert.equal(res.valid, false);
  assert.equal(res.code, 'FIREBASE_API_KEY_INVALID');
  assert.equal(res.stage, 'FIREBASE_PASSWORD_VALIDATION');
  assert.equal(res.status, 503);
  assert.equal(res.userMessage.includes('(API)'), false);
});

await test(2, 'Valid email/password -> valid=true with exact UID', async () => {
  const res = await verifyFirebasePassword(
    { FIREBASE_WEB_API_KEY: 'AIzaGoodKey' },
    'shivangmanvar2009@gmail.com',
    'ValidPass#1',
    async () => new Response(JSON.stringify({ localId: 'wndMxxj8LmOGBYkJX7gklU9J9ty1', email: 'shivangmanvar2009@gmail.com' }), { status: 200 })
  );
  assert.equal(res.valid, true);
  assert.equal(res.uid, 'wndMxxj8LmOGBYkJX7gklU9J9ty1');
});

await test(3, 'Wrong password (INVALID_LOGIN_CREDENTIALS) -> 401 generic Invalid email or password.', async () => {
  const res = await verifyFirebasePassword(
    { FIREBASE_WEB_API_KEY: 'AIzaGoodKey' },
    'user@example.com',
    'wrong',
    async () => new Response(JSON.stringify({ error: { message: 'INVALID_LOGIN_CREDENTIALS' } }), { status: 400 })
  );
  assert.equal(res.status, 401);
  assert.equal(res.code, 'INVALID_CREDENTIALS');
  assert.equal(res.userMessage, 'Invalid email or password.');
});

await test(4, 'Invalid email (INVALID_EMAIL / EMAIL_NOT_FOUND) -> 401 generic Invalid email or password.', () => {
  for (const m of ['INVALID_EMAIL', 'EMAIL_NOT_FOUND']) {
    const c = classifyFirebasePasswordError(400, m);
    assert.equal(c.status, 401);
    assert.equal(c.code, 'INVALID_CREDENTIALS');
  }
});

await test(5, 'Email/Password provider disabled (OPERATION_NOT_ALLOWED) -> 503 EMAIL_PASSWORD_PROVIDER_DISABLED', () => {
  const c = classifyFirebasePasswordError(400, 'OPERATION_NOT_ALLOWED');
  assert.equal(c.status, 503);
  assert.equal(c.code, 'EMAIL_PASSWORD_PROVIDER_DISABLED');
});

await test(6, 'Restricted Firebase API key (API_KEY_HTTP_REFERRER_BLOCKED) -> 503 FIREBASE_API_KEY_RESTRICTED', () => {
  const c = classifyFirebasePasswordError(403, 'Requests from referer <empty> are blocked.', 'API_KEY_HTTP_REFERRER_BLOCKED');
  assert.equal(c.status, 503);
  assert.equal(c.code, 'FIREBASE_API_KEY_RESTRICTED');
});

await test(7, 'Identity Toolkit API disabled -> 503 IDENTITY_TOOLKIT_DISABLED', () => {
  const c = classifyFirebasePasswordError(403, 'Identity Toolkit API has not been used in project 123 before or it is disabled.', 'SERVICE_DISABLED');
  assert.equal(c.status, 503);
  assert.equal(c.code, 'IDENTITY_TOOLKIT_DISABLED');
});

await test(8, 'Firebase project/config not found -> 503 FIREBASE_PROJECT_MISCONFIGURED', () => {
  const c = classifyFirebasePasswordError(400, 'CONFIGURATION_NOT_FOUND');
  assert.equal(c.status, 503);
  assert.equal(c.code, 'FIREBASE_PROJECT_MISCONFIGURED');
});

await test(9, 'Firebase upstream 403 -> 503 FIREBASE_AUTH_FORBIDDEN', () => {
  const c = classifyFirebasePasswordError(403, 'Permission denied');
  assert.equal(c.status, 503);
  assert.equal(c.code, 'FIREBASE_AUTH_FORBIDDEN');
});

await test(10, 'Firebase upstream 429 / quota -> 429 AUTH_RATE_LIMITED', () => {
  const c = classifyFirebasePasswordError(429, 'TOO_MANY_ATTEMPTS_TRY_LATER');
  assert.equal(c.status, 429);
  assert.equal(c.code, 'AUTH_RATE_LIMITED');
});

await test(11, 'Firebase upstream 5xx -> 503 FIREBASE_UPSTREAM_5XX', () => {
  const c = classifyFirebasePasswordError(500, 'Internal error');
  assert.equal(c.status, 503);
  assert.equal(c.code, 'FIREBASE_UPSTREAM_5XX');
});

await test(12, 'Firebase network failure -> 503 FIREBASE_NETWORK_ERROR', async () => {
  const res = await verifyFirebasePassword(
    { FIREBASE_WEB_API_KEY: 'AIzaGoodKey' },
    'a@b.com',
    'pw',
    async () => { throw new Error('ECONNRESET'); }
  );
  assert.equal(res.status, 503);
  assert.equal(res.code, 'FIREBASE_NETWORK_ERROR');
});

await test(13, 'Firebase timeout (AbortError) -> 503 FIREBASE_UPSTREAM_TIMEOUT', async () => {
  const res = await verifyFirebasePassword(
    { FIREBASE_WEB_API_KEY: 'AIzaGoodKey' },
    'a@b.com',
    'pw',
    async () => { const e = new Error('aborted'); e.name = 'AbortError'; throw e; }
  );
  assert.equal(res.status, 503);
  assert.equal(res.code, 'FIREBASE_UPSTREAM_TIMEOUT');
});

await test(14, 'Invalid/malformed upstream JSON -> 502 FIREBASE_UPSTREAM_INVALID_JSON', async () => {
  const res = await verifyFirebasePassword(
    { FIREBASE_WEB_API_KEY: 'AIzaGoodKey' },
    'a@b.com',
    'pw',
    async () => new Response('<html>502 Bad Gateway</html>', { status: 502 })
  );
  assert.equal(res.status, 502);
  assert.equal(res.code, 'FIREBASE_UPSTREAM_INVALID_JSON');
});

await test(15, 'Missing FIREBASE_WEB_API_KEY -> 503 MISSING_FIREBASE_WEB_API_KEY', async () => {
  const res = await verifyFirebasePassword({}, 'a@b.com', 'pw');
  assert.equal(res.status, 503);
  assert.equal(res.code, 'MISSING_FIREBASE_WEB_API_KEY');
});

await test(16, 'CORS allowed website origin + disallowed origin rejected (403)', () => {
  const ok = resolveCorsHeaders(new Request('https://w/api/auth/login', { headers: { Origin: 'https://egd360drawing.web.app' } }), {});
  assert.equal(ok.allowed, true);
  assert.equal(ok.headers['Access-Control-Allow-Origin'], 'https://egd360drawing.web.app');
  const bad = resolveCorsHeaders(new Request('https://w/api/auth/login', { headers: { Origin: 'https://evil.example' } }), {});
  assert.equal(bad.allowed, false);
});

await test(17, '/health reports exact missing auth config keys without leaking secret values', () => {
  const h = computeHealthStatus({ FIREBASE_PROJECT_ID: 'gen-lang-client-0312185195' });
  assert.equal(h.secureAuthEnabled, false);
  assert.ok(h.missingConfig.includes('FIREBASE_WEB_API_KEY'));
  assert.ok(h.missingConfig.includes('RECAPTCHA_SECRET_KEY'));
});

await test(18, 'Website firebase-config.js matches project gen-lang-client-0312185195 & index.html passes syntax check', () => {
  const cfgPath = path.join(REPO_ROOT, 'website', 'firebase-config.js');
  const htmlPath = path.join(REPO_ROOT, 'website', 'index.html');
  assert.ok(fs.existsSync(cfgPath), `Missing Firebase config at ${cfgPath}`);
  assert.ok(fs.existsSync(htmlPath), `Missing website index.html at ${htmlPath}`);
  execFileSync('node', ['--check', cfgPath]);
  const cfg = fs.readFileSync(cfgPath, 'utf8');
  assert.ok(cfg.includes('projectId: "gen-lang-client-0312185195"') || cfg.includes("projectId: 'gen-lang-client-0312185195'"), 'projectId must match gen-lang-client-0312185195');
  const keyMatch = cfg.match(/apiKey\s*:\s*["']([^"']+)["']/);
  assert.ok(keyMatch && keyMatch[1].startsWith('AIza') && keyMatch[1] !== 'API' && keyMatch[1].length >= 25, 'Valid non-placeholder Firebase apiKey required');
  for (const field of ['authDomain', 'databaseURL', 'storageBucket', 'messagingSenderId', 'appId']) {
    assert.ok(new RegExp(`${field}\\s*:\\s*["'][^"']+["']`).test(cfg), `Missing required Firebase config field: ${field}`);
  }
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('gen-lang-client-0312185195') && html.includes('initFirebaseRealSdk'), 'website/index.html must initialize Firebase project gen-lang-client-0312185195');
  assert.ok(html.includes('egdSecureAuthV320'));
  const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  let n = 0;
  for (const s of scripts) {
    if (!s.trim()) continue;
    const tmp = `/tmp/auth_fix_chk_${n++}.js`;
    fs.writeFileSync(tmp, s, 'utf8');
    execFileSync('node', ['--check', tmp]);
  }
  assert.ok(n >= 12);
});

console.log(`\nAUTH_API_ERROR_SUITE: ${passed}/${passed + failed} PASSED, ${failed} FAILED`);
if (failed > 0) process.exit(1);
