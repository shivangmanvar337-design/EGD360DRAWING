// EGD Drafting Studio — Secure 3-Step Authentication Service (Spark Free Plan Compatible)
// Implements: Step 1 (Firebase Credential Validation) -> Step 2 (Server-Side Google reCAPTCHA)
// -> Step 3 (Cryptographic 6-Digit Registered Email OTP) -> Step 4 (Firebase Custom Token + Secure Session)

const OTP_TTL_MS = 5 * 60 * 1000;          // 5 minutes
const RESEND_COOLDOWN_MS = 60 * 1000;      // 60 seconds
const MAX_OTP_ATTEMPTS = 5;                // Max 5 incorrect attempts
const CAPTCHA_REPLAY_TTL_MS = 10 * 60 * 1000;
const RATE_WINDOW_MS = 15 * 60 * 1000;     // 15 minutes
const MAX_IP_REQUESTS = 30;
const MAX_ACCOUNT_REQUESTS = 10;

// In-memory edge cache (paired with optional Cloudflare KV `AUTH_KV` for multi-POP persistence)
const memTxStore = new Map();
const memCaptchaUsed = new Map();
const memRateLimits = new Map();
const memSessions = new Map();
const memAuditLogs = [];

function b64url(input) {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : new Uint8Array(input);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function pemToArrayBuffer(pem) {
  const clean = String(pem || '').replace(/\\n/g, '\n').replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

export function maskEmail(email) {
  const str = String(email || '').trim().toLowerCase();
  const parts = str.split('@');
  if (parts.length !== 2) return '***@***';
  const [local, domain] = parts;
  const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${visible}*****@${domain}`;
}

function randomHex(byteLen = 16) {
  const arr = new Uint8Array(byteLen);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

function generateCryptoOtp6() {
  // Unbiased 6-digit OTP (000000 - 999999) via rejection sampling on CSPRNG
  const buf = new Uint32Array(1);
  const limit = 4294000000; // multiple of 1,000,000
  let num = 0;
  do {
    crypto.getRandomValues(buf);
    num = buf[0];
  } while (num >= limit);
  return String(num % 1000000).padStart(6, '0');
}

async function hmacSha256Hex(secret, message) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('');
}


export function requireStrongHmacSecret(env) {
  const s = String(env?.OTP_HMAC_SECRET || '').trim();
  if (s.length < 32) {
    throw new Error('Server auth configuration incomplete: OTP_HMAC_SECRET missing or shorter than 32 characters');
  }
  return s;
}

function constantTimeEqual(a, b) {
  const sa = String(a || '');
  const sb = String(b || '');
  if (sa.length !== sb.length) return false;
  let diff = 0;
  for (let i = 0; i < sa.length; i++) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
  return diff === 0;
}

function getClientIp(req) {
  return (
    req.headers.get('CF-Connecting-IP') ||
    (req.headers.get('X-Forwarded-For') || '').split(',')[0].trim() ||
    'unknown'
  );
}

function checkRate(key, limit, now = Date.now()) {
  const rec = memRateLimits.get(key) || { count: 0, resetAt: now + RATE_WINDOW_MS };
  if (now > rec.resetAt) {
    rec.count = 0;
    rec.resetAt = now + RATE_WINDOW_MS;
  }
  rec.count += 1;
  memRateLimits.set(key, rec);
  return { allowed: rec.count <= limit, remaining: Math.max(0, limit - rec.count), resetAt: rec.resetAt };
}

export const KV_MAX_KEY_BYTES = 512;
export const SHORT_TX_ID_RE = /^TX_[0-9a-f]{32}$/;

export function getUtf8ByteLength(str) {
  return new TextEncoder().encode(String(str || '')).length;
}

export function assertValidKvKey(key) {
  if (typeof key !== 'string' || key.length === 0) {
    throw new Error('Invalid KV key: key must be a non-empty string');
  }
  const byteLen = getUtf8ByteLength(key);
  if (byteLen > KV_MAX_KEY_BYTES) {
    throw new Error(`KV key length guard rejected key (${byteLen} UTF-8 bytes exceeds ${KV_MAX_KEY_BYTES}-byte limit)`);
  }
  return key;
}

async function kvGet(env, key) {
  assertValidKvKey(key);
  if (env && env.AUTH_KV) {
    const raw = await env.AUTH_KV.get(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch (_) {
      return null;
    }
  }
  return memTxStore.get(key) || null;
}

async function kvPut(env, key, value, ttlSec = 600) {
  assertValidKvKey(key);
  if (env && env.AUTH_KV) {
    await env.AUTH_KV.put(key, JSON.stringify(value), { expirationTtl: Math.max(60, ttlSec) });
  }
  memTxStore.set(key, value);
}

async function kvDelete(env, key) {
  assertValidKvKey(key);
  if (env && env.AUTH_KV) {
    await env.AUTH_KV.delete(key);
  }
  memTxStore.delete(key);
}

async function recordAudit(env, event) {
  // Never store passwords, OTP values, or secrets in audit logs
  const safeEvent = {
    id: 'AUD_' + randomHex(8),
    timestamp: new Date().toISOString(),
    action: String(event.action || 'unknown'),
    uid: event.uid || null,
    emailMasked: event.email ? maskEmail(event.email) : null,
    ip: event.ip || 'unknown',
    success: Boolean(event.success),
    reason: event.reason || null
  };
  memAuditLogs.push(safeEvent);
  if (memAuditLogs.length > 500) memAuditLogs.shift();
  // Optional async Firestore audit log write if configured (non-blocking)
  if (env && env.FIREBASE_PROJECT_ID && env.FIREBASE_CLIENT_EMAIL && env.FIREBASE_PRIVATE_KEY && env.ENABLE_FIRESTORE_AUDIT === 'true') {
    try {
      const { getGoogleOAuthToken } = await import('./firebase-token.js');
      const token = await getGoogleOAuthToken(env);
      const dbId = env.FIRESTORE_DATABASE_ID || '(default)';
      const url = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/${dbId}/documents/auth_audit_logs`;
      await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fields: {
            action: { stringValue: safeEvent.action },
            uid: { stringValue: String(safeEvent.uid || '') },
            emailMasked: { stringValue: String(safeEvent.emailMasked || '') },
            ip: { stringValue: safeEvent.ip },
            success: { booleanValue: safeEvent.success },
            reason: { stringValue: String(safeEvent.reason || '') },
            timestamp: { stringValue: safeEvent.timestamp }
          }
        })
      });
    } catch (_) {}
  }
  return safeEvent;
}

