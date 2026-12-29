import { isAuthorizedAdmin } from './admin-service.js';
// ============================================================================
// EGD DRAFTING STUDIO — UNIFIED AUTHENTICATION, USER SYNC & SECURITY ENGINE
// Spark-Free & Cloudflare Worker Free-Tier Compatible
// - Shared Firebase Auth (gen-lang-client-0312185195) across Website & Android
// - Optional Email Verification (never blocks unverified email/password login)
// - Centralized 4-Wrong-Attempt -> 15-Minute Server-Time Lockout (Password + OTP)
// - Auto-Unblock on expiry (no admin intervention required)
// - New Device Login Security Email Alert (rate-limited, persistent deviceId)
// ============================================================================
import { getPaymentStore } from './payment-service.js';
import { verifyFirebasePassword, maskEmail, makeRequestId } from './secure-auth.js';
import { verifyAiRecaptchaV3Token } from './ai-egd-tutor-v450.js';

export const MAX_FAILED_ATTEMPTS = 4;
export const LOCK_DURATION_MS = 15 * 60 * 1000; // 15 minutes exact
export const BLOCK_PRIMARY_MESSAGE =
  'YOU ENTERED AN INCORRECT PASSWORD/OTP 4 TIMES. YOUR ACCOUNT IS BLOCKED FOR 15 MINUTES.';
export const BLOCK_SECONDARY_MESSAGE =
  'PLEASE TRY AGAIN AFTER THE BLOCK PERIOD EXPIRES.';

const ALERT_RATE_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const MAX_ALERTS_PER_HOUR = 5;

const memAlertRate = new Map();

function jsonResp(data, status, baseHdrs, extraHdrs = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...baseHdrs, ...extraHdrs }
  });
}

function nowMs(env) {
  return env && typeof env.__now === 'function' ? env.__now() : Date.now();
}

export async function sha256Hex(input) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(input || '')));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function normalizePlatform(platform) {
  const p = String(platform || '').trim().toLowerCase();
  if (p === 'android' || p === 'apk' || p === 'android_app') return 'android';
  return 'website';
}

function sanitizeDeviceId(raw) {
  const s = String(raw || '').trim().replace(/[^A-Za-z0-9._-]/g, '').slice(0, 96);
  return s.length >= 8 ? s : '';
}

function checkAlertRateLimit(uid, now) {
  const key = String(uid || 'anon');
  const rec = memAlertRate.get(key) || { count: 0, resetAt: now + ALERT_RATE_WINDOW_MS };
  if (now > rec.resetAt) {
    rec.count = 0;
    rec.resetAt = now + ALERT_RATE_WINDOW_MS;
  }
  rec.count += 1;
  memAlertRate.set(key, rec);
  return rec.count <= MAX_ALERTS_PER_HOUR;
}

// ============================================================================
// 1. CENTRALIZED SERVER-CONTROLLED LOCKOUT STATE (auth_security/{uid} + emailHash)
// ============================================================================
async function getSecurityRecord(store, { uid = '', emailHash = '' }) {
  let byUid = uid ? await store.getDoc(`auth_security/${uid}`).catch(() => null) : null;
  let byEmail = emailHash ? await store.getDoc(`auth_security_email/${emailHash}`).catch(() => null) : null;

  if (byUid && byEmail) {
    // Merge conservatively: keep higher active failure count or active lock
    const uidLocked = Boolean(byUid.isLocked && Number(byUid.lockedUntilMs || 0));
    const emLocked = Boolean(byEmail.isLocked && Number(byEmail.lockedUntilMs || 0));
    if (emLocked && (!uidLocked || Number(byEmail.lockedUntilMs || 0) > Number(byUid.lockedUntilMs || 0))) {
      return { ...byUid, ...byEmail, uid: uid || byUid.uid || byEmail.uid || '' };
    }
    return {
      ...byEmail,
      ...byUid,
      uid: uid || byUid.uid || byEmail.uid || '',
      failedAttempts: Math.max(Number(byUid.failedAttempts || 0), Number(byEmail.failedAttempts || 0))
    };
  }
  return byUid || byEmail || null;
}

async function saveSecurityRecord(store, rec, { uid = '', emailHash = '' }) {
  const targetUid = String(uid || rec.uid || '').trim();
  const doc = {
    uid: targetUid,
    emailHash: emailHash || rec.emailHash || '',
    failedAttempts: Number(rec.failedAttempts || 0),
    isLocked: Boolean(rec.isLocked),
    lockedUntil: rec.lockedUntil || null,
    lockedUntilMs: rec.lockedUntilMs ? Number(rec.lockedUntilMs) : 0,
    lastFailedAt: rec.lastFailedAt || null,
    lastFailureSource: rec.lastFailureSource || '',
    updatedAt: rec.updatedAt || new Date().toISOString()
  };
  if (targetUid) {
    await store.setDoc(`auth_security/${targetUid}`, doc);
  }
  if (emailHash) {
    await store.setDoc(`auth_security_email/${emailHash}`, doc);
  }
  return doc;
}

