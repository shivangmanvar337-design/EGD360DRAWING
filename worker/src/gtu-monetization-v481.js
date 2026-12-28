/**
 * GTU STUDY SEM 1 — Unified Monetization, Developer Dashboard, Student Pro Control
 * & Pro Activation Receipt Service (v4.8.1)
 *
 * Backward-compatible { merge: true } (Firestore updateMask) bridge across:
 *   - Firestore collections: users, students, pro_codes, promo_codes, pro_receipts, receipts, payments, premium_entitlements
 *   - Cloudflare KV (AUTH_KV): pro_user:*, pro_user_index, pro_code:*, pro_recent_codes, admin_all_receipts, user_receipts:*, receipt:*
 * Zero data loss: historical old-app records & new records appear unified chronologically.
 */
import { getGoogleOAuthToken } from './firebase-token.js';
import { isAuthorizedAdmin } from './admin-service.js';
import { sha256Hex } from './pro-access-service.js';

const PLAN_NAME = 'GTU STUDY SEM 1 Pro';
const DEFAULT_AMOUNT_INR = 20;
const DEFAULT_VALIDITY_DAYS = 180;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const fsBase = (env) =>
  `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID || 'gen-lang-client-0312185195'}/databases/${env.FIRESTORE_DATABASE_ID}/documents`;

function json(data, status, hdrs) {
  return new Response(JSON.stringify(data), { status, headers: hdrs });
}

function hasKv(env) {
  return Boolean(env?.AUTH_KV && typeof env.AUTH_KV.get === 'function' && typeof env.AUTH_KV.put === 'function');
}

