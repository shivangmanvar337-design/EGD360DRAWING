import assert from 'node:assert/strict';
import worker from './src/index.js';
const request = () => new Request('https://worker.example/health', { method: 'GET' });
let env = { ALLOWED_ORIGINS: 'https://egd360drawing.web.app' };
let response = await worker.fetch(request(), env);
let body = await response.json();
assert.equal(response.status, 503);
assert.equal(body.status, 'degraded');
assert.equal(body.secureAuthEnabled, false);
assert.equal(body.folderManagementEnabled, false);
assert.equal(body.aiConfigured, false);
assert.equal(body.aiAssistantEnabled, false);
assert.equal(body.authChecks.firebaseWebApiKey, false);

env = {
  ...env,
  FIREBASE_PROJECT_ID: 'project', FIREBASE_WEB_API_KEY: 'public-web-key',
  FIREBASE_CLIENT_EMAIL: 'service@example.iam.gserviceaccount.com', FIREBASE_PRIVATE_KEY: 'test-private-key',
  FIREBASE_RTDB_URL: 'https://project-default-rtdb.firebaseio.com',
  FIREBASE_STORAGE_BUCKET: 'project.firebasestorage.app', FIRESTORE_DATABASE_ID: 'named-db',
  RECAPTCHA_SECRET_KEY: 'test-captcha-secret', OTP_HMAC_SECRET: 'x'.repeat(48), RESEND_API_KEY: 'test-email-key',
  GEMINI_API_KEY: 'test-gemini-key', ADMIN_UID_ALLOWLIST: 'test-uid'
};
response = await worker.fetch(request(), env);
body = await response.json();
assert.equal(response.status, 503);
assert.equal(body.secureAuthEnabled, false);
assert.equal(body.authPersistenceConfigured, false);

// Auth is not marked healthy until durable verification/replay storage is configured.
env.AUTH_KV = { get: async () => null, put: async () => {}, delete: async () => {} };
// Even with Auth + folder backend ready, whole-project health stays degraded if AI is missing.
delete env.GEMINI_API_KEY;
response = await worker.fetch(request(), env);
body = await response.json();
assert.equal(response.status, 503);
assert.equal(body.secureAuthEnabled, true);
assert.equal(body.folderManagementEnabled, true);
assert.equal(body.aiConfigured, false);
assert.equal(body.status, 'degraded');
env.GEMINI_API_KEY = 'test-gemini-key';
response = await worker.fetch(request(), env);
body = await response.json();
assert.equal(response.status, 200);
assert.equal(body.status, 'ok');
assert.equal(body.secureAuthEnabled, true);
assert.equal(body.folderManagementEnabled, true);
assert.equal(body.aiConfigured, true);
assert.equal(body.firebaseServiceAccountConfigured, true);
assert.equal(body.authPersistenceConfigured, true);
console.log('ALL HEALTH CONFIGURATION ASSERTIONS PASSED');
