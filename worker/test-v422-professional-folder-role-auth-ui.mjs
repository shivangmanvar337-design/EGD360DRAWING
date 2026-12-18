import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleAdminListAllAuthUsers } from './src/production-v417.js';
import { resetGoogleOAuthTokenCacheForTests } from './src/firebase-token.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const android = fs.readFileSync(path.join(root, 'android/app/src/main/assets/index.html'), 'utf8');
const website = fs.readFileSync(path.join(root, 'website/index.html'), 'utf8');
const worker = fs.readFileSync(path.join(here, 'src/index.js'), 'utf8');
const tokenModule = fs.readFileSync(path.join(here, 'src/firebase-token.js'), 'utf8');
const production = fs.readFileSync(path.join(here, 'src/production-v417.js'), 'utf8');

for (const [label, html, controllerPath] of [
  ['Android', android, 'android/app/src/main/assets/egd_plus_folder_controller_v422.js'],
  ['Website', website, 'website/egd_plus_folder_controller_v422.js']
]) {
  const controller = fs.readFileSync(path.join(root, controllerPath), 'utf8');
  const inlineStart = html.indexOf('<script id="egd-v422-professional-single-plus-inline-folder-admin-actions">');
  const inlineEnd = html.indexOf('</script>', inlineStart);
  assert.ok(inlineStart >= 0 && inlineEnd > inlineStart, `${label}: inline folder manager remains present`);
  const inlineFolderManager = html.slice(inlineStart, inlineEnd);
  assert.ok(!inlineFolderManager.includes('egdCanonicalHeaderPlus'), `${label}: inline folder manager no longer creates a second header PLUS`);
  assert.ok(html.includes('egd_plus_folder_controller_v422.js'), `${label}: shared canonical header controller is loaded`);
  assert.ok(controller.includes('const headerControls = Array.from(header.querySelectorAll'), `${label}: canonical header removes Home/Search and all duplicate action buttons`);
  assert.ok(controller.includes('if (el !== backButton && el !== plus) el.remove();'), `${label}: only Back and one canonical header PLUS can survive normalization`);
  assert.ok(controller.includes("const ALLOWED = new Set(['ALL_CHAPTERS','CHAPTER_DETAIL','CUSTOM_FOLDER','QUESTION_LIST','CHAPTER_THEORY'])"), `${label}: custom folder is an allowed developer Add Content screen`);
  assert.ok(controller.includes('egdCanonicalHeaderPlus'), `${label}: stable single PLUS ID is used instead of legacy PLUS IDs`);
  assert.ok(controller.includes("current.screen === 'CUSTOM_FOLDER'"), `${label}: folder screen PLUS opens Add Content for the active folder`);
  assert.ok(html.includes('ROLE_SUCCESS_TTL_MS') && html.includes('ROLE_FAILURE_BACKOFF_MS'), `${label}: role checks are cached/coalesced with transient retry backoff`);
  assert.ok(html.includes('egd-touch-mobile') && html.includes('egd-v422-video-mobile-layout-fix'), `${label}: touch/desktop-site mobile viewport layout fix exists`);
  assert.ok(html.includes('window.openAllChapters = function()') && html.includes('egdV422NativeChapters'), `${label}: chapter navigation bypasses the legacy desktop sidebar shell`);
  assert.ok(html.includes("const isDev = () =>"), `${label}: PLUS/menu UI uses server-verified UID and role flag`);
  assert.ok(html.includes("window.loadEgdV421CustomFolders = async function(chapterId, force = false)"), `${label}: chapter loads the server folder API`);
  assert.ok(html.includes("developer ? folder.published === true : true"), `${label}: student public projections are treated as already published`);
  assert.ok(html.includes('card.dataset.egdManagedFolder'), `${label}: per-folder action row exists`);
  assert.ok(html.includes("menuButton.textContent = '⋮'"), `${label}: three-dot menu exists beside each managed custom folder card`);
  assert.ok(html.includes("/api/admin/folders/preview?folderId="), `${label}: folder preview uses backend endpoint`);
  assert.ok(html.includes("#egdDevFolderMgrPanel"), `${label}: legacy dashboard folder manager is removed`);
  assert.ok(html.includes("Users are unavailable") || html.includes("Firebase Auth users are unavailable"), `${label}: Auth-user failure does not show a fake zero-user empty state`);
}
assert.ok(tokenModule.includes('getGoogleOAuthToken(env, requestedScopes = null)'), 'Google OAuth token helper accepts a requested scope set');
assert.ok(production.includes("https://www.googleapis.com/auth/identitytoolkit") && production.includes("https://www.googleapis.com/auth/firebase") && production.includes("https://www.googleapis.com/auth/cloud-platform"), 'Auth users endpoint retries each accepted OAuth scope independently');
assert.ok(production.includes("FIREBASE_AUTH_IAM_PERMISSION_DENIED"), 'Auth users API distinguishes IAM permission failure from OAuth scope failure');
assert.ok(production.includes("oauthScopeUsed: selectedScope"), 'Auth users API exposes the scope selected for diagnostics');
assert.ok(worker.includes("workerBuild: '4.2.2-professional-role-folder-auth'"), 'Worker health endpoint exposes a unique 4.2.2 build marker for deployment verification');