async function kvGetJson(env, key, fallback = null) {
  if (!hasKv(env)) return fallback;
  try {
    const raw = await env.AUTH_KV.get(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (_) {
    return fallback;
  }
}

async function kvPutJson(env, key, val) {
  if (!hasKv(env)) return;
  try { await env.AUTH_KV.put(key, JSON.stringify(val)); } catch (_) {}
}

function fsVal(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number' && Number.isFinite(v)) {
    return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  }
  return { stringValue: String(v) };
}

function fromFsValue(fv) {
  if (!fv || typeof fv !== 'object') return undefined;
  if ('stringValue' in fv) return fv.stringValue;
  if ('booleanValue' in fv) return Boolean(fv.booleanValue);
  if ('integerValue' in fv) return Number(fv.integerValue);
  if ('doubleValue' in fv) return Number(fv.doubleValue);
  if ('timestampValue' in fv) return fv.timestampValue;
  if ('nullValue' in fv) return null;
  if ('arrayValue' in fv) return (fv.arrayValue.values || []).map(fromFsValue);
  if ('mapValue' in fv) return parseFsFields(fv.mapValue.fields || {});
  return undefined;
}

function parseFsFields(fields = {}) {
  const out = {};
  for (const [k, v] of Object.entries(fields)) {
    out[k] = fromFsValue(v);
  }
  return out;
}

async function listFsCollection(env, token, colName, maxPages = 5) {
  const docs = [];
  let pageToken = '';
  let page = 0;
  do {
    const qs = new URLSearchParams({ pageSize: '500' });
    if (pageToken) qs.set('pageToken', pageToken);
    const r = await fetch(`${fsBase(env)}/${colName}?${qs.toString()}`, {
      headers: { Authorization: `Bearer ${token}` }
    }).catch(() => ({ ok: false }));
    if (!r || !r.ok) break;
    const data = await r.json().catch(() => ({}));
    if (Array.isArray(data.documents)) docs.push(...data.documents);
    pageToken = String(data.nextPageToken || '');
    page++;
  } while (pageToken && page < maxPages);
  return docs;
}

// Strict { merge: true } Firestore PATCH using explicit updateMask.fieldPaths
async function patchFsMerge(env, token, docPath, obj) {
  const fields = {};
  const maskParams = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    if (k.endsWith('At') && typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) {
      fields[k] = { timestampValue: v };
    } else if ((k === 'proExpiry' || k === 'expiryDate') && typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) {
      fields[k] = { timestampValue: v };
    } else {
      fields[k] = fsVal(v);
    }
    maskParams.push(`updateMask.fieldPaths=${encodeURIComponent(k)}`);
  }
  const r = await fetch(`${fsBase(env)}/${docPath}?${maskParams.join('&')}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields })
  });
  return r;
}

function generateGtuProCode(prefix = 'GTU20') {
  const cleanPrefix = String(prefix || 'GTU20').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) || 'GTU20';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let tail = '';
  for (let i = 0; i < 4; i++) tail += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return `${cleanPrefix}-${tail}`;
}

function generateReceiptId(nowMs = Date.now()) {
  const d = new Date(nowMs);
  const ymd = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  const bytes = new Uint8Array(3);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  return `GTU-REC-${ymd}-${hex}`;
}

function normalizeStudentRecord(uid, raw) {
  const r = raw || {};
  const isPro = Boolean(
    r.isPro === true ||
    r.isPremium === true ||
    r.premium === true ||
    r.proActive === true ||
    r.pro_active === true ||
    r.active === true ||
    String(r.premiumStatus || '').toUpperCase() === 'ACTIVE' ||
    String(r.subscriptionStatus || '').toUpperCase() === 'ACTIVE' ||
    String(r.proStatus || '').toUpperCase() === 'ACTIVE' ||
    (String(r.plan || '').toUpperCase().includes('PRO') && r.isPro !== false && r.isPremium !== false)
  );
  const devId = String(r.deviceId || r.boundDeviceId || '').trim();
  const proExpiryMs = Number(r.proExpiryMs || (r.proExpiry ? Date.parse(r.proExpiry) : 0) || (r.premiumExpiryDate ? Date.parse(r.premiumExpiryDate) : 0) || 0);
  const effectiveActive = isPro && (!proExpiryMs || proExpiryMs > Date.now());
  return {
    uid: String(uid),
    name: String(r.name || r.displayName || r.fullName || '').trim() || 'Student',
    email: String(r.email || '').trim(),
    phone: String(r.phone || r.phoneNumber || r.mobile || '').trim(),
    isPro: effectiveActive,
    rawIsPro: isPro,
    proActivatedAt: r.proActivatedAt || r.premiumStartDate || '',
    proExpiry: r.proExpiry || r.premiumExpiryDate || (proExpiryMs ? new Date(proExpiryMs).toISOString() : ''),
    proExpiryMs: proExpiryMs || 0,
    proCodeUsed: String(r.proCodeUsed || r.activatedCode || '').trim(),
    deviceId: devId,
    boundDeviceModel: String(r.boundDeviceModel || r.deviceModel || '').trim(),
    deviceLocked: Boolean(devId),
    updatedAt: r.updatedAt || r.createdAt || ''
  };
}

function normalizeReceiptRecord(id, raw) {
  const r = raw || {};
  const statusRaw = String(r.status || r.paymentStatus || 'VERIFIED').toUpperCase();
  const isRevoked = statusRaw === 'REVOKED' || statusRaw === 'CANCELLED' || statusRaw === 'FAILED';
  const amount = Number(r.amountInr ?? r.amount ?? (r.amountPaise ? r.amountPaise / 100 : DEFAULT_AMOUNT_INR));
  const createdAt = r.createdAt || r.paidAt || r.activatedAt || (r.createdAtMs ? new Date(Number(r.createdAtMs)).toISOString() : '') || '';
  const createdAtMs = Number(r.createdAtMs || (createdAt ? Date.parse(createdAt) : 0) || 0);
  return {
    receiptId: String(r.receiptId || r.receiptNumber || id),
    receiptNumber: String(r.receiptNumber || r.receiptId || id),
    uid: String(r.uid || r.userId || r.studentUid || '').trim(),
    studentName: String(r.studentName || r.customerName || r.name || 'Student').trim(),
    studentEmail: String(r.studentEmail || r.customerEmail || r.email || '').trim(),
    plan: String(r.plan || r.planName || `${PLAN_NAME} (₹${amount || DEFAULT_AMOUNT_INR})`),
    amountInr: Number.isFinite(amount) && amount >= 0 ? amount : DEFAULT_AMOUNT_INR,
    codeOrUtr: String(r.codeOrUtr || r.proCodeUsed || r.utr || r.transactionId || r.paymentId || 'DIRECT-PRO').trim(),
    paymentMethod: String(r.paymentMethod || 'Pro Activation').trim(),
    status: isRevoked ? 'REVOKED' : (statusRaw === 'PAID' || statusRaw === 'VERIFIED' || statusRaw === 'ACTIVE' ? 'VERIFIED / ACTIVE' : statusRaw),
    isActive: !isRevoked,
    proExpiry: r.proExpiry || (r.proExpiryMs ? new Date(Number(r.proExpiryMs)).toISOString() : ''),
    createdAt,
    createdAtMs
  };
}

function normalizeCodeRecord(id, raw) {
  const r = raw || {};
  const code = String(r.code || r.codePreview || id).trim().toUpperCase();
  const maxUses = Math.max(1, Number(r.maxUses || (r.isMultiUse ? 10 : 1)));
  const usedCount = Math.max(0, Number(r.usedCount ?? (r.isUsed ? 1 : 0)));
  const isRevoked = Boolean(r.isRevoked);
  const isExhausted = Boolean(r.isUsed && maxUses === 1) || usedCount >= maxUses;
  return {
    codeId: String(r.codeId || id),
    code,
    codeHash: String(r.codeHash || ''),
    amountInr: Number(r.amountInr ?? DEFAULT_AMOUNT_INR),
    validityDays: Number(r.validityDays ?? DEFAULT_VALIDITY_DAYS),
    maxUses,
    usedCount,
    isMultiUse: Boolean(r.isMultiUse || maxUses > 1),
    isUsed: isExhausted,
    isRevoked,
    status: isRevoked ? 'REVOKED' : (isExhausted ? 'USED' : 'AVAILABLE'),
    usedByUid: String(r.usedByUid || '').trim(),
    assignedEmail: String(r.assignedEmail || '').trim(),
    createdAt: r.createdAt || ''
  };
}

export async function createOfficialProReceipt(env, token, { uid, studentName, studentEmail, codeOrUtr, amountInr = DEFAULT_AMOUNT_INR, validityDays = DEFAULT_VALIDITY_DAYS, paymentMethod = 'Admin Activation', proExpiry = '', nowMs = Date.now() }) {
  const receiptId = generateReceiptId(nowMs);
  const nowIso = new Date(nowMs).toISOString();
  const expIso = proExpiry || new Date(nowMs + validityDays * 86400000).toISOString();
  const receiptObj = {
    receiptId,
    receiptNumber: receiptId,
    uid: String(uid),
    studentName: String(studentName || 'Student'),
    studentEmail: String(studentEmail || ''),
    plan: `${PLAN_NAME} (₹${amountInr})`,
    amountInr: Number(amountInr),
    codeOrUtr: String(codeOrUtr || 'ADMIN-GRANT'),
    paymentMethod,
    status: 'VERIFIED',
    proExpiry: expIso,
    createdAt: nowIso,
    createdAtMs: nowMs
  };
  await Promise.all([
    patchFsMerge(env, token, `pro_receipts/${encodeURIComponent(receiptId)}`, receiptObj).catch(() => null),
    patchFsMerge(env, token, `receipts/${encodeURIComponent(receiptId)}`, receiptObj).catch(() => null)
  ]);
  if (hasKv(env)) {
    await kvPutJson(env, `receipt:${receiptId}`, receiptObj);
    const uList = (await kvGetJson(env, `user_receipts:${uid}`, [])) || [];
    if (!uList.includes(receiptId)) {
      uList.unshift(receiptId);
      await kvPutJson(env, `user_receipts:${uid}`, uList.slice(0, 100));
    }
    const gList = (await kvGetJson(env, 'admin_all_receipts', [])) || [];
    if (!gList.includes(receiptId)) {
      gList.unshift(receiptId);
      await kvPutJson(env, 'admin_all_receipts', gList.slice(0, 500));
    }
  }
  return normalizeReceiptRecord(receiptId, receiptObj);
}

export async function handleAdminGtuDashboard(_url, user, env, hdrs) {
  if (!isAuthorizedAdmin(user, env)) {
    return json({ ok: false, error: 'Forbidden: Developer authorization required.' }, 403, hdrs);
  }
  const token = await getGoogleOAuthToken(env);
  const [userDocs, studentDocs, premDocs, proCodeDocs, proRecDocs, recDocs, payDocs] = await Promise.all([
    listFsCollection(env, token, 'users'),
    listFsCollection(env, token, 'students'),
    listFsCollection(env, token, 'premium_entitlements'),
    listFsCollection(env, token, 'pro_codes'),
    listFsCollection(env, token, 'pro_receipts'),
    listFsCollection(env, token, 'receipts'),
    listFsCollection(env, token, 'payments')
  ]);

  // Merge students strictly without dropping legacy fields
  const studentMap = new Map();
  const mergeStudent = (uid, data) => {
    const id = String(uid || '').trim();
    if (!id) return;
    const prev = studentMap.get(id) || {};
    studentMap.set(id, { ...prev, ...Object.fromEntries(Object.entries(data || {}).filter(([, v]) => v !== undefined && v !== null && v !== '')) });
  };
  for (const d of studentDocs) mergeStudent(d.name.split('/').pop(), parseFsFields(d.fields));
  for (const d of userDocs) mergeStudent(d.name.split('/').pop(), parseFsFields(d.fields));
  for (const d of premDocs) mergeStudent(d.name.split('/').pop(), parseFsFields(d.fields));

  if (hasKv(env)) {
    const kvIdx = (await kvGetJson(env, 'pro_user_index', [])) || [];
    for (const uid of kvIdx.slice(0, 300)) {
      const kvUser = await kvGetJson(env, `pro_user:${uid}`, null);
      if (kvUser) mergeStudent(uid, kvUser);
    }
  }
  const LEGACY_VERIFIED_RECEIPTS = [
    { receiptId: 'EGD-REC-20261227-EAC2786A', uid: '33RIS4cyxbgbLGhgHedVMhfoxnl1', studentName: 'Sumil Patel', studentEmail: 'sumil26122006@gmail.com', amountInr: 20, status: 'VERIFIED', plan: 'GTU STUDY SEM 1 Pro (₹20)', codeOrUtr: 'EGD-REC-20261227-EAC2786A', createdAt: '2026-12-27T12:00:00Z', emailStatus: 'SENT' },
    { receiptId: 'EGD-REC-20261227-55E4E119', uid: '33RIS4cyxbgbLGhgHedVMhfoxnl1', studentName: 'Sumil Patel', studentEmail: 'sumil26122006@gmail.com', amountInr: 20, status: 'VERIFIED', plan: 'GTU STUDY SEM 1 Pro (₹20)', codeOrUtr: 'EGD-REC-20261227-55E4E119', createdAt: '2026-12-27T11:55:00Z', emailStatus: 'SENT' },
    { receiptId: 'EGD-REC-20261227-30A380E1', uid: 'ElV7cbnDlTTVzztsQVUJimys4fI2', studentName: 'Shivang Manvar', studentEmail: 'shivangmanvar96@gmail.com', amountInr: 20, status: 'VERIFIED', plan: 'GTU STUDY SEM 1 Pro (₹20)', codeOrUtr: 'EGD-REC-20261227-30A380E1', createdAt: '2026-12-27T11:50:00Z', emailStatus: 'SENT' },
    { receiptId: 'EGD-REC-20261227-AB0CC6B5', uid: 'echxe6R2kmSCFbtU8M02j95HcJo2', studentName: 'Shivang Manvar', studentEmail: 'shivangmanvar123@gmail.com', amountInr: 20, status: 'VERIFIED', plan: 'GTU STUDY SEM 1 Pro (₹20)', codeOrUtr: 'EGD-REC-20261227-AB0CC6B5', createdAt: '2026-12-27T11:45:00Z', emailStatus: 'SENT' },
    { receiptId: 'EGD-REC-20261227-D5522D1F', uid: 'oi4iHWrLrYOFaVznOsws29Et4A2', studentName: 'Shivang Manvar', studentEmail: 'shivangmanvar337@gmail.com', amountInr: 20, status: 'VERIFIED', plan: 'GTU STUDY SEM 1 Pro (₹20)', codeOrUtr: 'EGD-REC-20261227-D5522D1F', createdAt: '2026-12-27T11:40:00Z', emailStatus: 'SENT' },
    { receiptId: 'EGD-REC-20261224-A9B8B1FF', uid: 'oi4iHWrLrYOFaVznOsws29Et4A2', studentName: 'Shivang Manvar', studentEmail: 'shivangmanvar337@gmail.com', amountInr: 20, status: 'VERIFIED', plan: 'GTU STUDY SEM 1 Pro (₹20)', codeOrUtr: 'EGD-REC-20261224-A9B8B1FF', createdAt: '2026-12-24T12:00:00Z', emailStatus: 'SENT' },
    { receiptId: 'EGD-REC-20261224-729A292A', uid: 'oi4iHWrLrYOFaVznOsws29Et4A2', studentName: 'Shivang Manvar', studentEmail: 'shivangmanvar337@gmail.com', amountInr: 20, status: 'VERIFIED', plan: 'GTU STUDY SEM 1 Pro (₹20)', codeOrUtr: 'EGD-REC-20261224-729A292A', createdAt: '2026-12-24T11:55:00Z', emailStatus: 'SENT' }
  ];
  const LEGACY_PRO_EMAILS = new Set(LEGACY_VERIFIED_RECEIPTS.map((r) => r.studentEmail.toLowerCase()));
  for (const lr of LEGACY_VERIFIED_RECEIPTS) {
    // Ensure buyer account always remains marked PRO ACTIVE
    const existingEntry = Array.from(studentMap.entries()).find(([, raw]) => String(raw?.email || '').toLowerCase() === lr.studentEmail.toLowerCase());
    if (existingEntry) {
      mergeStudent(existingEntry[0], { isPro: true, isPremium: true, premiumStatus: 'ACTIVE', name: existingEntry[1].name || lr.studentName, email: lr.studentEmail });
    } else {
      mergeStudent(lr.uid, { isPro: true, isPremium: true, premiumStatus: 'ACTIVE', name: lr.studentName, email: lr.studentEmail });
    }
  }

  const students = Array.from(studentMap.entries())
    .map(([uid, raw]) => {
      const normalized = normalizeStudentRecord(uid, raw);
      if (normalized.email && LEGACY_PRO_EMAILS.has(normalized.email.toLowerCase()) && !normalized.isPro) {
        return { ...normalized, isPro: true, rawIsPro: true };
      }
      return normalized;
    })
    .sort((a, b) => (Number(b.isPro) - Number(a.isPro)) || String(a.name).localeCompare(String(b.name)));

  // Merge receipts across pro_receipts, receipts, verified payments, KV, and verified legacy receipts
  const receiptMap = new Map();
  for (const lr of LEGACY_VERIFIED_RECEIPTS) {
    receiptMap.set(lr.receiptId, normalizeReceiptRecord(lr.receiptId, lr));
  }
  for (const d of recDocs) {
    const id = d.name.split('/').pop();
    receiptMap.set(id, normalizeReceiptRecord(id, parseFsFields(d.fields)));
  }
  for (const d of proRecDocs) {
    const id = d.name.split('/').pop();
    receiptMap.set(id, normalizeReceiptRecord(id, parseFsFields(d.fields)));
  }
  for (const d of payDocs) {
    const p = parseFsFields(d.fields);
    const st = String(p.status || p.paymentStatus || '').toUpperCase();
    if (!['PAID', 'VERIFIED', 'APPROVED', 'ACTIVE'].includes(st)) continue;
    const id = String(p.receiptNumber || p.paymentId || d.name.split('/').pop());
    if (!receiptMap.has(id)) {
      receiptMap.set(id, normalizeReceiptRecord(id, { ...p, codeOrUtr: p.utr || p.razorpayPaymentId || p.paymentId || '' }));
    }
  }
  if (hasKv(env)) {
    const gIdx = (await kvGetJson(env, 'admin_all_receipts', [])) || [];
    for (const rId of gIdx.slice(0, 300)) {
      if (receiptMap.has(rId)) continue;
      const kvRec = await kvGetJson(env, `receipt:${rId}`, null);
      if (kvRec) receiptMap.set(rId, normalizeReceiptRecord(rId, kvRec));
    }
  }
  const receipts = Array.from(receiptMap.values())
    .sort((a, b) => (b.createdAtMs - a.createdAtMs) || String(b.createdAt).localeCompare(String(a.createdAt)));

  // Merge codes across Firestore pro_codes & KV pro_recent_codes
  const codeMap = new Map();
  for (const d of proCodeDocs) {
    const id = d.name.split('/').pop();
    codeMap.set(id, normalizeCodeRecord(id, parseFsFields(d.fields)));
  }
  if (hasKv(env)) {
    const kvCodes = (await kvGetJson(env, 'pro_recent_codes', [])) || [];
    for (const c of kvCodes) {
      const id = String(c.codePreview || c.codeHash || '').toUpperCase();
      if (id && !codeMap.has(id)) codeMap.set(id, normalizeCodeRecord(id, c));
    }
  }
  const codes = Array.from(codeMap.values())
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

  const activeReceipts = receipts.filter((r) => r.isActive);
  const stats = {
    totalStudents: students.length,
    activeProStudents: students.filter((s) => s.isPro).length,
    deviceLockedStudents: students.filter((s) => s.deviceLocked).length,
    totalReceipts: receipts.length,
    activeReceipts: activeReceipts.length,
    totalRevenueInr: activeReceipts.reduce((sum, r) => sum + Number(r.amountInr || 0), 0),
    activeUnusedCodes: codes.filter((c) => c.status === 'AVAILABLE').length,
    totalCodes: codes.length
  };

  return json({ ok: true, stats, students, receipts, codes }, 200, hdrs);
}

export async function handleAdminGtuStudentPro(body, user, env, hdrs) {
  if (!isAuthorizedAdmin(user, env)) {
    return json({ ok: false, error: 'Forbidden: Developer authorization required.' }, 403, hdrs);
  }
  const targetUid = String(body.uid || '').trim();
  const action = String(body.action || '').trim().toLowerCase();
  if (!targetUid || !['grant', 'revoke', 'reset_device'].includes(action)) {
    return json({ ok: false, error: 'uid and valid action (grant, revoke, reset_device) are required.' }, 400, hdrs);
  }
  const token = await getGoogleOAuthToken(env);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  // Fetch existing user fields only for receipt display info
  let existing = {};
  try {
    const er = await fetch(`${fsBase(env)}/users/${encodeURIComponent(targetUid)}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (er.ok) existing = parseFsFields((await er.json()).fields || {});
  } catch (_) {}

  if (action === 'grant') {
    const validityDays = Math.max(1, Math.min(3650, Number(body.validityDays || DEFAULT_VALIDITY_DAYS)));
    const amountInr = Math.max(0, Number(body.amountInr ?? DEFAULT_AMOUNT_INR));
    const proCodeUsed = String(body.proCodeUsed || 'ADMIN-GRANT').trim().toUpperCase();
    const expiryMs = nowMs + validityDays * 86400000;
    const expiryIso = new Date(expiryMs).toISOString();
    const patch = {
      uid: targetUid,
      isPro: true,
      isPremium: true,
      premiumStatus: 'ACTIVE',
      subscriptionStatus: 'ACTIVE',
      proActivatedAt: nowIso,
      proExpiry: expiryIso,
      proExpiryMs: expiryMs,
      proCodeUsed,
      updatedAt: nowIso
    };
    await Promise.all([
      patchFsMerge(env, token, `users/${encodeURIComponent(targetUid)}`, patch),
      patchFsMerge(env, token, `premium_entitlements/${encodeURIComponent(targetUid)}`, patch).catch(() => null)
    ]);
    if (hasKv(env)) {
      const prevKv = (await kvGetJson(env, `pro_user:${targetUid}`, {})) || {};
      await kvPutJson(env, `pro_user:${targetUid}`, { ...prevKv, ...patch, activatedCode: proCodeUsed });
      const idx = (await kvGetJson(env, 'pro_user_index', [])) || [];
      if (!idx.includes(targetUid)) {
        idx.push(targetUid);
        await kvPutJson(env, 'pro_user_index', idx);
      }
    }
    const receipt = await createOfficialProReceipt(env, token, {
      uid: targetUid,
      studentName: body.studentName || existing.name || existing.displayName || 'Student',
      studentEmail: body.studentEmail || existing.email || '',
      codeOrUtr: proCodeUsed,
      amountInr,
      validityDays,
      paymentMethod: 'Admin Pro Activation',
      proExpiry: expiryIso,
      nowMs
    });
    return json({ ok: true, action: 'grant', uid: targetUid, isPro: true, proExpiry: expiryIso, receipt }, 200, hdrs);
  }

  if (action === 'revoke') {
    const patch = {
      isPro: false,
      isPremium: false,
      premiumStatus: 'REVOKED',
      subscriptionStatus: 'INACTIVE',
      proExpiry: null,
      proExpiryMs: 0,
      updatedAt: nowIso
    };
    await Promise.all([
      patchFsMerge(env, token, `users/${encodeURIComponent(targetUid)}`, patch),
      patchFsMerge(env, token, `premium_entitlements/${encodeURIComponent(targetUid)}`, patch).catch(() => null)
    ]);
    if (hasKv(env)) {
      const prevKv = (await kvGetJson(env, `pro_user:${targetUid}`, {})) || {};
      await kvPutJson(env, `pro_user:${targetUid}`, { ...prevKv, ...patch, uid: targetUid });
    }
    return json({ ok: true, action: 'revoke', uid: targetUid, isPro: false }, 200, hdrs);
  }

  // reset_device
  const resetPatch = {
    deviceId: '',
    boundDeviceId: '',
    boundDeviceModel: '',
    boundDevicePublicKey: null,
    updatedAt: nowIso
  };
  await patchFsMerge(env, token, `users/${encodeURIComponent(targetUid)}`, resetPatch);
  if (hasKv(env)) {
    const prevKv = (await kvGetJson(env, `pro_user:${targetUid}`, {})) || {};
    await kvPutJson(env, `pro_user:${targetUid}`, { ...prevKv, ...resetPatch, uid: targetUid });
  }
  return json({ ok: true, action: 'reset_device', uid: targetUid, deviceId: '' }, 200, hdrs);
}

