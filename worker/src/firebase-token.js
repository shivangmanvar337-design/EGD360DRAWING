/**
 * Google OAuth token for Firebase Admin REST operations.
 *
 * `accounts:batchGet` (Firebase Authentication user listing) accepts the
 * Identity Toolkit, Firebase, or Cloud Platform OAuth scopes. Include the
 * Cloud Platform scope explicitly because it is also used by Identity
 * Platform's Admin REST API and avoids the insufficient-authentication-scope
 * failure seen on the Developer Dashboard's Users screen.
 *
 * The service account must ALSO have IAM permission `firebaseauth.users.get`
 * on the target project (for example, the Identity Platform Admin role).
 */
const tokenCache = new Map();
const GOOGLE_OAUTH_SCOPES = [
  'https://www.googleapis.com/auth/cloud-platform',
  'https://www.googleapis.com/auth/identitytoolkit',
  'https://www.googleapis.com/auth/firebase',
  'https://www.googleapis.com/auth/firebase.messaging',
  'https://www.googleapis.com/auth/datastore',
  'https://www.googleapis.com/auth/firebase.database',
  'https://www.googleapis.com/auth/userinfo.email'
].join(' ');

function b64u(value) {
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : new Uint8Array(value);
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function pemBuf(pem) {
  const clean = String(pem || '')
    .replace(/\\n/g, '\n')
    .replace(/-----[^-]+-----/g, '')
    .replace(/\s+/g, '');
  if (!clean) throw new Error('FIREBASE_PRIVATE_KEY is not configured.');
  try {
    return Uint8Array.from(atob(clean), (c) => c.charCodeAt(0)).buffer;
  } catch (_) {
    throw new Error('FIREBASE_PRIVATE_KEY is not a valid PEM private key.');
  }
}

export function resetGoogleOAuthTokenCacheForTests() {
  tokenCache.clear();
}

export async function getGoogleOAuthToken(env, requestedScopes = null) {
  const clientEmail = String(env?.FIREBASE_CLIENT_EMAIL || '').trim();
  const projectId = String(env?.FIREBASE_PROJECT_ID || 'gen-lang-client-0312185195').trim();
  if (!clientEmail) throw new Error('FIREBASE_CLIENT_EMAIL is not configured.');
  if (!env?.FIREBASE_PRIVATE_KEY) throw new Error('FIREBASE_PRIVATE_KEY is not configured.');

  const scopeString = (Array.isArray(requestedScopes) ? requestedScopes.join(' ') : (typeof requestedScopes === 'string' ? requestedScopes : GOOGLE_OAUTH_SCOPES))
    .trim().split(/\s+/).filter(Boolean).sort().join(' ');
  if (!scopeString) throw new Error('At least one Google OAuth scope is required.');
  const cacheKey = `${projectId}|${clientEmail}|${scopeString}`;
  const cached = tokenCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt - 60_000) return cached.accessToken;

  const now = Math.floor(Date.now() / 1000);
  const header = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64u(JSON.stringify({
    iss: clientEmail,
    scope: scopeString,
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600
  }));
  const unsignedJwt = `${header}.${claims}`;
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemBuf(env.FIREBASE_PRIVATE_KEY),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(unsignedJwt)
  );

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsignedJwt}.${b64u(signature)}`
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) {
    const message = String(data.error_description || data.error || 'Unknown OAuth token error').slice(0, 240);
    throw new Error(`Google OAuth token request failed (HTTP ${response.status}): ${message}`);
  }

  tokenCache.set(cacheKey, {
    accessToken: data.access_token,
    expiresAt: Date.now() + Math.max(60, Number(data.expires_in) || 3600) * 1000
  });
  return data.access_token;
}