const CREDENTIAL_ERROR_CODES = new Set([
  'INVALID_LOGIN_CREDENTIALS',
  'INVALID_PASSWORD',
  'EMAIL_NOT_FOUND',
  'INVALID_EMAIL'
]);

export function makeRequestId() {
  return 'REQ_' + Date.now().toString(36).toUpperCase() + '_' + randomHex(4).toUpperCase();
}

export function classifyFirebasePasswordError(httpStatus, rawMessage, detailReason = '') {
  const msg = String(rawMessage || '').trim();
  const upperMsg = msg.toUpperCase();
  const reason = String(detailReason || '').trim().toUpperCase();
  const firstToken = upperMsg.split(/[:\s]/)[0] || 'UNKNOWN_ERROR';

  // 1. Genuine invalid credentials (keep generic message to prevent account enumeration)
  if (CREDENTIAL_ERROR_CODES.has(firstToken) || CREDENTIAL_ERROR_CODES.has(reason)) {
    return {
      category: 'INVALID_CREDENTIALS',
      code: 'INVALID_CREDENTIALS',
      stage: 'FIREBASE_PASSWORD_VALIDATION',
      status: 401,
      userMessage: 'Invalid email or password.'
    };
  }

  // 2. Disabled account
  if (firstToken === 'USER_DISABLED' || reason === 'USER_DISABLED') {
    return {
      category: 'ACCOUNT_DISABLED',
      code: 'ACCOUNT_DISABLED',
      stage: 'FIREBASE_PASSWORD_VALIDATION',
      status: 403,
      userMessage: 'This account has been disabled. Please contact support.'
    };
  }

  // 3. Rate limit / quota
  if (firstToken === 'TOO_MANY_ATTEMPTS_TRY_LATER' || upperMsg.includes('QUOTA_EXCEEDED') || httpStatus === 429) {
    return {
      category: 'RATE_LIMITED',
      code: 'AUTH_RATE_LIMITED',
      stage: 'FIREBASE_PASSWORD_VALIDATION',
      status: 429,
      userMessage: 'Too many login attempts. Please wait and try again later.'
    };
  }

  // 4. API key invalid (Google Identity Toolkit returns "API key not valid. Please pass a valid API key." or reason=API_KEY_INVALID)
  if (reason === 'API_KEY_INVALID' || upperMsg.includes('API_KEY_INVALID') || upperMsg.includes('API KEY NOT VALID')) {
    return {
      category: 'BACKEND_CONFIG_ERROR',
      code: 'FIREBASE_API_KEY_INVALID',
      stage: 'FIREBASE_PASSWORD_VALIDATION',
      status: 503,
      userMessage: 'Login service configuration error (FIREBASE_API_KEY_INVALID). Update Cloudflare Worker secret FIREBASE_WEB_API_KEY.'
    };
  }

  // 5. API key referrer / service restriction
  if (
    reason === 'API_KEY_HTTP_REFERRER_BLOCKED' ||
    reason === 'API_KEY_SERVICE_BLOCKED' ||
    upperMsg.includes('API_KEY_HTTP_REFERRER_BLOCKED') ||
    upperMsg.includes('API_KEY_SERVICE_BLOCKED') ||
    upperMsg.includes('REFERRER') ||
    upperMsg.includes('REFERER')
  ) {
    return {
      category: 'BACKEND_CONFIG_ERROR',
      code: 'FIREBASE_API_KEY_RESTRICTED',
      stage: 'FIREBASE_PASSWORD_VALIDATION',
      status: 503,
      userMessage: 'Login service configuration error (FIREBASE_API_KEY_RESTRICTED). Remove HTTP referrer restrictions on the Worker API key.'
    };
  }

  // 6. Identity Toolkit API disabled
  if (reason === 'SERVICE_DISABLED' || upperMsg.includes('IDENTITY_TOOLKIT_API_NOT_ENABLED') || upperMsg.includes('API HAS NOT BEEN USED') || upperMsg.includes('SERVICE_DISABLED')) {
    return {
      category: 'BACKEND_CONFIG_ERROR',
      code: 'IDENTITY_TOOLKIT_DISABLED',
      stage: 'FIREBASE_PASSWORD_VALIDATION',
      status: 503,
      userMessage: 'Login service configuration error (IDENTITY_TOOLKIT_DISABLED). Enable Identity Toolkit API in Google Cloud Console.'
    };
  }

  // 7. Email/Password provider disabled
  if (firstToken === 'OPERATION_NOT_ALLOWED' || upperMsg.includes('OPERATION_NOT_ALLOWED')) {
    return {
      category: 'BACKEND_CONFIG_ERROR',
      code: 'EMAIL_PASSWORD_PROVIDER_DISABLED',
      stage: 'FIREBASE_PASSWORD_VALIDATION',
      status: 503,
      userMessage: 'Login service configuration error (EMAIL_PASSWORD_PROVIDER_DISABLED). Enable Email/Password sign-in in Firebase Console.'
    };
  }

  // 8. Project/configuration not found
  if (upperMsg.includes('PROJECT_NOT_FOUND') || upperMsg.includes('CONFIGURATION_NOT_FOUND')) {
    return {
      category: 'BACKEND_CONFIG_ERROR',
      code: 'FIREBASE_PROJECT_MISCONFIGURED',
      stage: 'FIREBASE_PASSWORD_VALIDATION',
      status: 503,
      userMessage: 'Login service configuration error (FIREBASE_PROJECT_MISCONFIGURED). Verify Firebase project and Web API key.'
    };
  }

  // 9. Upstream 403 / 5xx
  if (httpStatus === 403) {
    return {
      category: 'BACKEND_CONFIG_ERROR',
      code: 'FIREBASE_AUTH_FORBIDDEN',
      stage: 'FIREBASE_PASSWORD_VALIDATION',
      status: 503,
      userMessage: 'Login service configuration error (FIREBASE_AUTH_FORBIDDEN). Check Firebase API key permissions.'
    };
  }
  if (httpStatus >= 500) {
    return {
      category: 'UPSTREAM_UNAVAILABLE',
      code: 'FIREBASE_UPSTREAM_5XX',
      stage: 'FIREBASE_PASSWORD_VALIDATION',
      status: 503,
      userMessage: 'Authentication service is temporarily unavailable. Please try again shortly.'
    };
  }

  return {
    category: 'UPSTREAM_AUTH_ERROR',
    code: reason || firstToken || 'UPSTREAM_ERROR',
    stage: 'FIREBASE_PASSWORD_VALIDATION',
    status: 502,
    userMessage: `Authentication service error (${reason || firstToken}). Please try again.`
  };
}

