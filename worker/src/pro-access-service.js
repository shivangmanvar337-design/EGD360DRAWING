import { issueOfficialPaymentReceipt, REFUND_POLICY_VERSION } from './receipt-service-v460.js';
/**
 * EGD Drafting Studio — Unified Free Education + Pro Interactive Sheets Service (v4.4.2)
 * Persists promo codes, student Pro entitlements, device bindings, and audit logs
 * durably in Cloudflare KV (`env.AUTH_KV`) across all Worker isolates (with in-memory
 * fallback strictly for local Node unit tests when `env.AUTH_KV` is not bound).
 */
import { isAuthorizedAdmin } from './admin-service.js';

export const PRO_PRICE_INR = 20;
export const PRO_DURATION_DAYS = 180;
export const ADMIN_FIREBASE_UID = 'wndMxxj8LmOGBYkJX7gklU9J9ty1';

export const FREE_CONTENT_FORMATS = new Set([
  'QUESTION',
  'TEXT_SOLUTION',
  'THEORY_TEXT',
  'AI_RESPONSE',
  'GTU_PAPER',
  'PDF'
]);

export const PRO_INTERACTIVE_SOURCES = new Set([
  'CHAPTER',
  'GTU_PAPER',
  'PYQ',
  'AI_ASSISTANT'
]);

export const WEBSITE_PRO_NOTICE_EN =
  '🔒 Pro Content is Protected! Please download our official Android Application and log in to your account to access Pro version content.';
export const WEBSITE_PRO_NOTICE_GU =
  'પ્રો વર્ઝનનું કન્ટેન્ટ સુરક્ષિત છે! પ્રો કન્ટેન્ટ જોવા માટે અમારી ઓફિશિયલ Android એપ્લિકેશન ડાઉનલોડ કરો અને તમારા એકાઉન્ટથી લોગીન કરો.';

export const MSG_INVALID_CODE = 'Invalid activation code. Please check your code and try again.';
export const MSG_DIFFERENT_ACCOUNT = 'This activation code is assigned to a different student account.';
export const MSG_ALREADY_USED = 'This activation code has already been used.';
export const MSG_WRONG_DEVICE = 'This Pro subscription is already linked to another mobile phone.';
export const MSG_ACTIVATED =
  'Congratulations! EGD Pro is activated for 6 months. All Chapters, GTU Papers and PYQ Interactive Sheet Solutions are now unlocked.';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Excludes O, 0, I, 1

// In-memory fallback strictly for local Node tests when env.AUTH_KV is unbound
const memUsers = new Map();
const memPromoCodes = new Map();
const memAuditLogs = [];
const memMigrations = [];
const memRedemptionLocks = new Set();

function hasKv(env) {
  return Boolean(env?.AUTH_KV && typeof env.AUTH_KV.get === 'function' && typeof env.AUTH_KV.put === 'function');
}

async function kvGetJson(env, key) {
  if (!hasKv(env)) return null;
  const raw = await env.AUTH_KV.get(key);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch (_) { return null; }
}

async function kvPutJson(env, key, value) {
  if (!hasKv(env)) return;
  await env.AUTH_KV.put(key, JSON.stringify(value));
}

async function loadPromo(env, codeHash) {
  if (hasKv(env)) return await kvGetJson(env, `pro_code:${codeHash}`);
  return memPromoCodes.get(codeHash) || null;
}

async function savePromo(env, codeHash, rec) {
  if (hasKv(env)) {
    await kvPutJson(env, `pro_code:${codeHash}`, rec);
    // Keep index of last 20 recent code hashes for Admin history
    const recent = (await kvGetJson(env, 'pro_recent_codes')) || [];
    const filtered = recent.filter((x) => x.codeHash !== codeHash);
    filtered.unshift({
      codeHash,
      codePreview: rec.codePreview || 'EGD-****-****-PRO',
      assignedToUid: rec.assignedToUid || '',
      durationDays: rec.durationDays || PRO_DURATION_DAYS,
      isUsed: Boolean(rec.isUsed),
      isRevoked: Boolean(rec.isRevoked),
      usedByUid: rec.usedByUid || '',
      createdAt: rec.createdAt || new Date().toISOString()
    });
    await kvPutJson(env, 'pro_recent_codes', filtered.slice(0, 20));
  } else {
    memPromoCodes.set(codeHash, rec);
  }
}

async function loadUserPro(env, uid) {
  if (hasKv(env)) return (await kvGetJson(env, `pro_user:${uid}`)) || {};
  return memUsers.get(uid) || {};
}