export async function checkAndNormalizeAccountLock(env, { uid = '', email = '' }) {
  const store = getPaymentStore(env);
  const now = nowMs(env);
  const cleanEmail = normalizeEmail(email);
  const emailHash = cleanEmail ? await sha256Hex(cleanEmail) : '';
  const rec = await getSecurityRecord(store, { uid: String(uid || '').trim(), emailHash });
  if (!rec) {
    return { isLocked: false, failedAttempts: 0, remainingSec: 0, lockedUntil: null, lockedUntilMs: 0, serverNowMs: now };
  }

  const lockedUntilMs = Number(rec.lockedUntilMs || (rec.lockedUntil ? Date.parse(rec.lockedUntil) : 0) || 0);
  if (rec.isLocked && lockedUntilMs > now) {
    const remainingSec = Math.max(1, Math.ceil((lockedUntilMs - now) / 1000));
    return {
      isLocked: true,
      failedAttempts: Math.max(MAX_FAILED_ATTEMPTS, Number(rec.failedAttempts || MAX_FAILED_ATTEMPTS)),
      remainingSec,
      lockedUntil: new Date(lockedUntilMs).toISOString(),
      lockedUntilMs,
      serverNowMs: now
    };
  }

  // Automatic unblock once the 15-minute window has elapsed
  if (rec.isLocked && lockedUntilMs > 0 && lockedUntilMs <= now) {
    await saveSecurityRecord(
      store,
      {
        uid: uid || rec.uid || '',
        emailHash,
        failedAttempts: 0,
        isLocked: false,
        lockedUntil: null,
        lockedUntilMs: 0,
        lastFailedAt: rec.lastFailedAt || null,
        lastFailureSource: 'auto_unblocked',
        updatedAt: new Date(now).toISOString()
      },
      { uid: uid || rec.uid || '', emailHash }
    );
    return { isLocked: false, failedAttempts: 0, remainingSec: 0, lockedUntil: null, lockedUntilMs: 0, serverNowMs: now, autoUnblocked: true };
  }

  return {
    isLocked: false,
    failedAttempts: Number(rec.failedAttempts || 0),
    remainingSec: 0,
    lockedUntil: null,
    lockedUntilMs: 0,
    serverNowMs: now
  };
}

export async function recordFailedAuthAttempt(env, { uid = '', email = '', source = 'password' }) {
  const store = getPaymentStore(env);
  const now = nowMs(env);
  const nowIso = new Date(now).toISOString();
  const cleanEmail = normalizeEmail(email);
  const emailHash = cleanEmail ? await sha256Hex(cleanEmail) : '';
  const cleanUid = String(uid || '').trim();

  // First normalize any expired lock
  const current = await checkAndNormalizeAccountLock(env, { uid: cleanUid, email: cleanEmail });
  if (current.isLocked) {
    return current;
  }

  // Try to resolve UID from existing users collection by email if not provided
  let resolvedUid = cleanUid;
  if (!resolvedUid && cleanEmail) {
    try {
      const existingUsers = await store.listCollection('users');
      const match = existingUsers.find((u) => normalizeEmail(u?.email) === cleanEmail);
      if (match && match.uid) resolvedUid = String(match.uid);
    } catch (_) {}
  }

  const nextAttempts = Number(current.failedAttempts || 0) + 1;
  const shouldLock = nextAttempts >= MAX_FAILED_ATTEMPTS;
  const lockedUntilMs = shouldLock ? now + LOCK_DURATION_MS : 0;
  const lockedUntil = shouldLock ? new Date(lockedUntilMs).toISOString() : null;

  await saveSecurityRecord(
    store,
    {
      uid: resolvedUid,
      emailHash,
      failedAttempts: nextAttempts,
      isLocked: shouldLock,
      lockedUntil,
      lockedUntilMs,
      lastFailedAt: nowIso,
      lastFailureSource: source,
      updatedAt: nowIso
    },
    { uid: resolvedUid, emailHash }
  );

  return {
    isLocked: shouldLock,
    failedAttempts: nextAttempts,
    attemptsRemaining: Math.max(0, MAX_FAILED_ATTEMPTS - nextAttempts),
    remainingSec: shouldLock ? Math.ceil(LOCK_DURATION_MS / 1000) : 0,
    lockedUntil,
    lockedUntilMs,
    serverNowMs: now
  };
}