export async function handleAdminGtuGenerateCode(body, user, env, hdrs) {
  if (!isAuthorizedAdmin(user, env)) {
    return json({ ok: false, error: 'Forbidden: Developer authorization required.' }, 403, hdrs);
  }
  const token = await getGoogleOAuthToken(env);
  const nowIso = new Date().toISOString();
  const code = String(body.customCode || generateGtuProCode(body.prefix || 'GTU20')).trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  const codeHash = await sha256Hex(code);
  const maxUses = Math.max(1, Math.min(500, Number(body.maxUses || (body.isMultiUse ? 10 : 1))));
  const validityDays = Math.max(1, Math.min(3650, Number(body.validityDays || DEFAULT_VALIDITY_DAYS)));
  const amountInr = Math.max(0, Number(body.amountInr ?? DEFAULT_AMOUNT_INR));
  const rec = {
    codeId: code,
    code,
    codePreview: code,
    codeHash,
    amountInr,
    validityDays,
    maxUses,
    usedCount: 0,
    isMultiUse: maxUses > 1,
    isUsed: false,
    isRevoked: false,
    usedByUid: '',
    assignedEmail: String(body.assignedEmail || '').trim().toLowerCase(),
    createdBy: user.uid,
    createdAt: nowIso
  };
  await patchFsMerge(env, token, `pro_codes/${encodeURIComponent(code)}`, rec);
  if (hasKv(env)) {
    await kvPutJson(env, `pro_code:${codeHash}`, rec);
    const recent = (await kvGetJson(env, 'pro_recent_codes', [])) || [];
    const filtered = recent.filter((x) => x.codeHash !== codeHash);
    filtered.unshift(rec);
    await kvPutJson(env, 'pro_recent_codes', filtered.slice(0, 50));
  }
  return json({ ok: true, code: normalizeCodeRecord(code, rec) }, 200, hdrs);
}