async function saveUserPro(env, uid, data) {
  if (hasKv(env)) {
    await kvPutJson(env, `pro_user:${uid}`, { uid, ...data });
    const idx = (await kvGetJson(env, 'pro_user_index')) || [];
    if (!idx.includes(uid)) {
      idx.push(uid);
      await kvPutJson(env, 'pro_user_index', idx);
    }
  } else {
    memUsers.set(uid, { uid, ...data });
  }
}

async function appendAudit(env, entry) {
  if (hasKv(env)) {
    const logs = (await kvGetJson(env, 'pro_audit_logs')) || [];
    logs.unshift(entry);
    await kvPutJson(env, 'pro_audit_logs', logs.slice(0, 200));
  } else {
    memAuditLogs.unshift(entry);
  }
}

function jsonResp(obj, status, hdrs) {
  return new Response(JSON.stringify(obj), { status, headers: hdrs });
}

export function normalizePromoCode(raw) {
  return String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
}

export async function sha256Hex(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(str)));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function generateSecurePromoCode() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let p1 = '';
  let p2 = '';
  for (let i = 0; i < 4; i++) p1 += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  for (let i = 4; i < 8; i++) p2 += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return `EGD-${p1}-${p2}-PRO`;
}

export function evaluateContentAccessPolicy({ contentFormat, sourceType, platform = 'android', isPro = false, proExpiryMs = 0, deviceAuthorized = false, isAdmin = false, nowMs = Date.now() }) {
  const fmt = String(contentFormat || '').trim().toUpperCase();
  const src = String(sourceType || '').trim().toUpperCase();

  if (FREE_CONTENT_FORMATS.has(fmt)) {
    return { allowed: true, tier: 'FREE', reason: 'Free educational content' };
  }
  if (fmt !== 'INTERACTIVE_SHEET') {
    return { allowed: true, tier: 'FREE', reason: 'Non-interactive educational content' };
  }
  if (String(platform).toLowerCase() === 'web') {
    return {
      allowed: false,
      tier: 'PRO_INTERACTIVE',
      code: 'WEBSITE_PRO_BLOCKED',
      noticeEn: WEBSITE_PRO_NOTICE_EN,
      noticeGu: WEBSITE_PRO_NOTICE_GU
    };
  }
  if (!PRO_INTERACTIVE_SOURCES.has(src)) {
    return { allowed: false, tier: 'PRO_INTERACTIVE', code: 'INVALID_SOURCE_TYPE', error: 'Invalid Interactive Sheet source category.' };
  }
  if (isAdmin) {
    return { allowed: true, tier: 'PRO_INTERACTIVE', role: 'developer' };
  }
  if (!isPro || !proExpiryMs || proExpiryMs <= nowMs) {
    return {
      allowed: false,
      tier: 'PRO_INTERACTIVE',
      code: proExpiryMs > 0 && proExpiryMs <= nowMs ? 'PRO_EXPIRED' : 'PRO_REQUIRED',
      priceInr: PRO_PRICE_INR,
      durationDays: PRO_DURATION_DAYS,
      error: 'EGD Pro (₹20 / 6 Months) is required to open Interactive Sheet Step-by-Step Solutions.'
    };
  }
  if (!deviceAuthorized) {
    return { allowed: false, tier: 'PRO_INTERACTIVE', code: 'WRONG_DEVICE', error: MSG_WRONG_DEVICE };
  }
  return { allowed: true, tier: 'PRO_INTERACTIVE', sourceType: src };
}