export async function resetFailedAuthAttempts(env, { uid = '', email = '' }) {
  const store = getPaymentStore(env);
  const now = nowMs(env);
  const cleanEmail = normalizeEmail(email);
  const emailHash = cleanEmail ? await sha256Hex(cleanEmail) : '';
  await saveSecurityRecord(
    store,
    {
      uid: String(uid || '').trim(),
      emailHash,
      failedAttempts: 0,
      isLocked: false,
      lockedUntil: null,
      lockedUntilMs: 0,
      lastFailedAt: null,
      lastFailureSource: '',
      updatedAt: new Date(now).toISOString()
    },
    { uid: String(uid || '').trim(), emailHash }
  );
}

// ============================================================================
// 2. NEW DEVICE LOGIN SECURITY EMAIL ALERT (Exact Required Template)
// ============================================================================
export function buildNewDeviceAlertEmail({ email, platform, loginTimeIso, deviceLabel }) {
  const platformLabel = platform === 'android' ? 'Android App' : 'Website';
  const subject = 'NEW DEVICE LOGIN ALERT — YOUR EGD ACCOUNT';
  const textBody = [
    'Hello,',
    '',
    'A new device has successfully logged in to your EGD account.',
    '',
    'LOGIN DETAILS:',
    '',
    `Account: ${email}`,
    `Platform: ${platformLabel}`,
    `Date & Time: ${loginTimeIso}`,
    `Device: ${deviceLabel || 'Unrecognized Device'}`,
    '',
    'If this login was performed by you, no action is required.',
    '',
    'IMPORTANT SECURITY WARNING:',
    '',
    'If you did NOT log in to your EGD account, please change your password immediately using the official EGD Website or Android App.',
    '',
    'Never share your password or OTP with anyone.',
    '',
    'Regards,',
    '',
    'EGD DRAFTING STUDI',
    'ACCOUNT SECURITY TEAM'
  ].join('\n');

  const htmlBody = `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #E2E8F0;border-radius:12px;color:#0F172A;">
      <h2 style="color:#1E3A8A;margin:0 0 12px;">NEW DEVICE LOGIN ALERT — YOUR EGD ACCOUNT</h2>
      <p style="font-size:14px;line-height:1.6;">Hello,</p>
      <p style="font-size:14px;line-height:1.6;">A new device has successfully logged in to your EGD account.</p>
      <div style="background:#EFF6FF;border:1px solid #BFDBFE;border-radius:10px;padding:14px 16px;margin:16px 0;font-size:13.5px;line-height:1.7;">
        <div style="font-weight:800;color:#1E3A8A;margin-bottom:6px;">LOGIN DETAILS:</div>
        <div><strong>Account:</strong> ${String(email).replace(/</g, '&lt;')}</div>
        <div><strong>Platform:</strong> ${platformLabel}</div>
        <div><strong>Date &amp; Time:</strong> ${String(loginTimeIso).replace(/</g, '&lt;')}</div>
        <div><strong>Device:</strong> ${String(deviceLabel || 'Unrecognized Device').replace(/</g, '&lt;')}</div>
      </div>
      <p style="font-size:13.5px;line-height:1.6;">If this login was performed by you, no action is required.</p>
      <div style="background:#FEF2F2;border:1px solid #FECACA;border-radius:10px;padding:12px 14px;margin:14px 0;font-size:13px;color:#991B1B;line-height:1.6;">
        <strong>IMPORTANT SECURITY WARNING:</strong><br/>
        If you did NOT log in to your EGD account, please change your password immediately using the official EGD Website or Android App.<br/>
        Never share your password or OTP with anyone.
      </div>
      <p style="font-size:13px;color:#475569;margin-top:16px;">Regards,<br/><strong>EGD DRAFTING STUDI</strong><br/>ACCOUNT SECURITY TEAM</p>
    </div>
  `;

  return { subject, textBody, htmlBody };
}