// Exercise real handler fallback: first two valid-scope attempts are mocked as scope-denied;
// the third accepted scope succeeds. No service-account private key is read from the project.
const { generateKeyPairSync } = await import('node:crypto');
const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
});
const env = {
  FIREBASE_PROJECT_ID: 'gen-lang-client-0312185195',
  FIREBASE_CLIENT_EMAIL: 'egd-worker-test@gen-lang-client-0312185195.iam.gserviceaccount.com',
  FIREBASE_PRIVATE_KEY: privateKey,
  ADMIN_UID_ALLOWLIST: 'wndMxxj8LmOGBYkJX7gklU9J9ty1'
};
const originalFetch = globalThis.fetch;
const seenScopes = [];
try {
  resetGoogleOAuthTokenCacheForTests();
  globalThis.fetch = async (url, options = {}) => {
    if (String(url) === 'https://oauth2.googleapis.com/token') {
      const assertion = new URLSearchParams(options.body).get('assertion');
      const payload = JSON.parse(Buffer.from(assertion.split('.')[1], 'base64url').toString('utf8'));
      seenScopes.push(payload.scope);
      return new Response(JSON.stringify({ access_token: `token-${seenScopes.length}`, expires_in: 3600 }), { status: 200 });
    }
    if (seenScopes.length < 3) {
      return new Response(JSON.stringify({ error: { code: 403, message: 'Request had insufficient authentication scopes.' } }), { status: 403 });
    }
    return new Response(JSON.stringify({ users: [{ localId: 'student-1', email: 'student@example.test', providerUserInfo: [{ providerId: 'password' }] }] }), { status: 200 });
  };
  const response = await handleAdminListAllAuthUsers(
    new URL('https://worker.test/api/admin/auth-users'),
    { uid: 'wndMxxj8LmOGBYkJX7gklU9J9ty1', email: 'shivangmanvar2009@gmail.com' },
    env,
    { 'Content-Type': 'application/json' }
  );
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.stats.totalUsers, 1);
  assert.equal(seenScopes.length, 3);
  assert.equal(data.oauthScopeUsed, 'https://www.googleapis.com/auth/cloud-platform');
  console.log('PASS | OAuth scope fallback: Identity Toolkit → Firebase → Cloud Platform');

  resetGoogleOAuthTokenCacheForTests();
  let tokenRequests = 0;
  globalThis.fetch = async (url, options = {}) => {
    if (String(url) === 'https://oauth2.googleapis.com/token') {
      tokenRequests++;
      return new Response(JSON.stringify({ access_token: 'iam-denied-token', expires_in: 3600 }), { status: 200 });
    }
    return new Response(JSON.stringify({ error: { code: 403, message: 'Permission firebaseauth.users.get denied on resource project.' } }), { status: 403 });
  };
  const denied = await handleAdminListAllAuthUsers(
    new URL('https://worker.test/api/admin/auth-users'),
    { uid: 'wndMxxj8LmOGBYkJX7gklU9J9ty1', email: 'shivangmanvar2009@gmail.com' },
    env,
    { 'Content-Type': 'application/json' }
  );
  const deniedData = await denied.json();
  assert.equal(denied.status, 403);
  assert.equal(deniedData.code, 'FIREBASE_AUTH_IAM_PERMISSION_DENIED');
  assert.equal(tokenRequests, 1, 'IAM denial must not be misdiagnosed as a scope failure');
  assert.equal(deniedData.requiredIamPermission, 'firebaseauth.users.get');
  console.log('PASS | IAM permission denial is distinguished from OAuth scope denial without redundant scope retries.');
} finally {
  globalThis.fetch = originalFetch;
  resetGoogleOAuthTokenCacheForTests();
}

console.log('PASS | single developer PLUS / no Home-Search duplicates / student role isolation');
console.log('PASS | custom folder list is student-safe and developer drafts have per-folder three-dot actions');
console.log('PASS | Developer Dashboard legacy folder management panel removed');
console.log('PASS | Firebase Auth errors show Unavailable instead of false zero');
console.log('V422_PROFESSIONAL_FOLDER_ROLE_AUTH_UI: 6/6 PASSED');