export async function handleGetAdminWhatsAppLink(req, user, env, hdrs) {
  const body = await req.json().catch(() => ({}));
  const adminNumber = String(env?.ADMIN_WHATSAPP_NUMBER || '').trim();
  if (!/^91[6-9][0-9]{9}$/.test(adminNumber)) {
    return jsonResp({ ok: false, code: 'WHATSAPP_SECRET_UNAVAILABLE', error: 'Admin WhatsApp configuration is currently unavailable.' }, 503, hdrs);
  }
  const lang = String(body.language || 'en').toLowerCase();
  const phoneModel = String(body.phoneModel || 'Android Device').slice(0, 80);
  const name = String(user?.name || user?.displayName || (user?.email ? user.email.split('@')[0] : 'Student')).slice(0, 60);
  const email = String(user?.email || '');

  const en = [
    'Hello EGD Admin,', '',
    'I want to purchase EGD Pro.',
    `Price: ₹${PRO_PRICE_INR} INR`,
    `Validity: 6 Months (${PRO_DURATION_DAYS} Days)`, '',
    'Pro Features Included:',
    '1. All Chapters Interactive Sheet Step-by-Step Solutions.',
    '2. GTU Papers Interactive Sheet Step-by-Step Solutions.',
    '3. PYQ Interactive Sheet Step-by-Step Solutions.', '',
    `Student Name: ${name}`,
    `Student Email: ${email}`,
    `Student Firebase UID: ${user.uid}`,
    `Phone Model: ${phoneModel}`, '',
    'Please share the payment QR code / UPI instructions.',
    'Thank you.', 'EGD Drafting Studio'
  ].join('\n');

  const gu = [
    'નમસ્તે EGD Admin,', '',
    'મારે EGD Pro ખરીદવું છે.',
    `કિંમત: ₹${PRO_PRICE_INR}`,
    `સમયગાળો: 6 મહિના (${PRO_DURATION_DAYS} દિવસ)`, '',
    'Pro માં મળતી સુવિધાઓ:',
    '1. All Chapters Interactive Sheet Step-by-Step Solutions.',
    '2. GTU Papers Interactive Sheet Step-by-Step Solutions.',
    '3. PYQ Interactive Sheet Step-by-Step Solutions.', '',
    `Student Name: ${name}`,
    `Student Email: ${email}`,
    `Student Firebase UID: ${user.uid}`, '',
    'કૃપા કરીને Payment QR Code અથવા UPI Payment Instructions મોકલશો.',
    'આભાર.', 'EGD Drafting Studio'
  ].join('\n');

  const message = lang === 'gu' ? gu : en;
  const encoded = encodeURIComponent(message);
  return jsonResp({
    ok: true,
    priceInr: PRO_PRICE_INR,
    durationDays: PRO_DURATION_DAYS,
    whatsappUrl: `https://wa.me/${adminNumber}?text=${encoded}`,
    whatsappWebUrl: `https://web.whatsapp.com/send?phone=${adminNumber}&text=${encoded}`,
    message
  }, 200, hdrs);
}

export async function handleAdminGeneratePromoCode(req, user, env, hdrs) {
  if (!isAuthorizedAdmin(user, env)) {
    return jsonResp({ ok: false, code: 'ADMIN_FORBIDDEN', error: 'Authorized Developer UID is required.' }, 403, hdrs);
  }
  const body = await req.json().catch(() => ({}));
  const targetUid = String(body.assignedToUid || '').trim();
  const durationDays = Number(body.durationDays ?? PRO_DURATION_DAYS);
  if (!targetUid) {
    return jsonResp({ ok: false, code: 'MISSING_UID', error: 'Target student Firebase UID is required.' }, 400, hdrs);
  }
  if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 730) {
    return jsonResp({ ok: false, code: 'INVALID_DURATION', error: 'Duration must be between 1 and 730 days.' }, 400, hdrs);
  }

  let code = '';
  let codeHash = '';
  for (let i = 0; i < 5; i++) {
    const candidate = generateSecurePromoCode();
    const h = await sha256Hex(candidate);
    if (!(await loadPromo(env, h))) {
      code = candidate;
      codeHash = h;
      break;
    }
  }
  const isComplimentary = Boolean(body.isComplimentary);
  const amountInr = isComplimentary ? 0 : Number(body.amountInr ?? PRO_PRICE_INR);
  const txId = isComplimentary
    ? ''
    : (String(body.transactionId || body.paymentRef || '').trim() || `TXN-PRO-${Date.now()}-${code.slice(-6)}`);
  const paymentVerified = !isComplimentary && body.paymentVerified !== false && amountInr > 0;
  const rec = {
    codeHash,
    codePreview: `EGD-****-${code.slice(-8)}`,
    isUsed: false,
    isRevoked: false,
    durationDays,
    assignedToUid: targetUid,
    usedByUid: '',
    usedOnDeviceId: '',
    usedAt: null,
    createdAt: new Date().toISOString(),
    createdBy: user.uid,
    transactionId: txId,
    paymentMethod: String(body.paymentMethod || 'UPI').trim(),
    amountInr,
    paymentVerified,
    isComplimentary,
    policyVersion: String(body.policyVersion || REFUND_POLICY_VERSION),
    codeVersion: 2
  };
  await savePromo(env, codeHash, rec);
  await appendAudit(env, { action: 'GENERATE_PROMO_CODE', adminUid: user.uid, targetUid, result: 'OK', codePreview: rec.codePreview, createdAt: rec.createdAt });

  return jsonResp({ ok: true, code, codePreview: rec.codePreview, assignedToUid: targetUid, durationDays }, 200, hdrs);
}