export async function sendSecurityAlertEmail(env, { toEmail, platform, loginTimeIso, deviceLabel }) {
  const { subject, textBody, htmlBody } = buildNewDeviceAlertEmail({
    email: toEmail,
    platform,
    loginTimeIso,
    deviceLabel
  });

  if (env && typeof env.__testSendSecurityEmail === 'function') {
    await env.__testSendSecurityEmail({ toEmail, subject, textBody, htmlBody, platform, deviceLabel });
    return { sent: true, provider: 'test' };
  }

  const gasUrl = env?.GMAIL_GAS_WEBHOOK_URL || env?.GMAIL_GAS_URL;
  if (gasUrl) {
    try {
      const r = await fetch(gasUrl, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          secret: env.GMAIL_GAS_SECRET || '',
          to: toEmail,
          subject,
          textBody,
          htmlBody,
          appName: 'EGD DRAFTING STUDI'
        })
      });
      const txt = await r.text().catch(() => '');
      let parsed = {};
      try { parsed = JSON.parse(txt); } catch (_) {}
      if (r.ok && parsed.ok !== false) {
        return { sent: true, provider: 'gmail_apps_script' };
      }
      return { sent: false, provider: 'gmail_apps_script', error: (parsed.error || txt || `HTTP ${r.status}`).slice(0, 140) };
    } catch (err) {
      return { sent: false, provider: 'gmail_apps_script', error: String(err?.message || err) };
    }
  }

  if (env?.RESEND_API_KEY) {
    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: env.OTP_FROM_EMAIL || 'EGD Drafting Studio <noreply@egd360drawing.web.app>',
          to: [toEmail],
          subject,
          text: textBody,
          html: htmlBody
        })
      });
      if (r.ok) return { sent: true, provider: 'resend' };
      return { sent: false, provider: 'resend', error: `HTTP ${r.status}` };
    } catch (err) {
      return { sent: false, provider: 'resend', error: String(err?.message || err) };
    }
  }

  if (env?.BREVO_API_KEY) {
    try {
      const r = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': env.BREVO_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sender: { name: 'EGD DRAFTING STUDI', email: env.BREVO_SENDER_EMAIL || 'noreply@egd360drawing.web.app' },
          to: [{ email: toEmail }],
          subject,
          textContent: textBody,
          htmlContent: htmlBody
        })
      });
      if (r.ok) return { sent: true, provider: 'brevo' };
      return { sent: false, provider: 'brevo', error: `HTTP ${r.status}` };
    } catch (err) {
      return { sent: false, provider: 'brevo', error: String(err?.message || err) };
    }
  }

  return { sent: false, provider: 'none', error: 'No email delivery provider configured.' };
}

export async function trackTrustedDeviceAndAlert(env, { uid, email, deviceId, platform, deviceLabel }) {
  const cleanDeviceId = sanitizeDeviceId(deviceId);
  if (!uid || !cleanDeviceId) {
    return { isNewDevice: false, emailAlertSent: false, skipped: 'missing_device_id' };
  }
  const store = getPaymentStore(env);
  const now = nowMs(env);
  const nowIso = new Date(now).toISOString();
  const docPath = `users/${uid}/trustedDevices/${cleanDeviceId}`;
  const existing = await store.getDoc(docPath).catch(() => null);

  if (existing) {
    await store.setDoc(docPath, {
      ...existing,
      deviceId: cleanDeviceId,
      platform: normalizePlatform(platform),
      deviceLabel: String(deviceLabel || existing.deviceLabel || '').slice(0, 120),
      lastLoginAt: nowIso
    });
    return { isNewDevice: false, emailAlertSent: false, deviceId: cleanDeviceId };
  }

  // New unrecognized device -> register in server-controlled trustedDevices & send alert
  await store.setDoc(docPath, {
    deviceId: cleanDeviceId,
    platform: normalizePlatform(platform),
    deviceLabel: String(deviceLabel || (platform === 'android' ? 'Android Device' : 'Web Browser')).slice(0, 120),
    firstLoginAt: nowIso,
    lastLoginAt: nowIso
  });

  if (!email) {
    return { isNewDevice: true, emailAlertSent: false, deviceId: cleanDeviceId, reason: 'no_email' };
  }
  if (!checkAlertRateLimit(uid, now)) {
    return { isNewDevice: true, emailAlertSent: false, deviceId: cleanDeviceId, reason: 'alert_rate_limited' };
  }

  const delivery = await sendSecurityAlertEmail(env, {
    toEmail: email,
    platform: normalizePlatform(platform),
    loginTimeIso: nowIso,
    deviceLabel: String(deviceLabel || (platform === 'android' ? 'Android Device' : 'Web Browser')).slice(0, 120)
  });

  return {
    isNewDevice: true,
    emailAlertSent: Boolean(delivery.sent),
    emailProvider: delivery.provider || 'none',
    emailError: delivery.error || null,
    deviceId: cleanDeviceId
  };
}