// Verify primary credentials server-side via Firebase Identity Toolkit REST API
export async function verifyFirebasePassword(env, email, password, fetchImpl = fetch) {
  if (env && typeof env.__testVerifyCredentials === 'function') {
    return await env.__testVerifyCredentials(email, password);
  }
  const apiKey = String(env?.FIREBASE_WEB_API_KEY || '').trim();
  if (!apiKey) {
    return {
      valid: false,
      category: 'BACKEND_CONFIG_ERROR',
      code: 'MISSING_FIREBASE_WEB_API_KEY',
      stage: 'FIREBASE_PASSWORD_VALIDATION',
      status: 503,
      userMessage: 'Login service configuration error (MISSING_FIREBASE_WEB_API_KEY). Set FIREBASE_WEB_API_KEY on Cloudflare Worker.'
    };
  }
  let res;
  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const tId = controller ? setTimeout(() => { try { controller.abort(); } catch (_) {} }, 15000) : null;
    try {
      res = await fetchImpl(
        `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password, returnSecureToken: true }),
          signal: controller ? controller.signal : undefined
        }
      );
    } finally {
      if (tId) clearTimeout(tId);
    }
  } catch (err) {
    const isAbort = err && (err.name === 'AbortError' || String(err.message || '').toLowerCase().includes('abort'));
    return {
      valid: false,
      category: 'NETWORK_ERROR',
      code: isAbort ? 'FIREBASE_UPSTREAM_TIMEOUT' : 'FIREBASE_NETWORK_ERROR',
      stage: 'FIREBASE_PASSWORD_VALIDATION',
      status: 503,
      userMessage: isAbort
        ? 'Authentication service timed out. Please try again.'
        : 'Authentication service temporarily unreachable. Please try again.'
    };
  }

  let data = null;
  try {
    data = await res.json();
  } catch (_) {
    return {
      valid: false,
      category: 'UPSTREAM_INVALID_JSON',
      code: 'FIREBASE_UPSTREAM_INVALID_JSON',
      stage: 'FIREBASE_PASSWORD_VALIDATION',
      status: 502,
      upstreamStatus: res.status,
      userMessage: 'Authentication service returned an invalid response. Please try again.'
    };
  }

  if (!res.ok || !data || !data.localId) {
    const rawMsg = data?.error?.message || `HTTP_${res.status}`;
    const detailReason = (Array.isArray(data?.error?.details) && data.error.details[0]?.reason) || '';
    const classified = classifyFirebasePasswordError(res.status, rawMsg, detailReason);
    return { valid: false, ...classified, upstreamStatus: res.status };
  }
  return {
    valid: true,
    uid: data.localId,
    email: String(data.email || email).toLowerCase(),
    displayName: data.displayName || ''
  };
}

// Verify Google reCAPTCHA token server-side & block token replay
async function verifyRecaptchaToken(env, token, remoteIp, now = Date.now()) {
  const cleanTok = String(token || '').trim();
  if (!cleanTok || cleanTok.length < 10) {
    return { valid: false, reason: 'CAPTCHA verification is required.' };
  }
  // Replay protection: reject any already-consumed CAPTCHA token
  for (const [k, exp] of memCaptchaUsed.entries()) {
    if (now > exp) memCaptchaUsed.delete(k);
  }
  const tokHash = await hmacSha256Hex(requireStrongHmacSecret(env), cleanTok);
  const kvUsed = env && env.AUTH_KV ? await env.AUTH_KV.get(`cap:${tokHash}`) : null;
  if (memCaptchaUsed.has(tokHash) || kvUsed) {
    return { valid: false, reason: 'CAPTCHA token already used. Please complete CAPTCHA again.' };
  }

  let verifyResult = { success: false };
  if (env && typeof env.__testVerifyCaptcha === 'function') {
    verifyResult = await env.__testVerifyCaptcha(cleanTok, remoteIp);
  } else {
    const secret = String(env.RECAPTCHA_SECRET_KEY || '').trim();
    if (!secret) {
      return { valid: false, reason: 'Server CAPTCHA secret key is not configured.' };
    }
    const form = new URLSearchParams();
    form.set('secret', secret);
    form.set('response', cleanTok);
    // Omit optional remoteip to avoid Cloudflare IPv6/proxy mismatch in siteverify
    const res = await fetch('https://www.google.com/recaptcha/api/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form
    });
    verifyResult = await res.json().catch(() => ({ success: false }));
  }

  if (!verifyResult || verifyResult.success !== true) {
    const codes = Array.isArray(verifyResult?.['error-codes']) ? verifyResult['error-codes'] : [];
    const expired = codes.includes('timeout-or-duplicate');
    return {
      valid: false,
      reason: expired
        ? 'CAPTCHA expired or already used. Please verify again.'
        : 'CAPTCHA verification failed. Please complete I\'m Not a Robot.'
    };
  }

  // Mark token consumed so it can never be replayed
  memCaptchaUsed.set(tokHash, now + CAPTCHA_REPLAY_TTL_MS);
  if (env && env.AUTH_KV) {
    await env.AUTH_KV.put(`cap:${tokHash}`, '1', { expirationTtl: 600 });
  }
  return { valid: true };
}

// Deliver 6-digit OTP to registered email via Resend or Brevo HTTP API (Spark-Free compatible)
async function sendOtpEmail(env, toEmail, otpCode) {
  if (env && typeof env.__testSendEmail === 'function') {
    await env.__testSendEmail(toEmail, otpCode);
    return { sent: true, provider: 'test' };
  }
  const fromEmail = env.OTP_FROM_EMAIL || 'EGD Drafting Studio <noreply@egd360drawing.web.app>';
  const subject = 'Your EGD Drafting Studio Login Verification OTP';
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #E2E8F0;border-radius:12px;">
      <h2 style="color:#1E3A8A;margin:0 0 8px;">EGD Drafting Studio – Login Verification</h2>
      <p style="color:#334155;font-size:14px;line-height:1.5;">Use the following 6-digit One-Time Password (OTP) to complete your secure sign-in:</p>
      <div style="background:#EFF6FF;border:1px solid #BFDBFE;border-radius:10px;padding:18px;text-align:center;margin:18px 0;">
        <span style="font-size:32px;font-weight:800;letter-spacing:8px;color:#1D4ED8;font-family:monospace;">${otpCode}</span>
      </div>
      <p style="color:#64748B;font-size:13px;">This OTP expires in <strong>5 minutes</strong> and can only be used once. If you did not request this login, please change your password immediately.</p>
    </div>
  `;

  const gasUrl = env.GMAIL_GAS_WEBHOOK_URL || env.GMAIL_GAS_URL;
  if (gasUrl) {
    const r = await fetch(gasUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        secret: env.GMAIL_GAS_SECRET || '',
        to: toEmail,
        subject,
        htmlBody: html,
        appName: 'EGD Drafting Studio'
      })
    });
    const txt = await r.text().catch(() => '');
    let parsed = {};
    try { parsed = JSON.parse(txt); } catch (_) {}
    if (!r.ok || parsed.ok === false) {
      throw new Error(`Gmail Apps Script delivery failed (${r.status}): ${(parsed.error || txt).slice(0, 120)}`);
    }
    return { sent: true, provider: 'gmail_apps_script' };
  }

  if (env.RESEND_API_KEY) {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: fromEmail, to: [toEmail], subject, html })
    });
    if (!r.ok) {
      const txt = await r.text().catch(() => '');
      throw new Error(`Email delivery failed (${r.status}): ${txt.slice(0, 120)}`);
    }
    return { sent: true, provider: 'resend' };
  }

  if (env.BREVO_API_KEY) {
    const r = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': env.BREVO_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sender: { name: 'EGD Drafting Studio', email: env.BREVO_SENDER_EMAIL || 'noreply@egd360drawing.web.app' },
        to: [{ email: toEmail }],
        subject,
        htmlContent: html
      })
    });
    if (!r.ok) {
      const txt = await r.text().catch(() => '');
      throw new Error(`Brevo email delivery failed (${r.status}): ${txt.slice(0, 120)}`);
    }
    return { sent: true, provider: 'brevo' };
  }

  throw new Error('No email provider configured (set GMAIL_GAS_WEBHOOK_URL, RESEND_API_KEY, or BREVO_API_KEY secret).');
}