export async function handleAdminGetRecentPromoCodes(user, env, hdrs) {
  if (!isAuthorizedAdmin(user, env)) {
    return jsonResp({ ok: false, code: 'ADMIN_FORBIDDEN', error: 'Authorized Developer UID is required.' }, 403, hdrs);
  }
  if (hasKv(env)) {
    const recent = (await kvGetJson(env, 'pro_recent_codes')) || [];
    const list = recent.slice(0, 5).map(({ codeHash, ...rest }) => ({
      ...rest,
      codePreview: rest.codePreview || 'EGD-****-****-PRO'
    }));
    return jsonResp({ ok: true, codes: list }, 200, hdrs);
  }
  const list = Array.from(memPromoCodes.values())
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, 5)
    .map(({ codeHash, ...rest }) => ({ ...rest, codePreview: rest.codePreview || 'EGD-****-****-PRO' }));
  return jsonResp({ ok: true, codes: list }, 200, hdrs);
}

export async function handleRedeemActivationCode(req, user, env, hdrs) {
  const body = await req.json().catch(() => ({}));
  const normalized = normalizePromoCode(body.code);
  const deviceId = String(body.deviceId || '').trim();
  const deviceModel = String(body.deviceModel || 'Android').trim().slice(0, 80);
  const publicKeySpki = String(body.publicKeySpki || '').trim();

  if (!normalized || !/^EGD-[A-Z2-9]{4}-[A-Z2-9]{4}-PRO$/.test(normalized)) {
    return jsonResp({ ok: false, code: 'INVALID_CODE', error: MSG_INVALID_CODE }, 400, hdrs);
  }
  if (!deviceId || !publicKeySpki) {
    return jsonResp({ ok: false, code: 'INVALID_DEVICE_PROOF', error: 'Valid device identity proof is required.' }, 400, hdrs);
  }

  const codeHash = await sha256Hex(normalized);
  if (memRedemptionLocks.has(codeHash)) {
    return jsonResp({ ok: false, code: 'CODE_ALREADY_USED', error: MSG_ALREADY_USED }, 409, hdrs);
  }
  memRedemptionLocks.add(codeHash);

  try {
    const rec = await loadPromo(env, codeHash);
    if (!rec || rec.createdBy !== (env?.ADMIN_UID || ADMIN_FIREBASE_UID) || rec.isRevoked) {
      return jsonResp({ ok: false, code: 'INVALID_CODE', error: MSG_INVALID_CODE }, 403, hdrs);
    }
    if (rec.assignedToUid !== user.uid) {
      return jsonResp({ ok: false, code: 'WRONG_ACCOUNT', error: MSG_DIFFERENT_ACCOUNT }, 403, hdrs);
    }
    if (rec.isUsed) {
      return jsonResp({ ok: false, code: 'CODE_ALREADY_USED', error: MSG_ALREADY_USED }, 409, hdrs);
    }
    if (!Number.isInteger(rec.durationDays) || rec.durationDays < 1 || rec.durationDays > 730) {
      return jsonResp({ ok: false, code: 'INVALID_DURATION', error: 'Invalid activation duration.' }, 400, hdrs);
    }

    const curUser = await loadUserPro(env, user.uid);
    if (curUser.boundDeviceId && curUser.boundDeviceId !== deviceId) {
      return jsonResp({ ok: false, code: 'WRONG_DEVICE', error: MSG_WRONG_DEVICE }, 403, hdrs);
    }

    const nowMs = Date.now();
    const curExpMs = Number(curUser.proExpiryMs || 0);
    const newExpiryMs = Math.max(curExpMs, nowMs) + rec.durationDays * 24 * 60 * 60 * 1000;

    rec.isUsed = true;
    rec.usedByUid = user.uid;
    rec.usedOnDeviceId = deviceId;
    rec.usedAt = new Date(nowMs).toISOString();
    await savePromo(env, codeHash, rec);

    await saveUserPro(env, user.uid, {
      ...curUser,
      uid: user.uid,
      isPro: true,
      isPremium: false,
      proExpiryMs: newExpiryMs,
      proExpiry: new Date(newExpiryMs).toISOString(),
      boundDeviceId: deviceId,
      boundDeviceModel: deviceModel,
      boundDevicePublicKey: publicKeySpki,
      activatedCode: rec.codePreview,
      deviceRegisteredAt: curUser.deviceRegisteredAt || new Date(nowMs).toISOString(),
      lastDeviceVerificationAt: new Date(nowMs).toISOString()
    });

    let receiptPayload = null;
    let activationConfirmation = null;
    let emailDelivery = null;
    const effectiveAmount = rec.isComplimentary ? 0 : Number(rec.amountInr || PRO_PRICE_INR);
    const effectiveTxId = String(rec.transactionId || '').trim() || `TXN-PRO-${nowMs}-${codeHash.slice(0, 8).toUpperCase()}`;
    const shouldIssuePaidReceipt = !rec.isComplimentary && rec.paymentVerified !== false && effectiveAmount > 0;
    if (shouldIssuePaidReceipt) {
      const rOut = await issueOfficialPaymentReceipt(env, {
        uid: user.uid,
        studentName: String(body.studentName || user.name || 'Registered Student').trim(),
        registeredEmail: String(user.email || body.registeredEmail || '').trim(),
        transactionId: effectiveTxId,
        paymentMethod: rec.paymentMethod || 'UPI',
        amountInr: effectiveAmount,
        paymentStatus: 'VERIFIED',
        validityDays: rec.durationDays,
        activatedAtMs: nowMs,
        proExpiryMs: newExpiryMs,
        policyAccepted: Boolean(body.policyAccepted),
        policyVersion: String(body.policyVersion || rec.policyVersion || REFUND_POLICY_VERSION),
        policyAcceptedAtMs: Number(body.policyAcceptedAtMs || nowMs)
      });
      if (rOut.ok && rOut.isPaidReceipt) {
        receiptPayload = rOut.receipt;
        emailDelivery = {
          status: rOut.receipt?.emailDeliveryStatus || 'PENDING',
          error: rOut.receipt?.emailDeliveryError || ''
        };
      }
    } else {
      activationConfirmation = 'Pro access activated (complimentary or non-paid code — no PAID payment receipt generated).';
    }

    await appendAudit(env, {
      action: 'REDEEM_PROMO_CODE',
      adminUid: user.uid,
      targetUid: user.uid,
      result: 'OK',
      receiptNumber: receiptPayload?.receiptNumber || '',
      createdAt: new Date(nowMs).toISOString()
    });
    return jsonResp({
      ok: true,
      isPro: true,
      proExpiry: new Date(newExpiryMs).toISOString(),
      message: MSG_ACTIVATED,
      receipt: receiptPayload,
      receiptDownloadPath: receiptPayload ? `/api/receipts/${encodeURIComponent(receiptPayload.receiptNumber)}/pdf` : null,
      emailDelivery,
      activationConfirmation
    }, 200, hdrs);
  } finally {
    memRedemptionLocks.delete(codeHash);
  }
}