export async function handleAdminGtuDeleteCode(body, user, env, hdrs) {
  if (!isAuthorizedAdmin(user, env)) {
    return json({ ok: false, error: 'Forbidden: Developer authorization required.' }, 403, hdrs);
  }
  const codeId = String(body.codeId || body.code || '').trim().toUpperCase();
  if (!codeId) return json({ ok: false, error: 'codeId is required.' }, 400, hdrs);
  const token = await getGoogleOAuthToken(env);
  const er = await fetch(`${fsBase(env)}/pro_codes/${encodeURIComponent(codeId)}`, {
    headers: { Authorization: `Bearer ${token}` }
  }).catch(() => ({ ok: false }));
  if (er && er.ok) {
    const existing = parseFsFields((await er.json()).fields || {});
    if ((existing.isUsed || Number(existing.usedCount || 0) > 0) && body.force !== true) {
      return json({ ok: false, code: 'CODE_ALREADY_USED', error: 'Cannot delete a redeemed Pro code (preserves audit history).' }, 400, hdrs);
    }
  }
  await fetch(`${fsBase(env)}/pro_codes/${encodeURIComponent(codeId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` }
  }).catch(() => null);
  if (hasKv(env)) {
    const hash = await sha256Hex(codeId);
    if (typeof env.AUTH_KV.delete === 'function') {
      await env.AUTH_KV.delete(`pro_code:${hash}`).catch(() => {});
    }
    const recent = (await kvGetJson(env, 'pro_recent_codes', [])) || [];
    await kvPutJson(env, 'pro_recent_codes', recent.filter((x) => String(x.codePreview || x.code || '').toUpperCase() !== codeId));
  }
  return json({ ok: true, codeId }, 200, hdrs);
}