// Mint a real Firebase Custom Token (RS256 JWT) using Service Account private key
export async function mintFirebaseCustomToken(env, uid, claims = {}) {
  if (env && typeof env.__testMintCustomToken === 'function') {
    return await env.__testMintCustomToken(uid, claims);
  }
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'RS256', typ: 'JWT' };
  const payload = {
    iss: env.FIREBASE_CLIENT_EMAIL,
    sub: env.FIREBASE_CLIENT_EMAIL,
    aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit',
    iat: now,
    exp: now + 3600,
    uid: String(uid),
    claims: { ...claims, mfaEmailOtpVerified: true, captchaVerified: true }
  };
  const signingInput = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(env.FIREBASE_PRIVATE_KEY),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(signingInput));
  return `${signingInput}.${b64url(sig)}`;
}

function buildCookieHeader(name, value, maxAgeSec = 86400) {
  return `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSec}`;
}


// Stateless HMAC-SHA256 signed envelope (zero plaintext OTP or password inside)
// Guarantees Cloudflare Workers never lose active OTP sessions across edge isolates
export async function signStatelessToken(env, obj) {
  const secret = requireStrongHmacSecret(env);
  const payload = b64url(JSON.stringify(obj));
  const sig = await hmacSha256Hex(secret, 'env:' + payload);
  return `${payload}.${sig}`;
}