export async function handleAuthorizeInteractiveSheet(req, user, env, hdrs) {
  const body = await req.json().catch(() => ({}));
  const isAdmin = isAuthorizedAdmin(user, env);
  const u = await loadUserPro(env, user.uid);
  const deviceId = String(body.deviceId || '').trim();
  const deviceAuthorized = Boolean(deviceId && u.boundDeviceId && u.boundDeviceId === deviceId);

  const decision = evaluateContentAccessPolicy({
    contentFormat: body.contentFormat || 'INTERACTIVE_SHEET',
    sourceType: body.sourceType || '',
    platform: body.platform || 'android',
    isPro: Boolean(u.isPro),
    proExpiryMs: Number(u.proExpiryMs || 0),
    deviceAuthorized,
    isAdmin
  });

  if (!decision.allowed) {
    return jsonResp({ ok: false, ...decision }, 403, hdrs);
  }
  return jsonResp({ ok: true, authorized: true, ...decision, questionId: String(body.questionId || '') }, 200, hdrs);
}

export async function handleAdminResetStudentDevice(req, user, env, hdrs) {
  if (!isAuthorizedAdmin(user, env)) return jsonResp({ ok: false, code: 'ADMIN_FORBIDDEN' }, 403, hdrs);
  const body = await req.json().catch(() => ({}));
  const targetUid = String(body.uid || '').trim();
  if (!targetUid || body.confirmed !== true) {
    return jsonResp({ ok: false, error: 'Target UID and explicit confirmation are required.' }, 400, hdrs);
  }
  const cur = await loadUserPro(env, targetUid);
  await saveUserPro(env, targetUid, { ...cur, boundDeviceId: '', boundDeviceModel: '', boundDevicePublicKey: null });
  await appendAudit(env, { action: 'RESET_STUDENT_DEVICE', adminUid: user.uid, targetUid, result: 'OK', createdAt: new Date().toISOString() });
  return jsonResp({ ok: true, uid: targetUid }, 200, hdrs);
}

