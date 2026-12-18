import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { getGoogleOAuthToken, resetGoogleOAuthTokenCacheForTests } from './src/firebase-token.js';
import { handleAdminListAllAuthUsers } from './src/production-v417.js';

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
const devUser = { uid: 'wndMxxj8LmOGBYkJX7gklU9J9ty1', email: 'shivangmanvar2009@gmail.com' };
const hdrs = { 'Content-Type': 'application/json' };

function decodeJwtPayload(jwt) {
  const segment = jwt.split('.')[1];
  return JSON.parse(Buffer.from(segment, 'base64url').toString('utf8'));
}

try {
  // Test A: generated service-account assertion carries Identity Toolkit and
  // Cloud Platform scopes required for Firebase Auth listUsers.
  resetGoogleOAuthTokenCacheForTests();
  let tokenAssertion = '';
  globalThis.fetch = async (url, options = {}) => {
    assert.equal(String(url), 'https://oauth2.googleapis.com/token');
    const params = new URLSearchParams(options.body);
    tokenAssertion = params.get('assertion') || '';
    return new Response(JSON.stringify({ access_token: 'test-access-token', expires_in: 3600 }), { status: 200 });
  };
  const token = await getGoogleOAuthToken(env);
  assert.equal(token, 'test-access-token');
  const claims = decodeJwtPayload(tokenAssertion);
  const scopes = String(claims.scope || '').split(/\s+/);
  assert.ok(scopes.includes('https://www.googleapis.com/auth/cloud-platform'));
  assert.ok(scopes.includes('https://www.googleapis.com/auth/identitytoolkit'));
  assert.ok(scopes.includes('https://www.googleapis.com/auth/firebase'));
  console.log('PASS A — OAuth assertion includes Cloud Platform, Identity Toolkit and Firebase scopes.');

  // Test B: surface a specific, actionable error for the exact screenshot failure.
  resetGoogleOAuthTokenCacheForTests();
  let callNo = 0;
  globalThis.fetch = async (url) => {
    callNo++;
    if (String(url) === 'https://oauth2.googleapis.com/token') {
      return new Response(JSON.stringify({ access_token: 'test-access-token', expires_in: 3600 }), { status: 200 });
    }
    return new Response(JSON.stringify({
      error: { code: 403, message: 'Request had insufficient authentication scopes.' }
    }), { status: 403 });
  };
  const failedResponse = await handleAdminListAllAuthUsers(
    new URL('https://worker.test/api/admin/auth-users'), devUser, env, hdrs
  );
  const failedData = await failedResponse.json();
  assert.equal(failedResponse.status, 502);
  assert.equal(failedData.code, 'FIREBASE_AUTH_OAUTH_SCOPE_INSUFFICIENT');
  assert.equal(failedData.upstreamStatus, 403);
  console.log('PASS B — HTTP 403 insufficient-scope response returns actionable diagnostic.');

  // Test C: fetch all Identity Toolkit pages, including accounts after user 1,000.
  resetGoogleOAuthTokenCacheForTests();
  callNo = 0;
  const pageOneUsers = Array.from({ length: 1000 }, (_, i) => ({
    localId: `student-${String(i + 1).padStart(4, '0')}`,
    email: `student${i + 1}@example.test`,
    emailVerified: i % 2 === 0,
    createdAt: String(1_700_000_000_000 + i),
    lastLoginAt: String(1_710_000_000_000 + i),
    providerUserInfo: [{ providerId: 'password' }]
  }));
  globalThis.fetch = async (url) => {
    const urlText = String(url);
    if (urlText === 'https://oauth2.googleapis.com/token') {
      return new Response(JSON.stringify({ access_token: 'test-access-token', expires_in: 3600 }), { status: 200 });
    }
    const parsed = new URL(urlText);
    assert.equal(parsed.pathname, '/v1/projects/gen-lang-client-0312185195/accounts:batchGet');
    const pageToken = parsed.searchParams.get('nextPageToken');
    if (!pageToken) {
      return new Response(JSON.stringify({ users: pageOneUsers, nextPageToken: 'page-2-token' }), { status: 200 });
    }
    return new Response(JSON.stringify({ users: [{
      localId: 'last-user-after-1000',
      displayName: 'Google Student',
      email: 'google@example.test',
      emailVerified: true,
      providerUserInfo: [{ providerId: 'google.com' }]
    }] }), { status: 200 });
  };
  const successResponse = await handleAdminListAllAuthUsers(
    new URL('https://worker.test/api/admin/auth-users?page=1&pageSize=100'), devUser, env, hdrs
  );
  const successData = await successResponse.json();
  assert.equal(successResponse.status, 200);
  assert.equal(successData.stats.totalUsers, 1001);
  assert.equal(successData.authPagesFetched, 2);
  assert.equal(successData.totalPages, 11);
  assert.equal(successData.complete, true);
  assert.equal(successData.users.length, 100);
  console.log('PASS C — User listing follows page tokens beyond the first 1,000 accounts and returns server pagination.');

  console.log('\nAll v4.2.0 Auth-user fix tests passed.');
} finally {
  globalThis.fetch = originalFetch;
  resetGoogleOAuthTokenCacheForTests();
}