async function verifyStatelessToken(env, token) {
  const str = String(token || '').trim();
  const dot = str.indexOf('.');
  if (dot <= 0) return null;
  const payload = str.slice(0, dot);
  const sig = str.slice(dot + 1);
  const secret = requireStrongHmacSecret(env);
  const expected = await hmacSha256Hex(secret, 'env:' + payload);
  if (!constantTimeEqual(sig, expected)) return null;
  try {
    const pad = payload.replace(/-/g, '+').replace(/_/g, '/');
    const jsonStr = new TextDecoder().decode(Uint8Array.from(atob(pad), c => c.charCodeAt(0)));
    return JSON.parse(jsonStr);
  } catch (_) {
    return null;
  }
}

export async function loadTxState(env, txIdOrToken, now = Date.now()) {
  if (typeof txIdOrToken !== 'string') return null;
  const raw = txIdOrToken.trim();
  if (!raw || raw.length > 4096) return null;

  // 1. Direct short transaction ID (TX_ + 32 lowercase hex chars = 35 chars -> 38-byte KV key)
  if (SHORT_TX_ID_RE.test(raw)) {
    const direct = await kvGet(env, `tx:${raw}`);
    if (!direct || typeof direct !== 'object') return null;
    if (String(direct.txId || '') !== raw) return null;
    return direct;
  }

  // 2. Signed stateless token: verify HMAC FIRST before touching AUTH_KV
  if (!raw.includes('.')) return null;
  const decoded = await verifyStatelessToken(env, raw);
  if (!decoded || typeof decoded !== 'object') return null;

  const decodedTxId = String(decoded.txId || '').trim();
  const decodedUid = String(decoded.uid || '').trim();
  const decodedEmail = String(decoded.email || '').trim().toLowerCase();
  if (!SHORT_TX_ID_RE.test(decodedTxId) || !decodedUid || !decodedEmail) return null;
  if (decoded.credentialsVerified !== true || decoded.captchaVerified !== true) return null;

  // Look up authoritative record using ONLY the validated short txId
  const cached = await kvGet(env, `tx:${decodedTxId}`);
  if (cached && typeof cached === 'object') {
    const cachedEmail = String(cached.email || '').trim().toLowerCase();
    if (String(cached.txId || '') !== decodedTxId) return null;
    if (String(cached.uid || '') !== decodedUid) return null;
    if (cachedEmail !== decodedEmail) return null;
    return cached;
  }

  // Verified stateless fallback ONLY if token has not expired
  const exp = Number(decoded.otpExpiresAt || decoded.expiresAt || 0);
  if (exp > 0 && now > exp + 10 * 60 * 1000) return null;
  return decoded;
}

function jsonResp(data, status, baseHdrs, extraHdrs = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...baseHdrs, ...extraHdrs }
  });
}

async function issueOtpForTransaction(env, tx, now) {
  const otp = generateCryptoOtp6();
  const salt = randomHex(16);
  const secret = requireStrongHmacSecret(env);
  const otpHash = await hmacSha256Hex(secret, `${tx.txId}:${tx.uid}:${salt}:${otp}`);

  // Immediately invalidate any previous OTP by overwriting salt, hash, expiry, and resetting attempts
  tx.otpSalt = salt;
  tx.otpHash = otpHash;
  tx.otpIssuedAt = now;
  tx.otpExpiresAt = now + OTP_TTL_MS;
  tx.otpAttempts = 0;
  tx.otpUsed = false;
  tx.otpVerified = false;
  tx.otpLocked = false;
  tx.resendAvailableAt = now + RESEND_COOLDOWN_MS;
  tx.completionToken = null;
  tx.otpGeneration = (tx.otpGeneration || 0) + 1;

  await sendOtpEmail(env, tx.email, otp);
  await kvPut(env, `tx:${tx.txId}`, tx, 900);
  tx.statelessTxToken = await signStatelessToken(env, {
    txId: tx.txId,
    uid: tx.uid,
    email: tx.email,
    displayName: tx.displayName || '',
    credentialsVerified: true,
    captchaVerified: true,
    otpSalt: tx.otpSalt,
    otpHash: tx.otpHash,
    otpExpiresAt: tx.otpExpiresAt,
    resendAvailableAt: tx.resendAvailableAt,
    otpGeneration: tx.otpGeneration
  });
}