export async function handleAdminRevokeStudentPro(req, user, env, hdrs) {
  if (!isAuthorizedAdmin(user, env)) return jsonResp({ ok: false, code: 'ADMIN_FORBIDDEN' }, 403, hdrs);
  const body = await req.json().catch(() => ({}));
  const targetUid = String(body.uid || '').trim();
  if (!targetUid || body.confirmed !== true) {
    return jsonResp({ ok: false, error: 'Target UID and explicit confirmation are required.' }, 400, hdrs);
  }
  const cur = await loadUserPro(env, targetUid);
  await saveUserPro(env, targetUid, {
    ...cur,
    isPro: false,
    isPremium: false,
    proExpiryMs: 0,
    proExpiry: null,
    boundDeviceId: '',
    boundDeviceModel: '',
    boundDevicePublicKey: null,
    activatedCode: ''
  });
  await appendAudit(env, { action: 'REVOKE_STUDENT_PRO', adminUid: user.uid, targetUid, result: 'OK', createdAt: new Date().toISOString() });
  return jsonResp({ ok: true, uid: targetUid }, 200, hdrs);
}

export async function handleAdminLegacyMigration(req, user, env, hdrs) {
  if (!isAuthorizedAdmin(user, env)) return jsonResp({ ok: false, code: 'ADMIN_FORBIDDEN' }, 403, hdrs);
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || 'scan').toLowerCase();
  const cutoffMs = body.cutoffIso ? Date.parse(body.cutoffIso) : Number.MAX_SAFE_INTEGER;

  const entries = [];
  if (hasKv(env)) {
    const idx = (await kvGetJson(env, 'pro_user_index')) || [];
    for (const uid of idx) {
      const u = await loadUserPro(env, uid);
      if (u && u.uid) entries.push([uid, u]);
    }
  } else {
    for (const pair of memUsers.entries()) entries.push(pair);
  }

  const targets = [];
  let legacyPro = 0;
  let legacyPrem = 0;
  for (const [uid, u] of entries) {
    const regMs = u.deviceRegisteredAt ? Date.parse(u.deviceRegisteredAt) : 0;
    if (u.activatedCode && regMs > cutoffMs) continue;
    if (u.isPro || u.isPremium) {
      if (u.isPro) legacyPro++;
      if (u.isPremium) legacyPrem++;
      targets.push([uid, u]);
    }
  }

  if (action === 'scan') {
    return jsonResp({ ok: true, totalUniqueUsers: targets.length, legacyIsProCount: legacyPro, legacyIsPremiumCount: legacyPrem }, 200, hdrs);
  }
  if (String(body.confirmText || '').trim() !== 'RESET') {
    return jsonResp({ ok: false, code: 'CONFIRMATION_REQUIRED', error: 'You must manually type RESET to execute legacy Pro migration.' }, 400, hdrs);
  }

  for (const [uid, cur] of targets) {
    await saveUserPro(env, uid, {
      ...cur,
      isPro: false,
      isPremium: false,
      proExpiryMs: 0,
      proExpiry: null,
      boundDeviceId: '',
      boundDeviceModel: '',
      boundDevicePublicKey: null,
      activatedCode: '',
      legacyResetAt: new Date().toISOString()
    });
  }
  const mig = { migrationId: `mig_${Date.now()}`, adminUid: user.uid, scannedCount: targets.length, updatedCount: targets.length, failedCount: 0, status: 'COMPLETED' };
  memMigrations.push(mig);
  await appendAudit(env, { action: 'LEGACY_PRO_RESET_MIGRATION', adminUid: user.uid, targetUid: 'BATCH', result: 'OK', createdAt: new Date().toISOString() });
  return jsonResp({ ok: true, ...mig }, 200, hdrs);
}

export function __proTestHelpers() {
  return {
    reset() {
      memUsers.clear();
      memPromoCodes.clear();
      memAuditLogs.length = 0;
      memMigrations.length = 0;
      memRedemptionLocks.clear();
    },
    seedUser(uid, data) { memUsers.set(uid, { uid, ...data }); },
    seedPromoRaw(codeHash, rec) { memPromoCodes.set(codeHash, rec); },
    getUser(uid) { return memUsers.get(uid); },
    getAuditLogs() { return memAuditLogs; }
  };
}