// ============================================================================
// 3. FIREBASE IDENTITY TOOLKIT HELPERS (Direct Shared Project)
// ============================================================================
async function firebaseSignUp(env, { email, password, displayName }, fetchImpl = fetch) {
  if (env && typeof env.__testSignUp === 'function') {
    return await env.__testSignUp({ email, password, displayName });
  }
  const apiKey = String(env?.FIREBASE_WEB_API_KEY || '').trim();
  if (!apiKey) {
    return { ok: false, status: 503, code: 'MISSING_FIREBASE_WEB_API_KEY', error: 'Server Firebase Web API Key not configured.' };
  }
  const res = await fetchImpl(
    `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true })
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.localId) {
    const rawMsg = data?.error?.message || `HTTP_${res.status}`;
    if (rawMsg === 'EMAIL_EXISTS') {
      return { ok: false, status: 409, code: 'EMAIL_EXISTS', error: 'This email is already registered. Please sign in with your password.' };
    }
    return { ok: false, status: res.status >= 400 ? res.status : 400, code: rawMsg, error: rawMsg };
  }
  if (displayName && data.idToken) {
    await fetchImpl(
      `https://identitytoolkit.googleapis.com/v1/accounts:update?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: data.idToken, displayName, returnSecureToken: false })
      }
    ).catch(() => {});
  }
  return {
    ok: true,
    uid: data.localId,
    email: normalizeEmail(data.email || email),
    displayName: displayName || data.displayName || '',
    idToken: data.idToken || '',
    refreshToken: data.refreshToken || '',
    emailVerified: false
  };
}

async function firebaseSignInFull(env, { email, password }, fetchImpl = fetch) {
  if (env && typeof env.__testVerifyCredentials === 'function') {
    const r = await env.__testVerifyCredentials(email, password);
    if (!r || !r.valid) return r || { valid: false, category: 'INVALID_CREDENTIALS', code: 'INVALID_CREDENTIALS', status: 401, userMessage: 'Invalid email or password.' };
    return {
      valid: true,
      uid: r.uid,
      email: normalizeEmail(r.email || email),
      displayName: r.displayName || '',
      idToken: r.idToken || `test_id_token_${r.uid}`,
      refreshToken: r.refreshToken || `test_refresh_token_${r.uid}`,
      emailVerified: Boolean(r.emailVerified)
    };
  }
  const apiKey = String(env?.FIREBASE_WEB_API_KEY || '').trim();
  if (!apiKey) {
    return { valid: false, category: 'BACKEND_CONFIG_ERROR', code: 'MISSING_FIREBASE_WEB_API_KEY', status: 503, userMessage: 'Server Firebase Web API Key not configured.' };
  }
  // Use verifyFirebasePassword first for strict error classification (distinguishing network/server vs wrong password)
  let res;
  try {
    res = await fetchImpl(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, returnSecureToken: true })
      }
    );
  } catch (err) {
    return { valid: false, category: 'NETWORK_ERROR', code: 'FIREBASE_NETWORK_ERROR', status: 503, userMessage: 'Authentication service temporarily unreachable. Please try again.' };
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || !data.localId) {
    // Delegate error classification to verifyFirebasePassword classifier logic via status/message
    const msg = String(data?.error?.message || `HTTP_${res.status}`).toUpperCase();
    const isCredErr = ['INVALID_LOGIN_CREDENTIALS', 'INVALID_PASSWORD', 'EMAIL_NOT_FOUND', 'INVALID_EMAIL'].some((c) => msg.includes(c));
    if (isCredErr) {
      return { valid: false, category: 'INVALID_CREDENTIALS', code: 'INVALID_CREDENTIALS', status: 401, userMessage: 'Invalid email or password.' };
    }
    if (msg.includes('USER_DISABLED')) {
      return { valid: false, category: 'ACCOUNT_DISABLED', code: 'ACCOUNT_DISABLED', status: 403, userMessage: 'This account has been disabled.' };
    }
    if (res.status >= 500) {
      return { valid: false, category: 'UPSTREAM_UNAVAILABLE', code: 'FIREBASE_UPSTREAM_5XX', status: 503, userMessage: 'Authentication service temporarily unavailable.' };
    }
    return { valid: false, category: 'UPSTREAM_AUTH_ERROR', code: msg, status: res.status || 502, userMessage: `Authentication error (${msg}).` };
  }

  // Lookup emailVerified status (OPTIONAL — NEVER blocks login!)
  let emailVerified = false;
  let displayName = data.displayName || '';
  try {
    const lkRes = await fetchImpl(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: data.idToken })
      }
    );
    const lkData = await lkRes.json().catch(() => ({}));
    const fbUser = Array.isArray(lkData.users) ? lkData.users[0] : null;
    if (fbUser) {
      emailVerified = Boolean(fbUser.emailVerified);
      if (fbUser.displayName) displayName = fbUser.displayName;
    }
  } catch (_) {}

  return {
    valid: true,
    uid: data.localId,
    email: normalizeEmail(data.email || email),
    displayName,
    idToken: data.idToken,
    refreshToken: data.refreshToken || '',
    emailVerified
  };
}