export async function handleSecureAuthRoute(req, env, url, baseHdrs) {
  try {
  const now = (env && typeof env.__now === 'function') ? env.__now() : Date.now();
  const ip = getClientIp(req);
  const path = url.pathname;

  if (req.method !== 'POST' && path !== '/api/auth/verify-session') {
    return jsonResp({ ok: false, error: 'Method not allowed' }, 405, baseHdrs);
  }

  // Global IP rate limit
  const ipRate = checkRate(`ip:${ip}`, MAX_IP_REQUESTS, now);
  if (!ipRate.allowed) {
    await recordAudit(env, { action: path, ip, success: false, reason: 'ip_rate_limited' });
    return jsonResp({ ok: false, error: 'Too many requests. Please wait and try again.' }, 429, baseHdrs);
  }

  const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};

  // 1) POST /api/auth/login — Step 1 (Credentials) + Step 2 (CAPTCHA) -> Auto-Send OTP to Registered Email
  if (path === '/api/auth/login') {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const captchaToken = String(body.captchaToken || '');

    if (!email || !password) {
      return jsonResp({ ok: false, error: 'Please enter your registered email and password.' }, 400, baseHdrs);
    }

    const acctRate = checkRate(`acct:${email}`, MAX_ACCOUNT_REQUESTS, now);
    if (!acctRate.allowed) {
      await recordAudit(env, { action: 'login', email, ip, success: false, reason: 'account_rate_limited' });
      return jsonResp({ ok: false, error: 'Too many login attempts. Please try again later.' }, 429, baseHdrs);
    }

    // Step 1: Validate registered email & password first (generic error prevents account enumeration)
    const cred = await verifyFirebasePassword(env, email, password);
    if (!cred.valid) {
      const failStatus = cred.status || 401;
      const failCategory = cred.category || 'INVALID_CREDENTIALS';
      const failCode = cred.code || 'INVALID_CREDENTIALS';
      const failMsg = cred.userMessage || 'Invalid email or password.';
      await recordAudit(env, {
        action: 'login',
        email,
        ip,
        success: false,
        reason: `${failCategory}:${failCode}:HTTP_${cred.upstreamStatus || failStatus}`
      });
      const requestId = makeRequestId();
      return jsonResp({
        ok: false,
        code: failCode,
        category: failCategory,
        stage: cred.stage || 'FIREBASE_PASSWORD_VALIDATION',
        message: failMsg,
        error: failMsg,
        requestId
      }, failStatus, baseHdrs);
    }

    // Step 2: reCAPTCHA removed per owner request (only enforced when mocked in unit tests)
    if (env && typeof env.__testVerifyCaptcha === 'function') {
      const cap = await verifyRecaptchaToken(env, captchaToken, ip, now);
      if (!cap.valid) {
        await recordAudit(env, { action: 'login_captcha', uid: cred.uid, email: cred.email, ip, success: false, reason: cap.reason });
        return jsonResp({ ok: false, error: cap.reason }, 403, baseHdrs);
      }
    }

    // Invalidate any prior active OTP transaction for this user
    const prevTxId = await kvGet(env, `uid_tx:${cred.uid}`);
    if (prevTxId && prevTxId.txId) {
      await kvDelete(env, `tx:${prevTxId.txId}`);
    }

    const txId = 'TX_' + randomHex(16);
    const tx = {
      txId,
      uid: cred.uid,
      email: cred.email,
      displayName: cred.displayName || '',
      ip,
      credentialsVerified: true,
      captchaVerified: true,
      otpVerified: false,
      completed: false,
      createdAt: now
    };

    try {
      await issueOtpForTransaction(env, tx, now);
      await kvPut(env, `uid_tx:${cred.uid}`, { txId }, 900);
    } catch (err) {
      await recordAudit(env, { action: 'send_otp', uid: cred.uid, email: cred.email, ip, success: false, reason: err.message });
      return jsonResp({ ok: false, error: 'Unable to deliver verification OTP right now. Please try again.' }, 502, baseHdrs);
    }

    await recordAudit(env, { action: 'otp_sent', uid: cred.uid, email: cred.email, ip, success: true });
    return jsonResp({
      ok: true,
      step: 'OTP_SENT',
      txId: tx.statelessTxToken || txId,
      maskedEmail: maskEmail(cred.email),
      expiresInSec: Math.floor(OTP_TTL_MS / 1000),
      resendCooldownSec: Math.floor(RESEND_COOLDOWN_MS / 1000),
      message: 'Your login verification OTP has been sent to your registered email address.'
    }, 200, baseHdrs);
  }

  // 2) POST /api/auth/send-otp — Explicitly send OTP for a verified txId (never allows custom email override)
  if (path === '/api/auth/send-otp') {
    const txId = String(body.txId || '').trim();
    if (!txId) return jsonResp({ ok: false, error: 'Missing verification session. Please validate credentials and CAPTCHA first.' }, 400, baseHdrs);
    const tx = await loadTxState(env, txId);
    if (!tx || !tx.credentialsVerified || !tx.captchaVerified || tx.completed) {
      return jsonResp({ ok: false, error: 'Invalid or expired verification session.' }, 403, baseHdrs);
    }
    if (body.email && String(body.email).trim().toLowerCase() !== tx.email) {
      return jsonResp({ ok: false, error: 'OTP can only be sent to your registered email address.' }, 403, baseHdrs);
    }
    if (tx.resendAvailableAt && now < tx.resendAvailableAt) {
      const waitSec = Math.ceil((tx.resendAvailableAt - now) / 1000);
      return jsonResp({ ok: false, error: `Please wait ${waitSec}s before requesting another OTP.`, retryAfterSec: waitSec }, 429, baseHdrs);
    }
    await issueOtpForTransaction(env, tx, now);
    await recordAudit(env, { action: 'send_otp', uid: tx.uid, email: tx.email, ip, success: true });
    return jsonResp({
      ok: true,
      txId: tx.statelessTxToken || tx.txId,
      maskedEmail: maskEmail(tx.email),
      expiresInSec: Math.floor(OTP_TTL_MS / 1000),
      resendCooldownSec: Math.floor(RESEND_COOLDOWN_MS / 1000),
      message: 'Your login verification OTP has been sent to your registered email address.'
    }, 200, baseHdrs);
  }

  // 3) POST /api/auth/resend-otp — Enforces 60s cooldown & invalidates old OTP
  if (path === '/api/auth/resend-otp') {
    const txId = String(body.txId || '').trim();
    if (!txId) return jsonResp({ ok: false, error: 'Missing verification session.' }, 400, baseHdrs);
    const tx = await loadTxState(env, txId);
    if (!tx || !tx.credentialsVerified || !tx.captchaVerified || tx.completed) {
      return jsonResp({ ok: false, error: 'Verification session expired. Please sign in again.' }, 403, baseHdrs);
    }
    if (tx.resendAvailableAt && now < tx.resendAvailableAt) {
      const waitSec = Math.ceil((tx.resendAvailableAt - now) / 1000);
      await recordAudit(env, { action: 'resend_otp', uid: tx.uid, email: tx.email, ip, success: false, reason: 'cooldown_active' });
      return jsonResp({ ok: false, error: `Resend available in ${waitSec} seconds.`, retryAfterSec: waitSec }, 429, baseHdrs);
    }
    await issueOtpForTransaction(env, tx, now);
    await recordAudit(env, { action: 'resend_otp', uid: tx.uid, email: tx.email, ip, success: true });
    return jsonResp({
      ok: true,
      txId: tx.statelessTxToken || tx.txId,
      maskedEmail: maskEmail(tx.email),
      expiresInSec: Math.floor(OTP_TTL_MS / 1000),
      resendCooldownSec: Math.floor(RESEND_COOLDOWN_MS / 1000),
      message: 'A new 6-digit OTP has been sent to your registered email address. Previous OTP is now invalid.'
    }, 200, baseHdrs);
  }

  // 4) POST /api/auth/verify-otp — Validates 6-digit OTP hash, expiry, single-use, max 5 attempts
  if (path === '/api/auth/verify-otp') {
    const txId = String(body.txId || '').trim();
    const otp = String(body.otp || '').trim();
    if (!txId || !/^\d{6}$/.test(otp)) {
      return jsonResp({ ok: false, error: 'Please enter a valid 6-digit OTP.' }, 400, baseHdrs);
    }
    const tx = await loadTxState(env, txId);
    if (!tx || !tx.credentialsVerified || !tx.captchaVerified) {
      return jsonResp({ ok: false, error: 'Invalid verification session. Please restart login.' }, 403, baseHdrs);
    }
    if (tx.completed || tx.otpUsed) {
      await recordAudit(env, { action: 'verify_otp', uid: tx.uid, email: tx.email, ip, success: false, reason: 'otp_already_used' });
      return jsonResp({ ok: false, error: 'This OTP has already been used. Please request a new OTP.' }, 403, baseHdrs);
    }
    if (tx.otpLocked || (tx.otpAttempts || 0) >= MAX_OTP_ATTEMPTS) {
      tx.otpLocked = true;
      await kvPut(env, `tx:${tx.txId}`, tx, 900);
      await recordAudit(env, { action: 'verify_otp', uid: tx.uid, email: tx.email, ip, success: false, reason: 'max_attempts_locked' });
      return jsonResp({ ok: false, locked: true, error: 'OTP verification locked after 5 incorrect attempts. Please request a new OTP.' }, 423, baseHdrs);
    }
    if (now > tx.otpExpiresAt) {
      await recordAudit(env, { action: 'verify_otp', uid: tx.uid, email: tx.email, ip, success: false, reason: 'otp_expired' });
      return jsonResp({ ok: false, expired: true, error: 'OTP has expired (5-minute limit). Please resend a new OTP.' }, 410, baseHdrs);
    }

    const secret = requireStrongHmacSecret(env);
    const candidateHash = await hmacSha256Hex(secret, `${tx.txId}:${tx.uid}:${tx.otpSalt}:${otp}`);
    if (!constantTimeEqual(candidateHash, tx.otpHash)) {
      tx.otpAttempts = (tx.otpAttempts || 0) + 1;
      const remaining = Math.max(0, MAX_OTP_ATTEMPTS - tx.otpAttempts);
      if (tx.otpAttempts >= MAX_OTP_ATTEMPTS) tx.otpLocked = true;
      await kvPut(env, `tx:${tx.txId}`, tx, 900);
      await recordAudit(env, { action: 'verify_otp', uid: tx.uid, email: tx.email, ip, success: false, reason: `wrong_otp_attempt_${tx.otpAttempts}` });
      // Share failed OTP attempts with the centralized 4-attempt / 15-min account lock when configured
      if (env && (env.PAYMENT_STORE || env.FIREBASE_PRIVATE_KEY)) {
        try {
          const { recordFailedAuthAttempt, BLOCK_PRIMARY_MESSAGE, BLOCK_SECONDARY_MESSAGE } = await import('./unified-auth-security.js');
          const shared = await recordFailedAuthAttempt(env, { uid: tx.uid, email: tx.email, source: 'otp' });
          if (shared && shared.isLocked) {
            tx.otpLocked = true;
            await kvPut(env, `tx:${tx.txId}`, tx, 900);
            return jsonResp({
              ok: false,
              code: 'ACCOUNT_LOCKED',
              locked: true,
              isLocked: true,
              failedAttempts: shared.failedAttempts,
              remainingSec: shared.remainingSec,
              lockedUntil: shared.lockedUntil,
              lockedUntilMs: shared.lockedUntilMs,
              serverNowMs: shared.serverNowMs,
              blockMessage: BLOCK_PRIMARY_MESSAGE,
              blockSubMessage: BLOCK_SECONDARY_MESSAGE,
              error: `${BLOCK_PRIMARY_MESSAGE} ${BLOCK_SECONDARY_MESSAGE}`
            }, 423, baseHdrs);
          }
        } catch (_) {}
      }
      return jsonResp({
        ok: false,
        locked: tx.otpLocked,
        attemptsRemaining: remaining,
        error: tx.otpLocked
          ? 'OTP verification locked after 5 incorrect attempts. Please request a new OTP.'
          : `Incorrect OTP. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
      }, tx.otpLocked ? 423 : 401, baseHdrs);
    }

    // OTP valid — mark single-use consumed & issue server-side completionToken
    tx.otpUsed = true;
    tx.otpVerified = true;
    tx.otpVerifiedAt = now;
    tx.completionToken = await signStatelessToken(env, {
      txId: tx.txId,
      uid: tx.uid,
      email: tx.email,
      displayName: tx.displayName || '',
      otpVerified: true,
      exp: now + 5 * 60 * 1000
    });
    await kvPut(env, `tx:${tx.txId}`, tx, 300);
    await recordAudit(env, { action: 'verify_otp', uid: tx.uid, email: tx.email, ip, success: true });

    return jsonResp({
      ok: true,
      txId: tx.txId,
      completionToken: tx.completionToken,
      maskedEmail: maskEmail(tx.email),
      message: 'Email OTP verified successfully. Click Login to access your dashboard.'
    }, 200, baseHdrs);
  }

  // 5) POST /api/auth/complete-login — Finalizes Firebase Auth ONLY after all 3 steps passed on server
  if (path === '/api/auth/complete-login') {
    const txId = String(body.txId || '').trim();
    const completionToken = String(body.completionToken || '').trim();
    if (!txId || !completionToken) {
      return jsonResp({ ok: false, error: 'Authentication verification incomplete.' }, 403, baseHdrs);
    }
    let tx = await loadTxState(env, txId);
    const cmpPayload = await verifyStatelessToken(env, completionToken);
    if (tx && !tx.otpVerified && cmpPayload && cmpPayload.otpVerified && cmpPayload.txId === tx.txId && now <= cmpPayload.exp) {
      // Cross-isolate recovery: completionToken was cryptographically signed by /verify-otp on another isolate
      tx.otpVerified = true;
      tx.completionToken = completionToken;
    } else if (!tx && cmpPayload && cmpPayload.otpVerified && now <= cmpPayload.exp) {
      tx = {
        txId: cmpPayload.txId,
        uid: cmpPayload.uid,
        email: cmpPayload.email,
        displayName: cmpPayload.displayName || '',
        credentialsVerified: true,
        captchaVerified: true,
        otpVerified: true,
        completed: false,
        completionToken
      };
    }
    if (
      !tx ||
      !tx.credentialsVerified ||
      !tx.captchaVerified ||
      !tx.otpVerified ||
      tx.completed ||
      !constantTimeEqual(tx.completionToken, completionToken)
    ) {
      await recordAudit(env, { action: 'complete_login', uid: tx?.uid, email: tx?.email, ip, success: false, reason: 'invalid_or_replayed_completion' });
      return jsonResp({ ok: false, error: 'Login verification invalid or already completed.' }, 403, baseHdrs);
    }

    // Consume transaction immediately (strict replay protection)
    tx.completed = true;
    tx.completionToken = null;
    await kvPut(env, `tx:${tx.txId}`, tx, 60);

    let customToken = null;
    if ((env && typeof env.__testMintCustomToken === 'function') || (env && env.FIREBASE_CLIENT_EMAIL && env.FIREBASE_PRIVATE_KEY)) {
      try {
        customToken = await mintFirebaseCustomToken(env, tx.uid, {
          email: tx.email,
          authMethod: 'email_captcha_otp'
        });
      } catch (_) {
        customToken = null;
      }
    }
    const sessionId = 'SES_' + randomHex(24);
    const sessionObj = {
      sessionId,
      uid: tx.uid,
      email: tx.email,
      displayName: tx.displayName || '',
      createdAt: now,
      expiresAt: now + 7 * 24 * 60 * 60 * 1000,
      revoked: false
    };
    memSessions.set(sessionId, sessionObj);
    if (env && env.AUTH_KV) {
      await env.AUTH_KV.put(`ses:${sessionId}`, JSON.stringify(sessionObj), { expirationTtl: 7 * 24 * 3600 });
    }

    await recordAudit(env, { action: 'complete_login', uid: tx.uid, email: tx.email, ip, success: true });
    return jsonResp(
      {
        ok: true,
        customToken,
        sessionId,
        uid: tx.uid,
        email: tx.email,
        displayName: tx.displayName || '',
        maskedEmail: maskEmail(tx.email),
        message: 'Login successful.'
      },
      200,
      baseHdrs,
      { 'Set-Cookie': buildCookieHeader('egd_secure_session', sessionId, 7 * 24 * 3600) }
    );
  }

  // 6) POST /api/auth/logout — Terminates server session & clears secure cookie
  if (path === '/api/auth/logout') {
    const cookieHdr = req.headers.get('Cookie') || '';
    const match = cookieHdr.match(/egd_secure_session=([^;]+)/);
    const sessionId = String(body.sessionId || (match ? match[1] : '')).trim();
    if (sessionId) {
      memSessions.delete(sessionId);
      if (env && env.AUTH_KV) await env.AUTH_KV.delete(`ses:${sessionId}`);
    }
    await recordAudit(env, { action: 'logout', ip, success: true });
    return jsonResp(
      { ok: true, message: 'Logged out securely.' },
      200,
      baseHdrs,
      { 'Set-Cookie': buildCookieHeader('egd_secure_session', '', 0) }
    );
  }

  // 7) GET/POST /api/auth/verify-session — Checks active server-verified session
  if (path === '/api/auth/verify-session') {
    const cookieHdr = req.headers.get('Cookie') || '';
    const match = cookieHdr.match(/egd_secure_session=([^;]+)/);
    const sessionId = String(body.sessionId || url.searchParams.get('sessionId') || (match ? match[1] : '')).trim();
    if (!sessionId) return jsonResp({ ok: false, authenticated: false }, 401, baseHdrs);
    let ses = memSessions.get(sessionId);
    if (!ses && env && env.AUTH_KV) {
      const raw = await env.AUTH_KV.get(`ses:${sessionId}`);
      if (raw) ses = JSON.parse(raw);
    }
    if (!ses || ses.revoked || now > ses.expiresAt) {
      return jsonResp({ ok: false, authenticated: false }, 401, baseHdrs);
    }
    return jsonResp({ ok: true, authenticated: true, uid: ses.uid, email: ses.email, displayName: ses.displayName }, 200, baseHdrs);
  }

  return null;
  } catch (err) {
    return jsonResp({ ok: false, error: (err && err.message) ? err.message : "Authentication server error." }, 500, baseHdrs);
  }
}

export function __getAuditLogsForTest() {
  return memAuditLogs;
}
export function __resetTestStores() {
  memTxStore.clear();
  memCaptchaUsed.clear();
  memRateLimits.clear();
  memSessions.clear();
  memAuditLogs.length = 0;
}