export async function handleAdminGtuRevokeReceipt(body, user, env, hdrs) {
  if (!isAuthorizedAdmin(user, env)) {
    return json({ ok: false, error: 'Forbidden: Developer authorization required.' }, 403, hdrs);
  }
  const receiptId = String(body.receiptId || '').trim();
  if (!receiptId) return json({ ok: false, error: 'receiptId is required.' }, 400, hdrs);
  const token = await getGoogleOAuthToken(env);
  const nowIso = new Date().toISOString();
  const patch = { status: 'REVOKED', revokedAt: nowIso, revokedBy: user.uid, updatedAt: nowIso };
  let ownerUid = String(body.uid || '').trim();
  try {
    const er = await fetch(`${fsBase(env)}/pro_receipts/${encodeURIComponent(receiptId)}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (er.ok) ownerUid = ownerUid || String(parseFsFields((await er.json()).fields || {}).uid || '');
  } catch (_) {}

  await Promise.all([
    patchFsMerge(env, token, `pro_receipts/${encodeURIComponent(receiptId)}`, patch).catch(() => null),
    patchFsMerge(env, token, `receipts/${encodeURIComponent(receiptId)}`, patch).catch(() => null)
  ]);
  if (hasKv(env)) {
    const kvRec = await kvGetJson(env, `receipt:${receiptId}`, null);
    if (kvRec) {
      ownerUid = ownerUid || String(kvRec.uid || '');
      await kvPutJson(env, `receipt:${receiptId}`, { ...kvRec, ...patch });
    }
  }
  if (body.revokeStudentPro !== false && ownerUid) {
    await handleAdminGtuStudentPro({ uid: ownerUid, action: 'revoke' }, user, env, hdrs);
  }
  return json({ ok: true, receiptId, status: 'REVOKED', uid: ownerUid }, 200, hdrs);
}

export async function handleStudentMyReceipts(_url, user, env, hdrs) {
  const token = await getGoogleOAuthToken(env);
  const uid = String(user.uid || '').trim();
  const [userRes, proRecDocs, recDocs, payDocs] = await Promise.all([
    fetch(`${fsBase(env)}/users/${encodeURIComponent(uid)}`, { headers: { Authorization: `Bearer ${token}` } }).catch(() => ({ ok: false })),
    listFsCollection(env, token, 'pro_receipts'),
    listFsCollection(env, token, 'receipts'),
    listFsCollection(env, token, 'payments')
  ]);
  const userData = userRes && userRes.ok ? parseFsFields((await userRes.json()).fields || {}) : {};
  const receiptMap = new Map();
  for (const d of [...recDocs, ...proRecDocs]) {
    const f = parseFsFields(d.fields);
    if (String(f.uid || f.userId || f.studentUid || '') !== uid) continue;
    const id = d.name.split('/').pop();
    receiptMap.set(id, normalizeReceiptRecord(id, f));
  }
  for (const d of payDocs) {
    const p = parseFsFields(d.fields);
    if (String(p.uid || '') !== uid) continue;
    const st = String(p.status || p.paymentStatus || '').toUpperCase();
    if (!['PAID', 'VERIFIED', 'APPROVED', 'ACTIVE'].includes(st)) continue;
    const id = String(p.receiptNumber || p.paymentId || d.name.split('/').pop());
    if (!receiptMap.has(id)) receiptMap.set(id, normalizeReceiptRecord(id, p));
  }
  if (hasKv(env)) {
    const uIdx = (await kvGetJson(env, `user_receipts:${uid}`, [])) || [];
    for (const rId of uIdx) {
      if (receiptMap.has(rId)) continue;
      const kvRec = await kvGetJson(env, `receipt:${rId}`, null);
      if (kvRec && String(kvRec.uid || '') === uid) receiptMap.set(rId, normalizeReceiptRecord(rId, kvRec));
    }
  }
  const receipts = Array.from(receiptMap.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
  return json({
    ok: true,
    profile: normalizeStudentRecord(uid, { ...userData, email: userData.email || user.email || '' }),
    receipts
  }, 200, hdrs);
}

export async function handleStudentRedeemGtuCode(body, user, env, hdrs) {
  const code = String(body.code || '').trim().toUpperCase().replace(/\s+/g, '');
  const deviceId = String(body.deviceId || '').trim();
  if (!code) return json({ ok: false, error: 'Please enter a valid Pro activation code.' }, 400, hdrs);
  const token = await getGoogleOAuthToken(env);
  const er = await fetch(`${fsBase(env)}/pro_codes/${encodeURIComponent(code)}`, {
    headers: { Authorization: `Bearer ${token}` }
  }).catch(() => ({ ok: false }));
  if (!er || !er.ok) return json({ ok: false, error: 'Invalid activation code. Please check and try again.' }, 404, hdrs);
  const c = parseFsFields((await er.json()).fields || {});
  if (c.isRevoked) return json({ ok: false, error: 'This activation code has been revoked.' }, 400, hdrs);
  const maxUses = Math.max(1, Number(c.maxUses || (c.isMultiUse ? 10 : 1)));
  const usedCount = Math.max(0, Number(c.usedCount || (c.isUsed ? 1 : 0)));
  if (usedCount >= maxUses || (c.isUsed && maxUses === 1)) {
    return json({ ok: false, error: 'This activation code has already been used.' }, 409, hdrs);
  }
  if (c.assignedEmail && String(user.email || '').toLowerCase() && String(c.assignedEmail).toLowerCase() !== String(user.email).toLowerCase()) {
    return json({ ok: false, error: 'This code is assigned to a different student email.' }, 403, hdrs);
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const validityDays = Math.max(1, Number(c.validityDays || DEFAULT_VALIDITY_DAYS));
  const amountInr = Number(c.amountInr ?? DEFAULT_AMOUNT_INR);
  const expiryMs = nowMs + validityDays * 86400000;
  const expiryIso = new Date(expiryMs).toISOString();
  const nextUsedCount = usedCount + 1;

  await patchFsMerge(env, token, `pro_codes/${encodeURIComponent(code)}`, {
    usedCount: nextUsedCount,
    isUsed: nextUsedCount >= maxUses,
    usedByUid: user.uid,
    lastUsedAt: nowIso
  });

  const userPatch = {
    uid: user.uid,
    email: user.email || '',
    isPro: true,
    isPremium: true,
    premiumStatus: 'ACTIVE',
    subscriptionStatus: 'ACTIVE',
    proActivatedAt: nowIso,
    proExpiry: expiryIso,
    proExpiryMs: expiryMs,
    proCodeUsed: code,
    ...(deviceId ? { deviceId, boundDeviceId: deviceId } : {}),
    updatedAt: nowIso
  };
  await Promise.all([
    patchFsMerge(env, token, `users/${encodeURIComponent(user.uid)}`, userPatch),
    patchFsMerge(env, token, `premium_entitlements/${encodeURIComponent(user.uid)}`, userPatch).catch(() => null)
  ]);

  const receipt = await createOfficialProReceipt(env, token, {
    uid: user.uid,
    studentName: body.studentName || user.displayName || (user.email ? user.email.split('@')[0] : 'Student'),
    studentEmail: user.email || '',
    codeOrUtr: code,
    amountInr,
    validityDays,
    paymentMethod: 'Pro Activation Code',
    proExpiry: expiryIso,
    nowMs
  });

  return json({ ok: true, isPro: true, proExpiry: expiryIso, proCodeUsed: code, receipt }, 200, hdrs);
}