async function upsertUnifiedUserProfile(env, { uid, email, displayName, platform, emailVerified, deviceLabel, isRegistration = false }) {
  const store = getPaymentStore(env);
  const nowIso = new Date(nowMs(env)).toISOString();
  const existing = (await store.getDoc(`users/${uid}`).catch(() => null)) || {};
  const cleanName = String(displayName || '').trim();
  const resolvedName = cleanName || existing.fullName || existing.displayName || existing.name || (email ? email.split('@')[0] : 'Student');
  const normPlatform = normalizePlatform(platform);

  const doc = {
    ...existing,
    uid,
    email: normalizeEmail(email || existing.email),
    fullName: resolvedName,
    displayName: resolvedName,
    name: resolvedName,
    emailVerified: Boolean(emailVerified),
    registrationPlatform: existing.registrationPlatform || normPlatform,
    createdAt: existing.createdAt || nowIso,
    lastLoginAt: nowIso,
    lastLoginPlatform: normPlatform,
    lastDeviceLabel: String(deviceLabel || existing.lastDeviceLabel || '').slice(0, 120),
    accountStatus: 'ACTIVE',
    updatedAt: nowIso
  };
  await store.setDoc(`users/${uid}`, doc);
  return doc;
}

// ============================================================================
// 4. UNIFIED AUTH HTTP ROUTE HANDLER
//    - POST /api/auth/unified-signup
//    - POST /api/auth/unified-login
//    - POST /api/auth/lock-status
//    - POST /api/auth/device-login (for Google Sign-In / restored sessions)
// ============================================================================
export async function handleUnifiedAuthRoute(req, env, url, baseHdrs, fetchImpl = fetch) {
  const path = url.pathname;
  if (
    path !== '/api/auth/unified-signup' &&
    path !== '/api/auth/unified-login' &&
    path !== '/api/auth/lock-status' &&
    path !== '/api/auth/device-login'
  ) {
    return null;
  }
  if (req.method !== 'POST') {
    return jsonResp({ ok: false, error: 'Method not allowed' }, 405, baseHdrs);
  }

  const body = await req.json().catch(() => ({}));
  const email = normalizeEmail(body.email);
  const password = String(body.password || '');
  const displayName = String(body.fullName || body.displayName || body.name || '').trim().slice(0, 120);
  const platform = normalizePlatform(body.platform);
  const deviceId = sanitizeDeviceId(body.deviceId);
  const deviceLabel = String(body.deviceLabel || '').trim().slice(0, 120);

  // 1) POST /api/auth/lock-status — Check real-time server lock status & countdown
  if (path === '/api/auth/lock-status') {
    if (!email && !body.uid) {
      return jsonResp({ ok: false, error: 'email or uid is required.' }, 400, baseHdrs);
    }
    const lock = await checkAndNormalizeAccountLock(env, { uid: body.uid || '', email });
    return jsonResp({
      ok: true,
      ...lock,
      blockMessage: lock.isLocked ? BLOCK_PRIMARY_MESSAGE : '',
      blockSubMessage: lock.isLocked ? BLOCK_SECONDARY_MESSAGE : ''
    }, 200, baseHdrs);
  }

  const recaptchaToken = String(body.recaptchaToken || body.captchaToken || req.headers.get('X-Recaptcha-Token') || '').trim();

  // 2) POST /api/auth/unified-signup — Register once, usable immediately on Website + Android (NO mandatory email verification)
  if (path === '/api/auth/unified-signup') {
    if (!email || !email.includes('@')) {
      return jsonResp({ ok: false, error: 'Please enter a valid email address.' }, 400, baseHdrs);
    }
    if (!password || password.length < 6) {
      return jsonResp({ ok: false, error: 'Password must be at least 6 characters.' }, 400, baseHdrs);
    }
    if (platform === 'website') {
      const rcCheck = await verifyAiRecaptchaV3Token(recaptchaToken, env, fetchImpl, { allowedActions: ['auth_signup'] });
      if (!rcCheck.ok) {
        return jsonResp({ ok: false, code: rcCheck.errorCode, error: rcCheck.error }, rcCheck.status || 403, baseHdrs);
      }
    }
    const created = await firebaseSignUp(env, { email, password, displayName }, fetchImpl);
    if (!created.ok) {
      return jsonResp({ ok: false, code: created.code, error: created.error }, created.status || 400, baseHdrs);
    }

    await resetFailedAuthAttempts(env, { uid: created.uid, email: created.email });
    const profile = await upsertUnifiedUserProfile(env, {
      uid: created.uid,
      email: created.email,
      displayName: created.displayName || displayName,
      platform,
      emailVerified: false,
      deviceLabel,
      isRegistration: true
    });
    // Register the signup device silently (first registration device is trusted immediately)
    if (deviceId) {
      const store = getPaymentStore(env);
      const nowIso = new Date(nowMs(env)).toISOString();
      await store.setDoc(`users/${created.uid}/trustedDevices/${deviceId}`, {
        deviceId,
        platform,
        deviceLabel: deviceLabel || (platform === 'android' ? 'Android Device' : 'Web Browser'),
        firstLoginAt: nowIso,
        lastLoginAt: nowIso
      });
    }

    return jsonResp({
      ok: true,
      uid: created.uid,
      email: created.email,
      displayName: profile.fullName,
      idToken: created.idToken,
      refreshToken: created.refreshToken,
      emailVerified: false,
      emailVerificationOptional: true,
      emailVerificationNotice: 'Your email address is not verified. Verify your email to improve account security.',
      platform
    }, 200, baseHdrs);
  }

  // 3) POST /api/auth/unified-login — Centralized 4-attempt lockout + optional email verification + new-device alert
  if (path === '/api/auth/unified-login') {
    if (!email || !password) {
      return jsonResp({ ok: false, error: 'Please enter your registered email and password.' }, 400, baseHdrs);
    }
    if (platform === 'website') {
      const rcCheck = await verifyAiRecaptchaV3Token(recaptchaToken, env, fetchImpl, { allowedActions: ['auth_login'] });
      if (!rcCheck.ok) {
        return jsonResp({ ok: false, code: rcCheck.errorCode, error: rcCheck.error }, rcCheck.status || 403, baseHdrs);
      }
    }

    // STEP A: Check server-controlled 15-minute lock BEFORE verifying password!
    // Even if user enters the CORRECT password during the 15-minute block, login MUST remain blocked.
    const preLock = await checkAndNormalizeAccountLock(env, { email });
    if (preLock.isLocked) {
      return jsonResp({
        ok: false,
        code: 'ACCOUNT_LOCKED',
        isLocked: true,
        failedAttempts: preLock.failedAttempts,
        maxAttempts: MAX_FAILED_ATTEMPTS,
        remainingSec: preLock.remainingSec,
        lockedUntil: preLock.lockedUntil,
        lockedUntilMs: preLock.lockedUntilMs,
        serverNowMs: preLock.serverNowMs,
        blockMessage: BLOCK_PRIMARY_MESSAGE,
        blockSubMessage: BLOCK_SECONDARY_MESSAGE,
        error: `${BLOCK_PRIMARY_MESSAGE} ${BLOCK_SECONDARY_MESSAGE}`
      }, 423, baseHdrs);
    }

    // STEP B: Verify credentials against shared Firebase Auth project
    const cred = await firebaseSignInFull(env, { email, password }, fetchImpl);
    if (!cred.valid) {
      // ONLY count genuine invalid credentials — NEVER count network, timeout, or 5xx outages!
      if (cred.category === 'INVALID_CREDENTIALS') {
        const failState = await recordFailedAuthAttempt(env, { email, source: 'password' });
        if (failState.isLocked) {
          return jsonResp({
            ok: false,
            code: 'ACCOUNT_LOCKED',
            isLocked: true,
            failedAttempts: failState.failedAttempts,
            maxAttempts: MAX_FAILED_ATTEMPTS,
            remainingSec: failState.remainingSec,
            lockedUntil: failState.lockedUntil,
            lockedUntilMs: failState.lockedUntilMs,
            serverNowMs: failState.serverNowMs,
            blockMessage: BLOCK_PRIMARY_MESSAGE,
            blockSubMessage: BLOCK_SECONDARY_MESSAGE,
            error: `${BLOCK_PRIMARY_MESSAGE} ${BLOCK_SECONDARY_MESSAGE}`
          }, 423, baseHdrs);
        }
        return jsonResp({
          ok: false,
          code: 'INVALID_CREDENTIALS',
          isLocked: false,
          failedAttempts: failState.failedAttempts,
          maxAttempts: MAX_FAILED_ATTEMPTS,
          attemptsRemaining: failState.attemptsRemaining,
          error: `Invalid email or password. Failed attempts: ${failState.failedAttempts}/${MAX_FAILED_ATTEMPTS}.`
        }, 401, baseHdrs);
      }

      // Network / timeout / server error -> do NOT increment failedAttempts!
      return jsonResp({
        ok: false,
        code: cred.code || 'AUTH_UNAVAILABLE',
        category: cred.category || 'UPSTREAM_UNAVAILABLE',
        countedTowardLock: false,
        requestId: makeRequestId(),
        error: cred.userMessage || 'Authentication service temporarily unavailable. Please try again.'
      }, cred.status || 503, baseHdrs);
    }

    // Double-check UID-level lock (in case account was locked via UID/OTP from another path)
    const uidLock = await checkAndNormalizeAccountLock(env, { uid: cred.uid, email: cred.email });
    if (uidLock.isLocked) {
      return jsonResp({
        ok: false,
        code: 'ACCOUNT_LOCKED',
        isLocked: true,
        failedAttempts: uidLock.failedAttempts,
        maxAttempts: MAX_FAILED_ATTEMPTS,
        remainingSec: uidLock.remainingSec,
        lockedUntil: uidLock.lockedUntil,
        lockedUntilMs: uidLock.lockedUntilMs,
        serverNowMs: uidLock.serverNowMs,
        blockMessage: BLOCK_PRIMARY_MESSAGE,
        blockSubMessage: BLOCK_SECONDARY_MESSAGE,
        error: `${BLOCK_PRIMARY_MESSAGE} ${BLOCK_SECONDARY_MESSAGE}`
      }, 423, baseHdrs);
    }

    // STEP B.5: Strict Student / Developer App Separation Enforcement (server-side, fail-closed)
    const loginAppChannel = String(
      req.headers.get('X-EGD-App-Channel') || body.appChannel || ''
    ).trim().toLowerCase();
    const isDevAccount = isAuthorizedAdmin({ uid: cred.uid, email: cred.email }, env);
    if (loginAppChannel === 'student' && isDevAccount) {
      return jsonResp({
        ok: false,
        allowed: false,
        code: 'DEVELOPER_BLOCKED_IN_STUDENT_APP',
        role: 'developer',
        appChannel: 'student',
        error: 'Developer accounts cannot access the Student Application. Please use EGD Drafting Studio Developer.'
      }, 403, baseHdrs);
    }
    if (loginAppChannel === 'developer' && !isDevAccount) {
      return jsonResp({
        ok: false,
        allowed: false,
        code: 'STUDENT_BLOCKED_IN_DEVELOPER_APP',
        role: 'student',
        appChannel: 'developer',
        error: 'This application is restricted to authorized Developer accounts. Please use EGD Drafting Studio Student.'
      }, 403, baseHdrs);
    }

    // STEP C: Success! Reset failed attempts, sync unified profile, and check new device alert.
    // IMPORTANT: Email verification is OPTIONAL — allow login even when cred.emailVerified === false!
    await resetFailedAuthAttempts(env, { uid: cred.uid, email: cred.email });
    const profile = await upsertUnifiedUserProfile(env, {
      uid: cred.uid,
      email: cred.email,
      displayName: cred.displayName,
      platform,
      emailVerified: cred.emailVerified,
      deviceLabel
    });

    const deviceInfo = await trackTrustedDeviceAndAlert(env, {
      uid: cred.uid,
      email: cred.email,
      deviceId,
      platform,
      deviceLabel
    });

    return jsonResp({
      ok: true,
      uid: cred.uid,
      email: cred.email,
      displayName: profile.fullName,
      idToken: cred.idToken,
      refreshToken: cred.refreshToken,
      emailVerified: Boolean(cred.emailVerified),
      emailVerificationOptional: true,
      emailVerificationNotice: cred.emailVerified
        ? ''
        : 'Your email address is not verified. Verify your email to improve account security.',
      platform,
      device: deviceInfo
    }, 200, baseHdrs);
  }

  // 4) POST /api/auth/device-login — Record device & enforce lock for Google Sign-In / OAuth sessions
  if (path === '/api/auth/device-login') {
    const uid = String(body.uid || '').trim();
    if (!uid) return jsonResp({ ok: false, error: 'uid is required.' }, 400, baseHdrs);
    const lock = await checkAndNormalizeAccountLock(env, { uid, email });
    if (lock.isLocked) {
      return jsonResp({
        ok: false,
        code: 'ACCOUNT_LOCKED',
        isLocked: true,
        remainingSec: lock.remainingSec,
        lockedUntil: lock.lockedUntil,
        lockedUntilMs: lock.lockedUntilMs,
        serverNowMs: lock.serverNowMs,
        blockMessage: BLOCK_PRIMARY_MESSAGE,
        blockSubMessage: BLOCK_SECONDARY_MESSAGE,
        error: `${BLOCK_PRIMARY_MESSAGE} ${BLOCK_SECONDARY_MESSAGE}`
      }, 423, baseHdrs);
    }
    await upsertUnifiedUserProfile(env, {
      uid,
      email,
      displayName,
      platform,
      emailVerified: Boolean(body.emailVerified),
      deviceLabel
    });
    const deviceInfo = await trackTrustedDeviceAndAlert(env, {
      uid,
      email,
      deviceId,
      platform,
      deviceLabel
    });
    return jsonResp({ ok: true, uid, device: deviceInfo }, 200, baseHdrs);
  }

  return null;
}
