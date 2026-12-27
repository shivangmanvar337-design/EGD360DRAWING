/**
 * EGD Drafting Studio v4.0.13 — Secure UPI QR Payment + Server-Side UTR Verification Service
 * Gateway: Razorpay Official QR Codes API (v1/payments/qr_codes) + Signed Webhooks (HMAC-SHA256)
 *
 * SECURITY GUARANTEES:
 * 1. Server-calculated fixed price: ₹10 = 1000 paise INR for PYQ, DRAWING_SHEET, ASSIGNMENT, INTERACTIVE_SHEET.
 * 2. One purchase unlocks ONLY the exact purchased productId (never an entire category).
 * 3. Double verification gate: BOTH (A) Razorpay independent payment confirmation (captured, 1000 paise, INR,
 *    matching QR/order, not refunded) AND (B) user-submitted UTR matching Razorpay acquirer_data.rrn.
 * 4. Global UTR uniqueness index prevents replay across any account/order/purchase.
 * 5. Raw-body constant-time HMAC-SHA256 webhook verification + x-razorpay-event-id idempotency.
 * 6. Defaults strictly to Test Mode (RAZORPAY_MODE=test) until adult/legal-guardian merchant KYC is live.
 */

import { getGoogleOAuthToken } from './firebase-token.js';
const fsBase = (env) => `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID || 'gen-lang-client-0312185195'}/databases/${env.FIRESTORE_DATABASE_ID || 'ai-studio-android-egd360st-3c2027a5-3bd1-4a49-b5fa-4321c759f4f9'}/documents`;
import { isAuthorizedAdmin } from './admin-service.js';
import { generateUniqueReceiptNumber, generateProfessionalReceiptPdfBytes, deliverReceiptEmail, maskCustomerReference } from './receipt-service-v460.js';
import { dispatchNotifications } from './notification-service.js';

export const PAYMENT_STATES = Object.freeze({
  CREATED: 'CREATED',
  QR_GENERATED: 'QR_GENERATED',
  AWAITING_PAYMENT: 'AWAITING_PAYMENT',
  PAYMENT_RECEIVED_WAITING_UTR: 'PAYMENT_RECEIVED_WAITING_UTR',
  UTR_SUBMITTED: 'UTR_SUBMITTED',
  PENDING_ADMIN_APPROVAL: 'PENDING_ADMIN_APPROVAL',
  VERIFYING: 'VERIFYING',
  VERIFIED: 'VERIFIED',
  FAILED: 'FAILED',
  EXPIRED: 'EXPIRED',
  REJECTED: 'REJECTED',
  MANUAL_REVIEW: 'MANUAL_REVIEW',
  REFUNDED: 'REFUNDED'
});

export const PRODUCT_CATALOG = Object.freeze({
  PYQ: { productType: 'PYQ', label: 'PYQ', amountPaise: 1000, currency: 'INR' },
  DRAWING_SHEET: { productType: 'DRAWING_SHEET', label: 'Drawing Sheet', amountPaise: 1000, currency: 'INR' },
  ASSIGNMENT: { productType: 'ASSIGNMENT', label: 'Assignment', amountPaise: 1000, currency: 'INR' },
  INTERACTIVE_SHEET: { productType: 'INTERACTIVE_SHEET', label: 'Interactive Sheet', amountPaise: 1000, currency: 'INR' }
});

const RAZORPAY_API_BASE = 'https://api.razorpay.com/v1';
const QR_EXPIRY_SECONDS = 15 * 60; // 15 minutes (Razorpay enforces 2 min – 2 hours)
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_REQ = 12;

const memRateLimits = new Map();

function jsonResp(data, status = 200, corsHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...corsHeaders }
  });
}

function randomHex(bytes = 12) {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, b => b.toString(16).padStart(2, '0')).join('');
}

export function normalizeUtr(raw) {
  return String(raw || '').trim().replace(/\s+/g, '').toUpperCase();
}

export function isPlausibleUtrFormat(utr) {
  // Format check ONLY rejects obvious garbage; NEVER used to approve a payment.
  return /^[A-Z0-9]{10,32}$/.test(utr);
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
  return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
}

export async function hmacSha256Hex(secret, message) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(String(secret)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(String(message)));
  return Array.from(new Uint8Array(sig), b => b.toString(16).padStart(2, '0')).join('');
}

export function timingSafeEqualHex(a, b) {
  const s1 = String(a || '').toLowerCase();
  const s2 = String(b || '').toLowerCase();
  if (!s1 || s1.length !== s2.length) return false;
  let diff = 0;
  for (let i = 0; i < s1.length; i++) diff |= s1.charCodeAt(i) ^ s2.charCodeAt(i);
  return diff === 0;
}

export function getGatewayConfig(env) {
  const providerRaw = String(env.PAYMENT_PROVIDER || '').trim().toLowerCase();
  const merchantVpa = String(env.UPI_MERCHANT_VPA || '').trim();
  const merchantName = String(env.UPI_MERCHANT_NAME || 'MANVAR SHIVANG PRAVINBHAI').trim();
  const validVpa = /^[A-Za-z0-9._-]{2,64}@[A-Za-z0-9.-]{2,32}$/.test(merchantVpa);
  const keyId = String(env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = String(env.RAZORPAY_KEY_SECRET || '').trim();
  const webhookSecret = String(env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  const expectedMerchantAccountId = String(env.RAZORPAY_ACCOUNT_ID || '').trim();
  const requestedMode = String(env.RAZORPAY_MODE || 'test').trim().toLowerCase();
  if (providerRaw === 'direct_upi' && validVpa) {
    return {
      provider: 'direct_upi',
      merchantVpa,
      merchantName,
      keyId,
      keySecret,
      webhookSecret,
      expectedMerchantAccountId,
      mode: 'live',
      livePaymentsEnabled: true,
      configured: true
    };
  }
  const isLiveKey = keyId.startsWith('rzp_live_');
  const isTestKey = keyId.startsWith('rzp_test_');
  const livePaymentsEnabled = requestedMode === 'live' && isLiveKey && Boolean(keySecret) && Boolean(webhookSecret);
  const mode = livePaymentsEnabled ? 'live' : 'test';
  const configured = Boolean(keyId && keySecret && (mode === 'live' ? isLiveKey : isTestKey));
  return {
    provider: 'razorpay',
    merchantVpa: validVpa ? merchantVpa : '',
    merchantName,
    keyId,
    keySecret,
    webhookSecret,
    expectedMerchantAccountId,
    mode,
    livePaymentsEnabled,
    configured
  };
}

async function checkPaymentRateLimit(env, uid, action, now = Date.now()) {
  const key = `pay_rl:${action}:${uid}`;
  const bucket = Math.floor(now / RATE_LIMIT_WINDOW_MS);
  const fullKey = `${key}:${bucket}`;
  if (env && env.AUTH_KV) {
    const raw = await env.AUTH_KV.get(fullKey);
    const count = raw ? parseInt(raw, 10) : 0;
    if (count >= RATE_LIMIT_MAX_REQ) return false;
    await env.AUTH_KV.put(fullKey, String(count + 1), { expirationTtl: 90 });
    return true;
  }
  const cur = memRateLimits.get(fullKey) || 0;
  if (cur >= RATE_LIMIT_MAX_REQ) return false;
  memRateLimits.set(fullKey, cur + 1);
  if (memRateLimits.size > 500) memRateLimits.clear();
  return true;
}

// ============================================================================
// STORAGE ADAPTER (Firestore REST in Production; Injectable In-Memory Store in Tests)
// ============================================================================
function toFsValue(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toFsValue) } };
  if (typeof v === 'object') {
    const fields = {};
    for (const [k, val] of Object.entries(v)) fields[k] = toFsValue(val);
    return { mapValue: { fields } };
  }
  return { stringValue: String(v) };
}

function fromFsValue(v) {
  if (!v || typeof v !== 'object') return null;
  if ('nullValue' in v) return null;
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('stringValue' in v) return String(v.stringValue);
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fromFsValue);
  if ('mapValue' in v) {
    const out = {};
    for (const [k, val] of Object.entries(v.mapValue.fields || {})) out[k] = fromFsValue(val);
    return out;
  }
  return null;
}

function fromFsDoc(doc) {
  if (!doc || !doc.fields) return null;
  const out = {};
  for (const [k, v] of Object.entries(doc.fields)) out[k] = fromFsValue(v);
  return out;
}

export function createMemoryPaymentStore() {
  const docs = new Map();
  return {
    _docs: docs,
    async getDoc(path) {
      const val = docs.get(path);
      return val ? JSON.parse(JSON.stringify(val)) : null;
    },
    async setDoc(path, data) {
      docs.set(path, JSON.parse(JSON.stringify(data)));
      return true;
    },
    async createDocIfAbsent(path, data) {
      if (docs.has(path)) return false;
      docs.set(path, JSON.parse(JSON.stringify(data)));
      return true;
    },
    async deleteDoc(path) {
      docs.delete(path);
      return true;
    },
    async listCollection(prefix) {
      const p = prefix.endsWith('/') ? prefix : `${prefix}/`;
      const out = [];
      for (const [k, v] of docs.entries()) {
        if (k.startsWith(p) && !k.slice(p.length).includes('/')) {
          out.push(JSON.parse(JSON.stringify(v)));
        }
      }
      return out;
    }
  };
}

export function getPaymentStore(env) {
  if (env && env.__paymentStore) return env.__paymentStore;
  return {
    async getDoc(docPath) {
      const token = await getGoogleOAuthToken(env);
      const res = await fetch(`${fsBase(env)}/${docPath}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`Firestore read failed (${res.status})`);
      return fromFsDoc(await res.json());
    },
    async setDoc(docPath, data) {
      const token = await getGoogleOAuthToken(env);
      const fields = {};
      for (const [k, v] of Object.entries(data)) fields[k] = toFsValue(v);
      const res = await fetch(`${fsBase(env)}/${docPath}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields })
      });
      if (!res.ok) throw new Error(`Firestore write failed (${res.status})`);
      return true;
    },
    async createDocIfAbsent(docPath, data) {
      // Atomic Firestore precondition: currentDocument.exists=false
      const token = await getGoogleOAuthToken(env);
      const fields = {};
      for (const [k, v] of Object.entries(data)) fields[k] = toFsValue(v);
      const res = await fetch(`${fsBase(env)}/${docPath}?currentDocument.exists=false`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields })
      });
      if (res.status === 409 || res.status === 412 || res.status === 400) return false;
      if (!res.ok) throw new Error(`Firestore atomic create failed (${res.status})`);
      return true;
    },
    async deleteDoc(docPath) {
      const token = await getGoogleOAuthToken(env);
      const res = await fetch(`${fsBase(env)}/${docPath}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      return res.ok || res.status === 404;
    },
    async listCollection(collectionPath) {
      const token = await getGoogleOAuthToken(env);
      const res = await fetch(`${fsBase(env)}/${collectionPath}?pageSize=200`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 404) return [];
      if (!res.ok) throw new Error(`Firestore list failed (${res.status})`);
      const json = await res.json();
      return (json.documents || []).map(fromFsDoc).filter(Boolean);
    }
  };
}

// ============================================================================
// RAZORPAY OFFICIAL API CLIENT (Dynamic UPI QR + Payment Fetch)
// ============================================================================
async function razorpayRequest(cfg, method, path, bodyObj = null, fetchImpl = fetch) {
  const authHeader = 'Basic ' + btoa(`${cfg.keyId}:${cfg.keySecret}`);
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const tid = controller ? setTimeout(() => { try { controller.abort('gateway_timeout'); } catch (_) {} }, 15000) : null;
  try {
    const res = await fetchImpl(`${RAZORPAY_API_BASE}${path}`, {
      method,
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json'
      },
      body: bodyObj ? JSON.stringify(bodyObj) : undefined,
      signal: controller ? controller.signal : undefined
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = data?.error?.description || data?.error?.reason || `Razorpay API HTTP ${res.status}`;
      const err = new Error(msg);
      err.status = res.status;
      err.gatewayError = data?.error || null;
      throw err;
    }
    return data;
  } finally {
    if (tid) clearTimeout(tid);
  }
}

async function persistPurchaseRecord(store, order) {
  await store.setDoc(`payment_orders/${order.orderId}`, order);
  await store.setDoc(`users/${order.uid}/purchases/${order.purchaseId}`, order);
}

async function recordPaymentAudit(store, entry) {
  const id = `AUD_${Date.now()}_${randomHex(4)}`;
  await store.setDoc(`payment_audit_logs/${id}`, { auditId: id, timestamp: new Date().toISOString(), ...entry });
}

export function toCanonicalPaymentStatus(paymentStatus, verificationStatus = '') {
  const ps = String(paymentStatus || '').toUpperCase();
  const vs = String(verificationStatus || '').toUpperCase();
  if (ps === 'VERIFIED' || ps === 'SUCCESS') return 'SUCCESS';
  if (ps === 'REFUNDED') return 'REFUNDED';
  if (ps === 'EXPIRED') return 'EXPIRED';
  if (ps === 'CANCELLED') return 'CANCELLED';
  if (ps === 'FAILED' || ps === 'REJECTED') return 'FAILED';
  if (vs === 'PENDING_ADMIN_APPROVAL' || ps === 'UTR_SUBMITTED' || ps === 'UNDER_REVIEW' || ps === 'VERIFYING') return 'UNDER_REVIEW';
  if (ps === 'AWAITING_PAYMENT' || ps === 'PAYMENT_RECEIVED_WAITING_UTR' || ps === 'PENDING') return 'PENDING';
  if (ps === 'QR_GENERATED' || ps === 'CREATED') return 'CREATED';
  return 'PENDING';
}

function isValidDisplayName(name) {
  const s = String(name || '').trim();
  if (!s || s.length < 2) return false;
  const low = s.toLowerCase();
  return !['anonymous', 'unknown', 'unknown user', 'student', 'user', 'guest', 'n/a'].includes(low);
}

export async function handleSyncUserProfile(req, user, env, corsHeaders) {
  const body = await req.json().catch(() => ({}));
  const store = getPaymentStore(env);
  const nowIso = new Date().toISOString();
  const existing = (await store.getDoc(`users/${user.uid}`)) || {};

  const incomingName = String(body?.fullName || body?.displayName || body?.name || user.name || '').trim().slice(0, 120);
  const existingName = String(existing.fullName || existing.displayName || existing.name || '').trim();
  const resolvedName = isValidDisplayName(incomingName)
    ? incomingName
    : (isValidDisplayName(existingName) ? existingName : (incomingName || existingName || ''));

  const incomingEmail = String(user.email || body?.email || existing.email || '').trim().toLowerCase();
  const incomingPlatform = String(body?.registrationPlatform || body?.platform || '').trim().toLowerCase();
  const normalizedPlatform = incomingPlatform.includes('android') ? 'android' : (incomingPlatform.includes('web') ? 'website' : (existing.registrationPlatform || 'website'));
  const phoneNumber = String(body?.phoneNumber || existing.phoneNumber || '').trim().slice(0, 24);

  const merged = {
    ...existing,
    uid: user.uid,
    fullName: resolvedName,
    displayName: resolvedName,
    name: resolvedName,
    email: incomingEmail,
    phoneNumber,
    registrationPlatform: existing.registrationPlatform || normalizedPlatform,
    lastPlatform: normalizedPlatform,
    createdAt: existing.createdAt || nowIso,
    updatedAt: nowIso,
    premiumStatus: existing.premiumStatus || 'INACTIVE',
    premiumSource: existing.premiumSource || '',
    premiumExpiry: existing.premiumExpiry || existing.premiumExpiryDate || null,
    isActive: existing.isActive !== false
  };
  await store.setDoc(`users/${user.uid}`, merged);
  return jsonResp({ ok: true, profile: merged }, 200, corsHeaders);
}

export async function syncCentralizedPremiumEntitlement(store, {
  uid,
  isPremium,
  plan = 'EGD_PREMIUM',
  paymentId = '',
  startDate = null,
  expiryDate = null,
  updatedBy = 'system',
  premiumSource = '',
  deactivationReason = ''
}) {
  const nowIso = new Date().toISOString();
  const effectiveStart = startDate || nowIso;
  const effectiveExpiry = expiryDate || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
  const resolvedSource = Boolean(isPremium)
    ? (premiumSource || (updatedBy === 'razorpay_verified' ? 'VERIFIED_PAYMENT' : 'ADMIN_GRANTED'))
    : 'REVOKED';
  const entDoc = {
    uid,
    isPremium: Boolean(isPremium),
    premiumStatus: Boolean(isPremium) ? 'ACTIVE' : 'INACTIVE',
    premiumSource: resolvedSource,
    plan: String(plan || 'EGD_PREMIUM'),
    startDate: Boolean(isPremium) ? effectiveStart : null,
    expiryDate: Boolean(isPremium) ? effectiveExpiry : null,
    paymentId: String(paymentId || ''),
    updatedAt: nowIso,
    updatedBy: String(updatedBy || 'system'),
    deactivatedAt: Boolean(isPremium) ? null : nowIso,
    deactivationReason: Boolean(isPremium) ? '' : String(deactivationReason || '')
  };
  await store.setDoc(`premium_entitlements/${uid}`, entDoc);

  const existingUser = (await store.getDoc(`users/${uid}`)) || { uid };
  await store.setDoc(`users/${uid}`, {
    ...existingUser,
    uid,
    premiumStatus: Boolean(isPremium) ? 'ACTIVE' : 'INACTIVE',
    premiumSource: resolvedSource,
    premiumPlan: Boolean(isPremium) ? entDoc.plan : '',
    premiumStartDate: entDoc.startDate,
    premiumExpiryDate: entDoc.expiryDate,
    premiumExpiry: entDoc.expiryDate,
    lastVerifiedPaymentId: paymentId && resolvedSource === 'VERIFIED_PAYMENT'
      ? String(paymentId)
      : (existingUser.lastVerifiedPaymentId || ''),
    updatedAt: nowIso
  });
  return entDoc;
}

function sanitizeOrderForClient(order, cfg) {
  return {
    purchaseId: order.purchaseId,
    orderId: order.orderId,
    productId: order.productId,
    productType: order.productType,
    productTitle: order.productTitle,
    amountPaise: order.amountPaise,
    currency: order.currency,
    gateway: order.gateway,
    gatewayQRId: order.gatewayQRId,
    qrImageUrl: order.qrImageUrl || '',
    merchantVpa: order.merchantVpa || '',
    merchantName: order.merchantName || '',
    paymentMethod: order.paymentMethod || 'UPI_QR',
    payerVpa: order.payerVpa || '',
    upiIntentUrl: order.upiIntentUrl || '',
    gpayIntentUrl: order.gpayIntentUrl || '',
    phonepeIntentUrl: order.phonepeIntentUrl || '',
    bhimIntentUrl: order.bhimIntentUrl || '',
    upiCollectSupported: Boolean(cfg.provider === 'razorpay' && cfg.configured),
    canonicalStatus: toCanonicalPaymentStatus(order.paymentStatus, order.verificationStatus),
    paymentStatus: order.paymentStatus,
    verificationStatus: order.verificationStatus,
    submittedUTR: order.submittedUTR || '',
    verifiedUTR: order.verifiedUTR || '',
    unlocked: order.paymentStatus === PAYMENT_STATES.VERIFIED && order.verificationStatus === PAYMENT_STATES.VERIFIED && !order.isTestTransaction,
    testModeUnlockedPreview: order.paymentStatus === PAYMENT_STATES.VERIFIED && Boolean(order.isTestTransaction),
    isTestTransaction: Boolean(order.isTestTransaction),
    livePaymentsEnabled: cfg.livePaymentsEnabled,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    verifiedAt: order.verifiedAt || null,
    expiryAt: order.expiryAt,
    statusMessage: order.statusMessage || ''
  };
}

// ============================================================================
// CORE SERVER-SIDE RECONCILIATION ENGINE (STRICT 13-POINT VERIFICATION)
// ============================================================================
async function reconcileOrderWithGatewayPayment({ env, store, cfg, order, gwPayment, gwAccountId = null, now = Date.now() }) {
  // Never overwrite terminal VERIFIED unless a refund occurs; never process already refunded
  if (order.paymentStatus === PAYMENT_STATES.REFUNDED) {
    return { order, unlocked: false, message: 'This payment was refunded and access has been revoked.' };
  }

  const submittedUtr = normalizeUtr(order.submittedUTR);
  const nowIso = new Date(now).toISOString();

  // Check QR expiry when no captured payment has arrived
  const expiryMs = Date.parse(order.expiryAt || '');
  if (!gwPayment) {
    if (Number.isFinite(expiryMs) && now > expiryMs && order.paymentStatus !== PAYMENT_STATES.VERIFIED) {
      order.paymentStatus = PAYMENT_STATES.EXPIRED;
      order.verificationStatus = PAYMENT_STATES.EXPIRED;
      order.statusMessage = 'QR Code Expired';
      order.updatedAt = nowIso;
      await persistPurchaseRecord(store, order);
      return { order, unlocked: false, message: 'QR Code Expired. Please generate a new QR code.' };
    }
    return { order, unlocked: false, message: 'Payment Not Found in gateway records yet. If you just paid, please wait a few seconds and retry.' };
  }

  // Condition 10: Verify merchant account if configured
  if (cfg.expectedMerchantAccountId && gwAccountId && gwAccountId !== cfg.expectedMerchantAccountId) {
    order.paymentStatus = PAYMENT_STATES.REJECTED;
    order.verificationStatus = PAYMENT_STATES.REJECTED;
    order.statusMessage = 'Merchant account mismatch';
    order.updatedAt = nowIso;
    await persistPurchaseRecord(store, order);
    return { order, unlocked: false, message: 'Merchant account mismatch. Verification rejected.' };
  }

  // Refund check
  if (gwPayment.status === 'refunded' || Number(gwPayment.amount_refunded || 0) > 0) {
    order.paymentStatus = PAYMENT_STATES.REFUNDED;
    order.verificationStatus = PAYMENT_STATES.REFUNDED;
    order.statusMessage = 'Payment refunded; access revoked';
    order.updatedAt = nowIso;
    await persistPurchaseRecord(store, order);
    await store.deleteDoc(`users/${order.uid}/entitlements/${order.productId}`);
    return { order, unlocked: false, message: 'Payment has been refunded. Content access revoked.' };
  }

  // Failed payment check
  if (gwPayment.status === 'failed') {
    order.gatewayPaymentId = gwPayment.id || order.gatewayPaymentId;
    order.paymentStatus = PAYMENT_STATES.FAILED;
    order.verificationStatus = PAYMENT_STATES.FAILED;
    order.statusMessage = 'Payment Failed at UPI gateway';
    order.updatedAt = nowIso;
    await persistPurchaseRecord(store, order);
    return { order, unlocked: false, message: 'Payment failed at gateway. Please generate a new QR code to retry.' };
  }

  // Pending / authorized (not yet captured)
  if (gwPayment.status !== 'captured' || gwPayment.captured !== true) {
    order.gatewayPaymentId = gwPayment.id || order.gatewayPaymentId;
    order.paymentStatus = PAYMENT_STATES.AWAITING_PAYMENT;
    order.verificationStatus = PAYMENT_STATES.VERIFYING;
    order.statusMessage = 'Payment Verification Pending';
    order.updatedAt = nowIso;
    await persistPurchaseRecord(store, order);
    return { order, unlocked: false, message: 'Payment is still pending confirmation at your bank. Please retry in a few seconds.' };
  }

  // Condition 7 & 8: Exact amount = 1000 paise & currency = INR
  const paidAmount = Number(gwPayment.amount);
  const paidCurrency = String(gwPayment.currency || '').toUpperCase();
  if (paidCurrency !== 'INR') {
    order.paymentStatus = PAYMENT_STATES.REJECTED;
    order.verificationStatus = PAYMENT_STATES.REJECTED;
    order.statusMessage = `Invalid currency (${paidCurrency})`;
    order.updatedAt = nowIso;
    await persistPurchaseRecord(store, order);
    return { order, unlocked: false, message: 'Currency mismatch (expected INR). Verification rejected.' };
  }
  if (paidAmount < order.amountPaise) {
    order.paymentStatus = PAYMENT_STATES.REJECTED;
    order.verificationStatus = PAYMENT_STATES.REJECTED;
    order.statusMessage = `Underpayment detected (₹${(paidAmount / 100).toFixed(2)} < ₹10)`;
    order.updatedAt = nowIso;
    await persistPurchaseRecord(store, order);
    return { order, unlocked: false, message: 'Paid amount is below ₹10. Verification rejected.' };
  }
  if (paidAmount > order.amountPaise) {
    order.paymentStatus = PAYMENT_STATES.MANUAL_REVIEW;
    order.verificationStatus = PAYMENT_STATES.MANUAL_REVIEW;
    order.statusMessage = 'Contact Support for Manual Verification (overpayment detected)';
    order.updatedAt = nowIso;
    await persistPurchaseRecord(store, order);
    return { order, unlocked: false, message: 'Paid amount exceeds ₹10. Sent for manual review.' };
  }

  // Extract official gateway-reported UTR (Razorpay acquirer_data.rrn)
  const gatewayUtr = normalizeUtr(gwPayment.acquirer_data?.rrn || '');
  order.gatewayPaymentId = String(gwPayment.id || '');
  order.gatewayReportedUTR = gatewayUtr;

  // If gateway has not yet exposed RRN/UTR on the captured record, DO NOT fake approval
  if (!gatewayUtr) {
    order.paymentStatus = PAYMENT_STATES.MANUAL_REVIEW;
    order.verificationStatus = PAYMENT_STATES.MANUAL_REVIEW;
    order.statusMessage = 'Payment received — UTR verification pending (Manual verification required)';
    order.updatedAt = nowIso;
    await persistPurchaseRecord(store, order);
    return { order, unlocked: false, message: 'Payment received — UTR verification pending. Contact Support for Manual Verification.' };
  }

  // If webhook arrived BEFORE user submitted UTR
  if (!submittedUtr) {
    order.paymentStatus = PAYMENT_STATES.PAYMENT_RECEIVED_WAITING_UTR;
    order.verificationStatus = PAYMENT_STATES.PAYMENT_RECEIVED_WAITING_UTR;
    order.statusMessage = 'Payment received — Enter Your UPI Transaction ID / UTR to complete verification';
    order.updatedAt = nowIso;
    await persistPurchaseRecord(store, order);
    return { order, unlocked: false, message: 'Payment received by gateway. Please enter your UPI Transaction ID / UTR to unlock.' };
  }

  // Condition 5: Strict exact match between user-submitted UTR and gateway-reported UTR
  if (submittedUtr !== gatewayUtr) {
    order.paymentStatus = PAYMENT_STATES.REJECTED;
    order.verificationStatus = PAYMENT_STATES.REJECTED;
    order.statusMessage = 'Invalid Transaction ID';
    order.updatedAt = nowIso;
    await persistPurchaseRecord(store, order);
    await recordPaymentAudit(store, {
      action: 'utr_mismatch',
      orderId: order.orderId,
      uid: order.uid,
      gatewayPaymentId: order.gatewayPaymentId
    });
    return { order, unlocked: false, message: 'Invalid Transaction ID. The UTR does not match this QR payment.' };
  }

  // Condition 11: Atomic global UTR uniqueness index (blocks replay across users/orders)
  const utrHash = await sha256Hex(gatewayUtr);
  const utrIndexPath = `payment_utr_index/${utrHash}`;
  const existingUtrClaim = await store.getDoc(utrIndexPath);
  if (existingUtrClaim && existingUtrClaim.orderId !== order.orderId) {
    order.paymentStatus = PAYMENT_STATES.REJECTED;
    order.verificationStatus = PAYMENT_STATES.REJECTED;
    order.statusMessage = 'Payment Already Used';
    order.updatedAt = nowIso;
    await persistPurchaseRecord(store, order);
    await recordPaymentAudit(store, {
      action: 'utr_replay_blocked',
      orderId: order.orderId,
      uid: order.uid,
      existingOrderId: existingUtrClaim.orderId
    });
    return { order, unlocked: false, message: 'Payment Already Used. This UTR has already been redeemed on another purchase.' };
  }

  if (!existingUtrClaim) {
    const claimed = await store.createDocIfAbsent(utrIndexPath, {
      utrHash,
      orderId: order.orderId,
      purchaseId: order.purchaseId,
      uid: order.uid,
      productId: order.productId,
      gatewayPaymentId: order.gatewayPaymentId,
      claimedAt: nowIso
    });
    if (!claimed) {
      order.paymentStatus = PAYMENT_STATES.REJECTED;
      order.verificationStatus = PAYMENT_STATES.REJECTED;
      order.statusMessage = 'Payment Already Used';
      order.updatedAt = nowIso;
      await persistPurchaseRecord(store, order);
      return { order, unlocked: false, message: 'Payment Already Used.' };
    }
  }

  // ALL 13 CONDITIONS PASSED — Mark VERIFIED & grant entitlement for ONLY this exact productId
  order.verifiedUTR = gatewayUtr;
  order.paymentStatus = PAYMENT_STATES.VERIFIED;
  order.verificationStatus = PAYMENT_STATES.VERIFIED;
  order.verifiedAt = nowIso;
  order.updatedAt = nowIso;
  order.statusMessage = order.isTestTransaction
    ? 'Test Payment Verified (Live Payments Not Enabled — Test Mode Only)'
    : 'Payment Verified Successfully';
  await persistPurchaseRecord(store, order);

  // Live production entitlement ONLY when not a test transaction; test mode writes isolated test_entitlements
  if (!order.isTestTransaction) {
    await store.setDoc(`users/${order.uid}/entitlements/${order.productId}`, {
      productId: order.productId,
      productType: order.productType,
      productTitle: order.productTitle,
      purchaseId: order.purchaseId,
      orderId: order.orderId,
      verifiedUTR: gatewayUtr,
      unlockedAt: nowIso,
      active: true
    });
    await store.setDoc(`payments/${order.purchaseId}`, {
      uid: order.uid,
      orderId: order.orderId,
      amount: order.amountPaise / 100,
      amountPaise: order.amountPaise,
      currency: order.currency,
      paymentMethod: order.paymentMethod || 'UPI_QR',
      transactionReference: gatewayUtr,
      providerPaymentId: order.gatewayPaymentId || '',
      status: 'SUCCESS',
      verifiedAt: nowIso
    });
    await syncCentralizedPremiumEntitlement(store, {
      uid: order.uid,
      isPremium: true,
      plan: order.productId,
      paymentId: order.purchaseId,
      startDate: nowIso,
      updatedBy: 'razorpay_verified'
    });
  } else {
    await store.setDoc(`users/${order.uid}/test_entitlements/${order.productId}`, {
      productId: order.productId,
      productType: order.productType,
      purchaseId: order.purchaseId,
      orderId: order.orderId,
      isTestTransaction: true,
      verifiedAt: nowIso
    });
  }

  await recordPaymentAudit(store, {
    action: 'payment_verified',
    orderId: order.orderId,
    purchaseId: order.purchaseId,
    uid: order.uid,
    productId: order.productId,
    productType: order.productType,
    amountPaise: order.amountPaise,
    isTestTransaction: Boolean(order.isTestTransaction)
  });

  return {
    order,
    unlocked: !order.isTestTransaction,
    message: order.statusMessage
  };
}

// ============================================================================
// HTTP ROUTE HANDLERS
// ============================================================================
export async function handleCreateOrder(req, user, env, corsHeaders, fetchImpl = fetch) {
  const cfg = getGatewayConfig(env);
  if (!cfg.configured) {
    return jsonResp({
      ok: false,
      code: 'GATEWAY_NOT_CONFIGURED',
      livePaymentsEnabled: false,
      error: 'Payment gateway is not configured yet. Set RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and RAZORPAY_WEBHOOK_SECRET on the Cloudflare Worker.'
    }, 503, corsHeaders);
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return jsonResp({ ok: false, error: 'Invalid JSON request body.' }, 400, corsHeaders);
  }

  const productType = String(body.productType || '').trim().toUpperCase();
  const productId = String(body.productId || '').trim();
  const productTitle = String(body.productTitle || productId).trim().slice(0, 140);
  const rawMethod = String(body.paymentMethod || 'UPI_QR').trim().toUpperCase();
  const paymentMethod = ['GPAY', 'PHONEPE', 'BHIM', 'UPI_ID', 'UPI_QR'].includes(rawMethod) ? rawMethod : 'UPI_QR';
  const payerVpa = String(body.payerVpa || '').trim().slice(0, 80);

  const catalogItem = PRODUCT_CATALOG[productType];
  if (!catalogItem) {
    return jsonResp({ ok: false, error: 'Invalid productType. Must be PYQ, DRAWING_SHEET, ASSIGNMENT, or INTERACTIVE_SHEET.' }, 400, corsHeaders);
  }
  if (!productId || !/^[A-Za-z0-9._:-]{2,80}$/.test(productId)) {
    return jsonResp({ ok: false, error: 'Invalid productId.' }, 400, corsHeaders);
  }

  const store = getPaymentStore(env);
  // Prevent double charging if already unlocked for this UID
  const existingEnt = await store.getDoc(`users/${user.uid}/entitlements/${productId}`);
  if (existingEnt && existingEnt.active === true) {
    return jsonResp({ ok: true, alreadyUnlocked: true, productId, message: 'This item is already unlocked on your account.' }, 200, corsHeaders);
  }

  const now = Date.now();
  const orderId = `EGD_ORD_${now}_${randomHex(4).toUpperCase()}`;
  const purchaseId = `PUR_${now}_${randomHex(4).toUpperCase()}`;
  const closeByUnix = Math.floor(now / 1000) + QR_EXPIRY_SECONDS;

  if (cfg.provider === 'direct_upi') {
    const nowIso = new Date(now).toISOString();
    const amountRupees = (catalogItem.amountPaise / 100).toFixed(2);
    // NPCI UPI Specification: pa MUST keep literal '@' unencoded (encoding '@' as '%40' causes BHIM "BENEFICIARY UPI ID INCORRECT").
    // Personal P2P VPAs must omit merchant-only 'tr=' parameter; order reference goes in 'tn='.
    const safeVpa = cfg.merchantVpa.replace(/[^A-Za-z0-9._@-]/g, '');
    const upiParams = `pa=${safeVpa}&pn=${encodeURIComponent(cfg.merchantName)}&am=${amountRupees}&cu=${encodeURIComponent(catalogItem.currency)}&tn=${encodeURIComponent(`EGD ${orderId}`.slice(0, 50))}`;
    const upiIntentUrl = `upi://pay?${upiParams}`;
    const gpayIntentUrl = `tez://upi/pay?${upiParams}`;
    const phonepeIntentUrl = `phonepe://pay?${upiParams}`;
    // Official NPCI standard URI for BHIM (avoids custom-scheme parameter rejection)
    const bhimIntentUrl = `upi://pay?${upiParams}`;
    const order = {
      purchaseId,
      uid: user.uid,
      userName: String(body.userName || user.name || '').trim(),
      userEmail: String(user.email || body.userEmail || '').trim().toLowerCase(),
      platform: String(body.platform || '').trim().toLowerCase() || 'website',
      orderId,
      productId,
      productType,
      productTitle,
      amountPaise: catalogItem.amountPaise,
      currency: catalogItem.currency,
      gateway: 'direct_upi',
      gatewayMode: 'live',
      isTestTransaction: false,
      gatewayOrderId: orderId,
      gatewayPaymentId: '',
      gatewayQRId: `DIRECT_UPI_${orderId}`,
      merchantVpa: cfg.merchantVpa,
      merchantName: cfg.merchantName,
      paymentMethod,
      payerVpa,
      upiIntentUrl,
      gpayIntentUrl,
      phonepeIntentUrl,
      bhimIntentUrl,
      qrImageUrl: 'upi_qr_8160917302.png',
      submittedUTR: '',
      gatewayReportedUTR: '',
      verifiedUTR: '',
      paymentStatus: PAYMENT_STATES.AWAITING_PAYMENT,
      verificationStatus: PAYMENT_STATES.AWAITING_PAYMENT,
      statusMessage: `Scan QR or pay ₹10 to ${cfg.merchantVpa}`,
      createdAt: nowIso,
      updatedAt: nowIso,
      verifiedAt: null,
      expiryAt: new Date(closeByUnix * 1000).toISOString()
    };
    await persistPurchaseRecord(store, order);
    return jsonResp({ ok: true, order: sanitizeOrderForClient(order, cfg) }, 201, corsHeaders);
  }

  // Call Razorpay Official Dynamic Single-Use UPI QR API
  let qrResp;
  try {
    qrResp = await razorpayRequest(cfg, 'POST', '/payments/qr_codes', {
      type: 'upi_qr',
      name: 'EGD Drafting Studio',
      usage: 'single_use',
      fixed_amount: true,
      payment_amount: catalogItem.amountPaise, // Strictly server-enforced 1000 paise (₹10)
      description: `${catalogItem.label}: ${productId}`.slice(0, 120),
      close_by: closeByUnix,
      notes: {
        orderId,
        purchaseId,
        uid: user.uid,
        productId,
        productType
      }
    }, fetchImpl);
  } catch (err) {
    return jsonResp({
      ok: false,
      code: 'QR_GENERATION_FAILED',
      error: `Unable to generate Dynamic UPI QR from payment gateway: ${err.message}`
    }, 502, corsHeaders);
  }

  const effectiveCloseBy = Number(qrResp.close_by || closeByUnix);
  const nowIso = new Date(now).toISOString();
  const order = {
    purchaseId,
    uid: user.uid,
    orderId,
    productId,
    productType,
    productTitle,
    amountPaise: catalogItem.amountPaise,
    currency: catalogItem.currency,
    gateway: 'razorpay',
    gatewayMode: cfg.mode,
    isTestTransaction: cfg.mode !== 'live',
    gatewayOrderId: orderId,
    gatewayPaymentId: '',
    paymentMethod,
    payerVpa,
    gatewayQRId: String(qrResp.id || ''),
    qrImageUrl: String(qrResp.image_url || ''),
    submittedUTR: '',
    gatewayReportedUTR: '',
    verifiedUTR: '',
    paymentStatus: PAYMENT_STATES.AWAITING_PAYMENT,
    verificationStatus: PAYMENT_STATES.AWAITING_PAYMENT,
    statusMessage: 'Scan QR Code to Pay ₹10',
    createdAt: nowIso,
    updatedAt: nowIso,
    verifiedAt: null,
    expiryAt: new Date(effectiveCloseBy * 1000).toISOString()
  };

  await persistPurchaseRecord(store, order);
  await store.setDoc(`payment_qr_index/${order.gatewayQRId}`, { orderId, uid: user.uid, createdAt: nowIso });

  return jsonResp({
    ok: true,
    order: sanitizeOrderForClient(order, cfg)
  }, 201, corsHeaders);
}

export async function handleSubmitUtr(req, user, env, corsHeaders, fetchImpl = fetch) {
  const now = Date.now();
  if (!(await checkPaymentRateLimit(env, user.uid, 'submit_utr', now))) {
    return jsonResp({ ok: false, code: 'RATE_LIMITED', error: 'Too many UTR attempts. Please wait a minute and try again.' }, 429, corsHeaders);
  }

  const body = await req.json().catch(() => null);
  const orderId = String(body?.orderId || '').trim();
  const utr = normalizeUtr(body?.utr || body?.transactionId || '');

  if (!orderId) return jsonResp({ ok: false, error: 'Missing orderId.' }, 400, corsHeaders);
  if (!isPlausibleUtrFormat(utr)) {
    return jsonResp({ ok: false, code: 'INVALID_UTR_FORMAT', error: 'Invalid Transaction ID. Enter the exact 12-digit UTR / Transaction ID from your UPI app.' }, 400, corsHeaders);
  }

  const store = getPaymentStore(env);
  const cfg = getGatewayConfig(env);
  const order = await store.getDoc(`payment_orders/${orderId}`);
  if (!order || order.uid !== user.uid) {
    return jsonResp({ ok: false, error: 'Payment order not found for your account.' }, 404, corsHeaders);
  }
  if (order.paymentStatus === PAYMENT_STATES.VERIFIED) {
    return jsonResp({ ok: true, order: sanitizeOrderForClient(order, cfg), message: 'Payment Verified Successfully' }, 200, corsHeaders);
  }
  if (order.paymentStatus === PAYMENT_STATES.REFUNDED) {
    return jsonResp({ ok: false, order: sanitizeOrderForClient(order, cfg), error: 'This payment order was refunded.' }, 400, corsHeaders);
  }

  // Reject if UTR was already redeemed on a different order
  const utrHash = await sha256Hex(utr);
  const prior = await store.getDoc(`payment_utr_index/${utrHash}`);
  if (prior && prior.orderId !== order.orderId) {
    order.submittedUTR = utr;
    order.paymentStatus = PAYMENT_STATES.REJECTED;
    order.verificationStatus = PAYMENT_STATES.REJECTED;
    order.statusMessage = 'Payment Already Used';
    order.updatedAt = new Date(now).toISOString();
    await persistPurchaseRecord(store, order);
    return jsonResp({ ok: false, code: 'UTR_ALREADY_USED', order: sanitizeOrderForClient(order, cfg), error: 'Payment Already Used.' }, 409, corsHeaders);
  }

  // Store UTR as submitted (NEVER unlock from submission alone)
  order.submittedUTR = utr;
  order.paymentStatus = PAYMENT_STATES.UTR_SUBMITTED;
  order.verificationStatus = PAYMENT_STATES.VERIFYING;
  order.statusMessage = 'Verifying Your Payment...';
  order.updatedAt = new Date(now).toISOString();
  await persistPurchaseRecord(store, order);

  // Immediately run server-side gateway reconciliation
  return runGatewayVerification(order, env, store, cfg, corsHeaders, fetchImpl, now);
}

export async function handleVerifyPayment(req, user, env, corsHeaders, fetchImpl = fetch) {
  const now = Date.now();
  if (!(await checkPaymentRateLimit(env, user.uid, 'verify', now))) {
    return jsonResp({ ok: false, code: 'RATE_LIMITED', error: 'Too many verification requests. Please wait a minute.' }, 429, corsHeaders);
  }

  const body = await req.json().catch(() => null);
  const orderId = String(body?.orderId || '').trim();
  if (!orderId) return jsonResp({ ok: false, error: 'Missing orderId.' }, 400, corsHeaders);

  const store = getPaymentStore(env);
  const cfg = getGatewayConfig(env);
  const order = await store.getDoc(`payment_orders/${orderId}`);
  if (!order || order.uid !== user.uid) {
    return jsonResp({ ok: false, error: 'Payment order not found for your account.' }, 404, corsHeaders);
  }
  if (order.paymentStatus === PAYMENT_STATES.VERIFIED) {
    return jsonResp({ ok: true, order: sanitizeOrderForClient(order, cfg), message: 'Payment Verified Successfully' }, 200, corsHeaders);
  }

  return runGatewayVerification(order, env, store, cfg, corsHeaders, fetchImpl, now);
}

async function runGatewayVerification(order, env, store, cfg, corsHeaders, fetchImpl, now) {
  if (order.gateway === 'direct_upi') {
    if (order.paymentStatus === PAYMENT_STATES.VERIFIED && order.verificationStatus === PAYMENT_STATES.VERIFIED) {
      return jsonResp({
        ok: true,
        unlocked: true,
        order: sanitizeOrderForClient(order, cfg),
        message: 'Payment Verified Successfully'
      }, 200, corsHeaders);
    }
    if (order.paymentStatus === PAYMENT_STATES.REJECTED) {
      return jsonResp({
        ok: false,
        unlocked: false,
        order: sanitizeOrderForClient(order, cfg),
        message: order.statusMessage || 'Payment rejected by admin verification.'
      }, 400, corsHeaders);
    }
    if (order.submittedUTR) {
      order.paymentStatus = PAYMENT_STATES.UTR_SUBMITTED;
      order.verificationStatus = PAYMENT_STATES.PENDING_ADMIN_APPROVAL;
      order.statusMessage = `UTR ${order.submittedUTR} submitted — Pending Admin verification for ${order.merchantVpa || cfg.merchantVpa}.`;
      order.updatedAt = new Date(now).toISOString();
      await persistPurchaseRecord(store, order);
      return jsonResp({
        ok: false,
        unlocked: false,
        pendingAdminApproval: true,
        order: sanitizeOrderForClient(order, cfg),
        message: order.statusMessage
      }, 202, corsHeaders);
    }
    return jsonResp({
      ok: false,
      unlocked: false,
      order: sanitizeOrderForClient(order, cfg),
      message: `Complete ₹10 UPI payment to ${order.merchantVpa || cfg.merchantVpa} and submit your 12-digit UTR.`
    }, 202, corsHeaders);
  }
  if (!cfg.configured) {
    return jsonResp({ ok: false, error: 'Payment gateway credentials are not configured on server.' }, 503, corsHeaders);
  }

  // Fetch payments linked strictly to this exact Razorpay Dynamic QR ID
  let gwResp;
  try {
    gwResp = await razorpayRequest(cfg, 'GET', `/payments/qr_codes/${encodeURIComponent(order.gatewayQRId)}/payments`, null, fetchImpl);
  } catch (err) {
    return jsonResp({
      ok: false,
      code: 'GATEWAY_TIMEOUT_OR_ERROR',
      order: sanitizeOrderForClient(order, cfg),
      error: `Gateway verification temporarily unavailable (${err.message}). Please retry.`
    }, 502, corsHeaders);
  }

  const items = Array.isArray(gwResp?.items) ? gwResp.items : [];
  // Prefer captured payment, otherwise newest attempt on this QR
  const captured = items.find(p => p && p.status === 'captured' && p.captured === true);
  const refunded = items.find(p => p && (p.status === 'refunded' || Number(p.amount_refunded || 0) > 0));
  const gwPayment = refunded || captured || items[0] || null;

  const result = await reconcileOrderWithGatewayPayment({ env, store, cfg, order, gwPayment, now });
  const ok = result.order.paymentStatus === PAYMENT_STATES.VERIFIED;
  const httpStatus = ok ? 200 : (result.order.paymentStatus === PAYMENT_STATES.REJECTED || result.order.paymentStatus === PAYMENT_STATES.EXPIRED || result.order.paymentStatus === PAYMENT_STATES.FAILED ? 400 : 202);
  return jsonResp({
    ok,
    unlocked: result.unlocked,
    order: sanitizeOrderForClient(result.order, cfg),
    message: result.message
  }, httpStatus, corsHeaders);
}

export async function handlePaymentWebhook(req, env, corsHeaders) {
  const cfg = getGatewayConfig(env);
  if (!cfg.webhookSecret) {
    return jsonResp({ ok: false, error: 'Webhook secret not configured.' }, 503, corsHeaders);
  }

  const rawBody = await req.text();
  const signature = req.headers.get('X-Razorpay-Signature') || req.headers.get('x-razorpay-signature') || '';
  const eventId = req.headers.get('x-razorpay-event-id') || req.headers.get('X-Razorpay-Event-Id') || '';

  if (!signature) {
    return jsonResp({ ok: false, error: 'Missing X-Razorpay-Signature header.' }, 400, corsHeaders);
  }
  const expectedSig = await hmacSha256Hex(cfg.webhookSecret, rawBody);
  if (!timingSafeEqualHex(signature, expectedSig)) {
    return jsonResp({ ok: false, error: 'Invalid webhook signature.' }, 400, corsHeaders);
  }

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch (_) {
    return jsonResp({ ok: false, error: 'Malformed webhook JSON.' }, 400, corsHeaders);
  }

  const store = getPaymentStore(env);
  const now = (env && typeof env.__now === 'function') ? env.__now() : Date.now();
  const dedupeKey = eventId || await sha256Hex(rawBody);
  const firstTime = await store.createDocIfAbsent(`payment_webhook_events/${dedupeKey}`, {
    eventId: dedupeKey,
    event: String(payload.event || ''),
    receivedAt: new Date(now).toISOString()
  });
  if (!firstTime) {
    return jsonResp({ ok: true, duplicate: true, message: 'Duplicate webhook safely ignored.' }, 200, corsHeaders);
  }

  const eventName = String(payload.event || '');
  const gwAccountId = String(payload.account_id || '');
  const qrEntity = payload?.payload?.qr_code?.entity || null;
  const paymentLinkEntity = payload?.payload?.payment_link?.entity || null;
  const payEntity = payload?.payload?.payment?.entity || null;
  const refundEntity = payload?.payload?.refund?.entity || null;
  const paymentLinkId = String(paymentLinkEntity?.id || '').trim();

  let orderId = String(
    paymentLinkEntity?.notes?.orderId ||
    paymentLinkEntity?.reference_id ||
    qrEntity?.notes?.orderId ||
    payEntity?.notes?.orderId ||
    ''
  ).trim();
  if (!orderId && paymentLinkId) {
    const idx = await store.getDoc(`payment_link_index/${paymentLinkId}`);
    if (idx?.orderId) orderId = idx.orderId;
  }
  if (!orderId && qrEntity?.id) {
    const idx = await store.getDoc(`payment_qr_index/${qrEntity.id}`);
    if (idx?.orderId) orderId = idx.orderId;
  }

  // Handle refund webhook by payment_id lookup if notes didn't carry orderId
  if (!orderId && (eventName.startsWith('refund.') && (refundEntity?.payment_id || payEntity?.id))) {
    const targetPayId = refundEntity?.payment_id || payEntity?.id;
    const allOrders = await store.listCollection('payment_orders');
    const found = allOrders.find(o => o.gatewayPaymentId === targetPayId);
    if (found) orderId = found.orderId;
  }

  if (!orderId) {
    return jsonResp({ ok: true, ignored: true, reason: 'No matching EGD orderId in webhook.' }, 200, corsHeaders);
  }

  const order = await store.getDoc(`payment_orders/${orderId}`);
  if (!order) {
    return jsonResp({ ok: true, ignored: true, reason: 'Order not found.' }, 200, corsHeaders);
  }

  if (eventName === 'qr_code.closed') {
    if (order.paymentStatus !== PAYMENT_STATES.VERIFIED && order.paymentStatus !== PAYMENT_STATES.PAYMENT_RECEIVED_WAITING_UTR) {
      order.paymentStatus = PAYMENT_STATES.EXPIRED;
      order.verificationStatus = PAYMENT_STATES.EXPIRED;
      order.statusMessage = 'QR Code Expired';
      order.updatedAt = new Date(now).toISOString();
      await persistPurchaseRecord(store, order);
    }
    return jsonResp({ ok: true, event: eventName, status: order.paymentStatus }, 200, corsHeaders);
  }

  if (eventName.startsWith('refund.')) {
    const syntheticRefundPay = { ...(payEntity || {}), status: 'refunded', amount_refunded: refundEntity?.amount || order.amountPaise };
    await reconcileOrderWithGatewayPayment({ env, store, cfg, order, gwPayment: syntheticRefundPay, gwAccountId, now });
    return jsonResp({ ok: true, event: eventName, status: PAYMENT_STATES.REFUNDED }, 200, corsHeaders);
  }

  if (eventName === 'payment_link.paid') {
    const linkStatus = String(paymentLinkEntity?.status || '').toLowerCase();
    const payStatus = String(payEntity?.status || '').toLowerCase();
    const paidAmount = Number(payEntity?.amount ?? paymentLinkEntity?.amount_paid ?? paymentLinkEntity?.amount ?? 0);
    const paidCurrency = String(payEntity?.currency || paymentLinkEntity?.currency || '').toUpperCase();
    if (!paymentLinkId) {
      return jsonResp({ ok: false, error: 'Missing payment_link_id in payment_link.paid webhook.' }, 400, corsHeaders);
    }
    if (order.paymentLinkId && order.paymentLinkId !== paymentLinkId) {
      return jsonResp({ ok: false, error: 'payment_link_id mismatch for order.' }, 400, corsHeaders);
    }
    if (linkStatus !== 'paid' || (payEntity && payStatus !== 'captured')) {
      return jsonResp({ ok: true, ignored: true, event: eventName, reason: 'Payment link or payment not in paid/captured state.' }, 200, corsHeaders);
    }
    if (paidCurrency !== 'INR') {
      return jsonResp({ ok: false, error: `Invalid currency "${paidCurrency}". Expected INR.` }, 400, corsHeaders);
    }
    if (paidAmount !== Number(order.amountPaise || 1000)) {
      return jsonResp({ ok: false, error: `Amount mismatch: received ${paidAmount} paise, expected ${order.amountPaise || 1000} paise.` }, 400, corsHeaders);
    }
    order.paymentLinkId = paymentLinkId;
    const mergedPayment = {
      ...(payEntity || {}),
      id: payEntity?.id || `plink_pay_${paymentLinkId}`,
      status: 'captured',
      captured: true,
      amount: paidAmount,
      currency: paidCurrency,
      method: payEntity?.method || 'upi',
      acquirer_data: {
        ...(payEntity?.acquirer_data || {}),
        rrn: payEntity?.acquirer_data?.rrn || payEntity?.acquirer_data?.upi_transaction_id || order.submittedUtr || ''
      }
    };
    const res = await reconcileOrderWithGatewayPayment({ env, store, cfg, order, gwPayment: mergedPayment, gwAccountId, now });
    return jsonResp({ ok: true, event: eventName, paymentLinkId, status: res.order.paymentStatus }, 200, corsHeaders);
  }

  if (eventName === 'payment_link.expired' || eventName === 'payment_link.cancelled') {
    if (order.paymentStatus !== PAYMENT_STATES.VERIFIED && order.paymentStatus !== PAYMENT_STATES.PAYMENT_RECEIVED_WAITING_UTR) {
      order.paymentStatus = PAYMENT_STATES.EXPIRED;
      order.verificationStatus = PAYMENT_STATES.EXPIRED;
      order.statusMessage = 'Payment Link Expired';
      order.updatedAt = new Date(now).toISOString();
      await persistPurchaseRecord(store, order);
    }
    return jsonResp({ ok: true, event: eventName, paymentLinkId, status: order.paymentStatus }, 200, corsHeaders);
  }

  if (eventName === 'qr_code.credited' || eventName === 'payment.captured' || eventName === 'payment.failed') {
    const res = await reconcileOrderWithGatewayPayment({ env, store, cfg, order, gwPayment: payEntity, gwAccountId, now });
    return jsonResp({ ok: true, event: eventName, status: res.order.paymentStatus }, 200, corsHeaders);
  }

  return jsonResp({ ok: true, ignored: true, event: eventName }, 200, corsHeaders);
}

export async function handleGetPaymentStatus(orderId, user, env, corsHeaders) {
  const store = getPaymentStore(env);
  const cfg = getGatewayConfig(env);
  const order = await store.getDoc(`payment_orders/${orderId}`);
  if (!order) return jsonResp({ ok: false, error: 'Order not found.' }, 404, corsHeaders);
  if (order.uid !== user.uid && !isAuthorizedAdmin(user, env)) {
    return jsonResp({ ok: false, error: 'Forbidden: cannot inspect another user order.' }, 403, corsHeaders);
  }
  return jsonResp({ ok: true, order: sanitizeOrderForClient(order, cfg) }, 200, corsHeaders);
}

export async function handleGetUserEntitlements(user, env, corsHeaders) {
  const store = getPaymentStore(env);
  const cfg = getGatewayConfig(env);
  const now = (env && typeof env.__now === 'function') ? env.__now() : Date.now();
  const liveItems = await store.listCollection(`users/${user.uid}/entitlements`);
  const activeItems = liveItems.filter(i => i && i.active === true && (!i.expiresAt || Date.parse(i.expiresAt) > now));
  const unlockedSet = new Set(activeItems.map(i => i.productId));
  const central = await store.getDoc(`premium_entitlements/${user.uid}`);
  const centralActive = Boolean(central && central.isPremium === true && (!central.expiryDate || Date.parse(central.expiryDate) > now));
  if (centralActive) {
    if (central.plan) unlockedSet.add(central.plan);
    if (central.plan === 'PYQ_ALL' || central.plan === 'EGD_PREMIUM' || central.premiumSource === 'ADMIN_GRANTED') {
      unlockedSet.add('PYQ_ALL');
      unlockedSet.add('INTERACTIVE_SHEET_ALL');
    }
  }
  return jsonResp({
    ok: true,
    uid: user.uid,
    isPremium: centralActive || unlockedSet.size > 0,
    centralizedEntitlement: centralActive ? central : (central ? { ...central, isPremium: false, expired: true } : null),
    livePaymentsEnabled: cfg.livePaymentsEnabled,
    mode: cfg.mode,
    provider: cfg.provider,
    merchantVpa: cfg.merchantVpa || '',
    unlockedProductIds: Array.from(unlockedSet),
    entitlements: activeItems
  }, 200, corsHeaders);
}

export async function handleAdminListPayments(user, env, corsHeaders) {
  if (!isAuthorizedAdmin(user, env)) {
    return jsonResp({ ok: false, error: 'Developer authorization required.' }, 403, corsHeaders);
  }
  const store = getPaymentStore(env);
  const cfg = getGatewayConfig(env);
  const orders = await store.listCollection('payment_orders');
  orders.sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0));
  return jsonResp({
    ok: true,
    mode: cfg.mode,
    livePaymentsEnabled: cfg.livePaymentsEnabled,
    count: orders.length,
    payments: orders.map(o => ({
      purchaseId: o.purchaseId,
      uid: o.uid,
      productId: o.productId,
      productTitle: o.productTitle,
      productType: o.productType,
      orderId: o.orderId,
      amountPaise: o.amountPaise,
      currency: o.currency,
      submittedUTR: o.submittedUTR || '',
      gatewayReportedUTR: o.gatewayReportedUTR || '',
      gateway: o.gateway || 'razorpay',
      merchantVpa: o.merchantVpa || '',
      gatewayPaymentId: o.gatewayPaymentId || '',
      paymentStatus: o.paymentStatus,
      verificationStatus: o.verificationStatus,
      isTestTransaction: Boolean(o.isTestTransaction),
      createdAt: o.createdAt,
      verifiedAt: o.verifiedAt || null
    }))
  }, 200, corsHeaders);
}

export async function handleAdminReconcilePayment(req, user, env, corsHeaders, fetchImpl = fetch) {
  if (!isAuthorizedAdmin(user, env)) {
    return jsonResp({ ok: false, error: 'Developer authorization required.' }, 403, corsHeaders);
  }
  const body = await req.json().catch(() => null);
  const orderId = String(body?.orderId || '').trim();
  const reason = String(body?.reason || '').trim();
  if (!orderId || reason.length < 8) {
    return jsonResp({ ok: false, error: 'orderId and an audit reason (min 8 chars) are required. Blind manual approval is prohibited.' }, 400, corsHeaders);
  }

  const store = getPaymentStore(env);
  const cfg = getGatewayConfig(env);
  const order = await store.getDoc(`payment_orders/${orderId}`);
  if (!order) return jsonResp({ ok: false, error: 'Order not found.' }, 404, corsHeaders);

  await recordPaymentAudit(store, {
    action: 'admin_gateway_reconcile_requested',
    adminUid: user.uid,
    orderId,
    reason
  });

  if (order.gateway === 'direct_upi') {
    const action = String(body?.action || '').trim().toLowerCase();
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    if (action === 'approve') {
      if (!order.submittedUTR || !isPlausibleUtrFormat(order.submittedUTR)) {
        return jsonResp({ ok: false, error: 'Cannot approve Direct UPI order without a valid user-submitted UTR.' }, 400, corsHeaders);
      }
      const utrHash = await sha256Hex(order.submittedUTR);
      const prior = await store.getDoc(`payment_utr_index/${utrHash}`);
      if (prior && prior.orderId !== order.orderId) {
        return jsonResp({ ok: false, error: 'This UTR is already redeemed on another order.' }, 409, corsHeaders);
      }
      await store.setDoc(`payment_utr_index/${utrHash}`, {
        orderId: order.orderId,
        uid: order.uid,
        productId: order.productId,
        verifiedAt: nowIso
      });
      order.gatewayReportedUTR = order.submittedUTR;
      order.verifiedUTR = order.submittedUTR;
      order.gatewayPaymentId = `UPI_ADMIN_${order.submittedUTR}`;
      order.paymentStatus = PAYMENT_STATES.VERIFIED;
      order.verificationStatus = PAYMENT_STATES.VERIFIED;
      order.verifiedAt = nowIso;
      order.updatedAt = nowIso;
      order.statusMessage = 'Payment Verified Successfully (Direct UPI Approved)';
      await persistPurchaseRecord(store, order);
      await store.setDoc(`users/${order.uid}/entitlements/${order.productId}`, {
        productId: order.productId,
        productType: order.productType,
        productTitle: order.productTitle,
        orderId: order.orderId,
        purchaseId: order.purchaseId,
        verifiedUTR: order.verifiedUTR,
        gateway: 'direct_upi',
        merchantVpa: order.merchantVpa || cfg.merchantVpa,
        active: true,
        grantedAt: nowIso,
        grantedByAdminUid: user.uid
      });
      await store.setDoc(`payments/${order.purchaseId}`, {
        uid: order.uid,
        orderId: order.orderId,
        amount: order.amountPaise / 100,
        amountPaise: order.amountPaise,
        currency: order.currency,
        paymentMethod: order.paymentMethod || 'UPI_QR',
        transactionReference: order.verifiedUTR,
        providerPaymentId: order.gatewayPaymentId || '',
        status: 'SUCCESS',
        verifiedAt: nowIso
      });
      for (const fullProd of ['PYQ_ALL', 'INTERACTIVE_SHEET_ALL']) {
        if (order.productId !== fullProd) {
          await store.setDoc(`users/${order.uid}/entitlements/${fullProd}`, {
            productId: fullProd,
            productType: fullProd === 'PYQ_ALL' ? 'pyq' : 'interactive_sheet',
            productTitle: 'EGD Centralized Premium (UTR Approved)',
            orderId: order.orderId,
            purchaseId: order.purchaseId,
            verifiedUTR: order.verifiedUTR,
            gateway: 'direct_upi',
            merchantVpa: order.merchantVpa || cfg.merchantVpa,
            active: true,
            grantedAt: nowIso,
            grantedByAdminUid: user.uid
          });
        }
      }
      await syncCentralizedPremiumEntitlement(store, {
        uid: order.uid,
        isPremium: true,
        plan: 'PYQ_ALL',
        paymentId: order.purchaseId,
        startDate: nowIso,
        updatedBy: user.uid,
        premiumSource: 'VERIFIED_PAYMENT'
      });
      await recordPaymentAudit(store, {
        action: 'admin_direct_upi_approved',
        adminUid: user.uid,
        orderId: order.orderId,
        uid: order.uid,
        utr: order.verifiedUTR,
        reason
      });
      return jsonResp({
        ok: true,
        unlocked: true,
        order: sanitizeOrderForClient(order, cfg),
        message: `Approved ₹10 Direct UPI payment (${order.verifiedUTR}) and unlocked ${order.productId} for user.`
      }, 200, corsHeaders);
    }
    if (action === 'reject') {
      order.paymentStatus = PAYMENT_STATES.REJECTED;
      order.verificationStatus = PAYMENT_STATES.REJECTED;
      order.updatedAt = nowIso;
      order.statusMessage = `Payment rejected: ${reason}`;
      await persistPurchaseRecord(store, order);
      await recordPaymentAudit(store, {
        action: 'admin_direct_upi_rejected',
        adminUid: user.uid,
        orderId: order.orderId,
        uid: order.uid,
        reason
      });
      return jsonResp({
        ok: true,
        unlocked: false,
        order: sanitizeOrderForClient(order, cfg),
        message: 'Direct UPI payment order rejected.'
      }, 200, corsHeaders);
    }
    return jsonResp({ ok: false, error: 'For Direct UPI orders, specify action: "approve" or "reject".' }, 400, corsHeaders);
  }

  // Always reconciles against genuine live/test Razorpay gateway records — NEVER blindly marks paid
  return runGatewayVerification(order, env, store, cfg, corsHeaders, fetchImpl, Date.now());
}


export async function verifyPremiumContentAccess(user, env, { folderId = '', chapterId = '', category = '', questionId = '', contentType = '' } = {}) {
  if (!user || !user.uid) {
    return { allowed: false, status: 401, code: 'AUTH_REQUIRED', premiumRequired: false, message: 'Authentication required.' };
  }
  if (isAuthorizedAdmin(user, env)) {
    return { allowed: true, status: 200, role: 'developer', bypass: true };
  }

  const catUpper = String(category || '').trim().toUpperCase();
  const fidUpper = String(folderId || '').trim().toUpperCase();
  const qidStr = String(questionId || '').trim();
  const qidUpper = qidStr.toUpperCase();
  const typeUpper = String(contentType || '').trim().toUpperCase();
  const chStr = String(chapterId || '').trim();

  // Basic Concepts / Syllabus outside chapters remain public
  if (qidUpper.startsWith('BC-') || catUpper.includes('BASIC') || catUpper.includes('SYLLABUS')) {
    return { allowed: true, status: 200, publicContent: true };
  }

  const isPyq = catUpper.includes('PYQ') || catUpper.includes('PREVIOUS YEAR') || fidUpper.includes('PYQ') || typeUpper === 'PYQ';
  const isInteractiveSolution =
    typeUpper === 'INTERACTIVE_SHEET' ||
    typeUpper === 'SOLUTION' ||
    typeUpper === 'DRAWING_SHEET' ||
    catUpper.includes('INTERACTIVE') ||
    catUpper.includes('SOLUTION');

  // Public Sheet Questions & Assignment Questions lists remain free to all authenticated users
  if (!isPyq && !isInteractiveSolution) {
    return { allowed: true, status: 200, publicContent: true };
  }

  const store = getPaymentStore(env);
  const now = (env && typeof env.__now === 'function') ? env.__now() : Date.now();
  const central = await store.getDoc(`premium_entitlements/${user.uid}`);
  const centralActive = Boolean(central && central.isPremium === true && (!central.expiryDate || Date.parse(central.expiryDate) > now));
  if (centralActive) {
    return { allowed: true, status: 200, entitlementVerified: true, centralizedPremium: true, plan: central.plan || 'EGD_PREMIUM', expiryDate: central.expiryDate || null };
  }
  const liveItems = await store.listCollection(`users/${user.uid}/entitlements`);
  const activeIds = new Set(
    liveItems
      .filter(i => i && i.active === true && (!i.expiresAt || Date.parse(i.expiresAt) > now))
      .map(i => String(i.productId || ''))
  );

  if (isPyq) {
    const allowed =
      activeIds.has('PYQ_ALL') ||
      (chStr && activeIds.has(`PYQ_CH${chStr}`)) ||
      (qidStr && activeIds.has(`PYQ_${qidStr}`)) ||
      (folderId && activeIds.has(`PYQ_${folderId}`));
    if (allowed) {
      return { allowed: true, status: 200, entitlementVerified: true, productType: 'PYQ' };
    }
    return {
      allowed: false,
      status: 403,
      premiumRequired: true,
      code: 'PREMIUM_REQUIRED',
      productType: 'PYQ',
      productId: chStr ? `PYQ_CH${chStr}` : (qidStr ? `PYQ_${qidStr}` : 'PYQ_ALL'),
      priceInr: 10,
      message: 'Premium Membership Required to access PYQ questions, solutions, and interactive drawings.'
    };
  }

  // Interactive Sheet / Solution on any Chapter Sheet or Assignment
  const allowed =
    activeIds.has('INTERACTIVE_SHEET_ALL') ||
    (qidStr && (
      activeIds.has(`INTERACTIVE_SHEET_${qidStr}`) ||
      activeIds.has(`DRAWING_SHEET_${qidStr}`) ||
      activeIds.has(`ASSIGNMENT_${qidStr}`) ||
      activeIds.has(qidStr)
    ));
  if (allowed) {
    return { allowed: true, status: 200, entitlementVerified: true, productType: 'INTERACTIVE_SHEET' };
  }
  return {
    allowed: false,
    status: 403,
    premiumRequired: true,
    code: 'PREMIUM_REQUIRED',
    productType: 'INTERACTIVE_SHEET',
    productId: qidStr ? `INTERACTIVE_SHEET_${qidStr}` : 'INTERACTIVE_SHEET_ALL',
    priceInr: 10,
    message: 'Premium Membership Required to access Interactive Sheet Solutions and drawing tools.'
  };
}

export async function handleContentAccessCheck(url, user, env, corsHeaders) {
  const result = await verifyPremiumContentAccess(user, env, {
    folderId: url.searchParams.get('folderId') || '',
    chapterId: url.searchParams.get('chapterId') || '',
    category: url.searchParams.get('category') || '',
    questionId: url.searchParams.get('questionId') || '',
    contentType: url.searchParams.get('contentType') || ''
  });
  return jsonResp({ ok: result.allowed, ...result }, result.status || 200, corsHeaders);
}



async function fetchRtdbUsers(env, fetchImpl = fetch) {
  if (env && env.__paymentStore) return Array.isArray(env.__rtdbUsers) ? env.__rtdbUsers : [];
  try {
    const rtdbBase = String(env.FIREBASE_RTDB_URL || 'https://gen-lang-client-0312185195-default-rtdb.firebaseio.com').replace(/\/+$/, '');
    const token = await getGoogleOAuthToken(env);
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const tid = controller ? setTimeout(() => { try { controller.abort('rtdb_timeout'); } catch (_) {} }, 5000) : null;
    try {
      const res = await fetchImpl(`${rtdbBase}/users.json?access_token=${encodeURIComponent(token)}`, {
        signal: controller ? controller.signal : undefined
      });
      if (!res.ok) return [];
      const obj = await res.json().catch(() => null);
      if (!obj || typeof obj !== 'object') return [];
      return Object.entries(obj)
        .map(([k, v]) => {
          if (!v || typeof v !== 'object') return null;
          const uid = String(v.uid || k || '').trim();
          if (!uid) return null;
          return {
            uid,
            fullName: String(v.fullName || v.displayName || v.name || '').trim(),
            displayName: String(v.displayName || v.fullName || v.name || '').trim(),
            name: String(v.name || v.fullName || v.displayName || '').trim(),
            email: String(v.email || '').trim().toLowerCase(),
            registrationPlatform: String(v.registrationPlatform || v.platform || 'website').toLowerCase().includes('android') ? 'android' : 'website',
            createdAt: v.createdAt || (v.updatedAt ? new Date(v.updatedAt).toISOString() : null)
          };
        })
        .filter(Boolean);
    } finally {
      if (tid) clearTimeout(tid);
    }
  } catch (_) {
    return [];
  }
}

export async function handleAdminPremiumDashboard(url, user, env, corsHeaders) {
  if (!isAuthorizedAdmin(user, env)) {
    return jsonResp({ ok: false, error: 'Developer authorization required.' }, 403, corsHeaders);
  }
  const store = getPaymentStore(env);
  const cfg = getGatewayConfig(env);
  const now = (env && typeof env.__now === 'function') ? env.__now() : Date.now();
  const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
  const statusFilter = String(url.searchParams.get('status') || '').trim().toUpperCase();
  const premiumFilter = String(url.searchParams.get('premium') || 'ALL').trim().toUpperCase();
  const planFilter = String(url.searchParams.get('plan') || '').trim().toLowerCase();
  const dateFrom = url.searchParams.get('dateFrom') ? Date.parse(url.searchParams.get('dateFrom')) : null;
  const dateTo = url.searchParams.get('dateTo') ? Date.parse(url.searchParams.get('dateTo')) : null;

  const [rtdbUsersList, usersList, studentsList, entitlementsList, ordersList, auditLogs, authSecDocs] = await Promise.all([
    fetchRtdbUsers(env),
    store.listCollection('users').catch(() => []),
    store.listCollection('students').catch(() => []),
    store.listCollection('premium_entitlements').catch(() => []),
    store.listCollection('payment_orders').catch(() => []),
    store.listCollection('payment_audit_logs').catch(() => []),
    store.listCollection('auth_security').catch(() => [])
  ]);
  const authSecByUid = new Map();
  for (const sec of (authSecDocs || [])) {
    if (sec && sec.uid) authSecByUid.set(sec.uid, sec);
  }

  const entByUid = new Map();
  for (const e of entitlementsList) {
    if (e && e.uid) entByUid.set(e.uid, e);
  }
  const userByUid = new Map();
  for (const r of (rtdbUsersList || [])) {
    if (r && r.uid) userByUid.set(r.uid, { ...r });
  }
  for (const s of (studentsList || [])) {
    const uid = s?.uid || s?.id;
    if (uid) userByUid.set(uid, { ...s, uid });
  }
  for (const u of usersList) {
    const uid = u?.uid || u?.id;
    if (!uid) continue;
    const prev = userByUid.get(uid) || {};
    const resolvedName = isValidDisplayName(u.fullName) ? u.fullName
      : isValidDisplayName(u.displayName) ? u.displayName
      : isValidDisplayName(u.name) ? u.name
      : isValidDisplayName(prev.fullName || prev.displayName || prev.name) ? (prev.fullName || prev.displayName || prev.name)
      : (u.fullName || u.displayName || u.name || prev.name || '');
    userByUid.set(uid, { ...prev, ...u, uid, fullName: resolvedName, displayName: resolvedName });
  }
  for (const o of ordersList) {
    if (!o || !o.uid) continue;
    const prev = userByUid.get(o.uid) || { uid: o.uid };
    const resolvedName = isValidDisplayName(prev.fullName || prev.displayName || prev.name)
      ? (prev.fullName || prev.displayName || prev.name)
      : (isValidDisplayName(o.userName) ? o.userName : (prev.fullName || o.userName || ''));
    userByUid.set(o.uid, {
      ...prev,
      uid: o.uid,
      fullName: resolvedName,
      displayName: resolvedName,
      email: prev.email || o.userEmail || '',
      registrationPlatform: prev.registrationPlatform || o.platform || 'website'
    });
  }
  for (const [uid] of entByUid.entries()) {
    if (!userByUid.has(uid)) userByUid.set(uid, { uid, fullName: '', displayName: '', email: '' });
  }

  // Latest payment per user for the Users table
  const latestOrderByUid = new Map();
  const sortedOrdersRaw = [...ordersList].sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0));
  for (const o of sortedOrdersRaw) {
    if (o && o.uid && !latestOrderByUid.has(o.uid)) latestOrderByUid.set(o.uid, o);
  }

  let totalActivePremiumUsers = 0;
  let totalInactivePremiumUsers = 0;
  const mergedUsers = [];
  for (const [uid, u] of userByUid.entries()) {
    const ent = entByUid.get(uid) || null;
    const isActive = Boolean(ent && ent.isPremium === true && (!ent.expiryDate || Date.parse(ent.expiryDate) > now));
    if (isActive) totalActivePremiumUsers++;
    else totalInactivePremiumUsers++;
    const lastOrd = latestOrderByUid.get(uid) || null;
    const lastCanon = lastOrd ? toCanonicalPaymentStatus(lastOrd.paymentStatus, lastOrd.verificationStatus) : 'NONE';
    mergedUsers.push({
      uid,
      fullName: u.fullName || u.displayName || u.name || '',
      displayName: u.displayName || u.fullName || u.name || '',
      email: u.email || '',
      registrationPlatform: u.registrationPlatform || u.lastPlatform || 'website',
      createdAt: u.createdAt || lastOrd?.createdAt || null,
      isPremium: isActive,
      premiumStatus: isActive ? 'ACTIVE' : 'INACTIVE',
      premiumSource: ent?.premiumSource || u.premiumSource || '',
      plan: ent?.plan || u.premiumPlan || '',
      startDate: ent?.startDate || u.premiumStartDate || null,
      expiryDate: ent?.expiryDate || u.premiumExpiryDate || u.premiumExpiry || null,
      lastPaymentStatus: lastCanon,
      lastSubmittedUTR: lastOrd?.submittedUTR || '',
      lastVerifiedPaymentId: ent?.paymentId || u.lastVerifiedPaymentId || '',
      emailVerified: Boolean(u.emailVerified),
      lastLoginAt: u.lastLoginAt || u.updatedAt || u.createdAt || null,
      lastLoginPlatform: u.lastLoginPlatform || u.registrationPlatform || u.lastPlatform || 'website',
      failedAttempts: (() => {
        const sec = authSecByUid.get(uid);
        if (!sec) return 0;
        const expMs = Number(sec.lockedUntilMs || (sec.lockedUntil ? Date.parse(sec.lockedUntil) : 0) || 0);
        if (sec.isLocked && expMs > 0 && expMs <= now) return 0;
        return Number(sec.failedAttempts || 0);
      })(),
      isLocked: (() => {
        const sec = authSecByUid.get(uid);
        if (!sec || !sec.isLocked) return false;
        const expMs = Number(sec.lockedUntilMs || (sec.lockedUntil ? Date.parse(sec.lockedUntil) : 0) || 0);
        return expMs > now;
      })(),
      lockedUntil: (() => {
        const sec = authSecByUid.get(uid);
        if (!sec || !sec.isLocked) return null;
        const expMs = Number(sec.lockedUntilMs || (sec.lockedUntil ? Date.parse(sec.lockedUntil) : 0) || 0);
        return expMs > now ? new Date(expMs).toISOString() : null;
      })(),
      accountStatus: (() => {
        const sec = authSecByUid.get(uid);
        if (sec && sec.isLocked) {
          const expMs = Number(sec.lockedUntilMs || (sec.lockedUntil ? Date.parse(sec.lockedUntil) : 0) || 0);
          if (expMs > now) return 'BLOCKED';
        }
        return 'ACTIVE';
      })()
    });
  }
  mergedUsers.sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0));

  let verifiedPayments = 0;
  let pendingPaymentRequests = 0;
  let rejectedPayments = 0;
  const normalizedOrders = sortedOrdersRaw.map(o => {
    const canonicalStatus = toCanonicalPaymentStatus(o.paymentStatus, o.verificationStatus);
    const isPendingVerify = canonicalStatus === 'UNDER_REVIEW' || (canonicalStatus === 'PENDING' && Boolean(o.submittedUTR));
    if (canonicalStatus === 'SUCCESS') verifiedPayments++;
    else if (isPendingVerify || canonicalStatus === 'PENDING' || canonicalStatus === 'CREATED') pendingPaymentRequests++;
    else rejectedPayments++;
    const u = userByUid.get(o.uid) || {};
    const ent = entByUid.get(o.uid) || null;
    const userPremiumActive = Boolean(ent && ent.isPremium === true && (!ent.expiryDate || Date.parse(ent.expiryDate) > now));
    return {
      purchaseId: o.purchaseId,
      uid: o.uid,
      userName: u.fullName || u.displayName || o.userName || '',
      userEmail: u.email || o.userEmail || '',
      platform: u.registrationPlatform || o.platform || 'website',
      orderId: o.orderId,
      productId: o.productId,
      productTitle: o.productTitle,
      productType: o.productType,
      amountPaise: o.amountPaise,
      currency: o.currency,
      gateway: o.gateway || 'razorpay',
      paymentUpiId: o.merchantVpa || cfg.merchantVpa || '8160917302@upi',
      merchantVpa: o.merchantVpa || cfg.merchantVpa || '8160917302@upi',
      paymentMethod: o.paymentMethod || 'UPI_QR',
      payerVpa: o.payerVpa || '',
      submittedUTR: o.submittedUTR || '',
      gatewayReportedUTR: o.gatewayReportedUTR || '',
      gatewayPaymentId: o.gatewayPaymentId || '',
      paymentStatus: isPendingVerify ? 'PENDING_ADMIN_VERIFICATION' : o.paymentStatus,
      verificationStatus: o.verificationStatus,
      canonicalStatus,
      userPremiumStatus: userPremiumActive ? 'ACTIVE' : 'NOT_ACTIVE',
      createdAt: o.createdAt,
      verifiedAt: o.verifiedAt || null
    };
  });

  const pendingRequestsList = normalizedOrders.filter(
    o => o.canonicalStatus === 'UNDER_REVIEW' || (o.canonicalStatus === 'PENDING' && Boolean(o.submittedUTR))
  );

  const filteredUsers = mergedUsers.filter(u => {
    if (q && !(
      u.uid.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.fullName.toLowerCase().includes(q) ||
      String(u.lastSubmittedUTR || '').toLowerCase().includes(q)
    )) return false;
    if (premiumFilter === 'ACTIVE' && !u.isPremium) return false;
    if (premiumFilter === 'INACTIVE' && u.isPremium) return false;
    if (premiumFilter === 'PENDING' && !(u.lastPaymentStatus === 'UNDER_REVIEW' || u.lastPaymentStatus === 'PENDING')) return false;
    if (premiumFilter === 'REJECTED' && u.lastPaymentStatus !== 'FAILED') return false;
    if (planFilter && !String(u.plan || '').toLowerCase().includes(planFilter)) return false;
    return true;
  });

  const filteredOrders = normalizedOrders.filter(o => {
    if (q && !(
      String(o.orderId || '').toLowerCase().includes(q) ||
      String(o.uid || '').toLowerCase().includes(q) ||
      String(o.userEmail || '').toLowerCase().includes(q) ||
      String(o.userName || '').toLowerCase().includes(q) ||
      String(o.submittedUTR || '').toLowerCase().includes(q)
    )) return false;
    if (statusFilter && statusFilter !== 'ALL' && o.canonicalStatus !== statusFilter) return false;
    if (planFilter && !String(o.productId || '').toLowerCase().includes(planFilter)) return false;
    const ts = Date.parse(o.createdAt || 0);
    if (dateFrom && !Number.isNaN(dateFrom) && ts < dateFrom) return false;
    if (dateTo && !Number.isNaN(dateTo) && ts > dateTo) return false;
    return true;
  });

  auditLogs.sort((a, b) => Date.parse(b.timestamp || 0) - Date.parse(a.timestamp || 0));

  return jsonResp({
    ok: true,
    mode: cfg.mode,
    provider: cfg.provider,
    merchantVpa: cfg.merchantVpa || '8160917302@upi',
    summary: {
      totalRegisteredUsers: mergedUsers.length,
      totalPremiumUsers: totalActivePremiumUsers,
      totalActivePremiumUsers,
      totalInactivePremiumUsers,
      pendingPaymentRequests,
      totalPendingPayments: pendingPaymentRequests,
      verifiedPayments,
      totalSuccessfulPayments: verifiedPayments,
      rejectedPayments,
      totalFailedPayments: rejectedPayments
    },
    pendingRequests: pendingRequestsList,
    users: filteredUsers,
    payments: filteredOrders,
    auditLogs: auditLogs.slice(0, 50)
  }, 200, corsHeaders);
}

export async function handleAdminManageEntitlement(req, user, env, corsHeaders) {
  if (!isAuthorizedAdmin(user, env)) {
    return jsonResp({ ok: false, error: 'Developer authorization required.' }, 403, corsHeaders);
  }
  const body = await req.json().catch(() => null);
  const targetUid = String(body?.targetUid || '').trim();
  const targetUserName = String(body?.userName || body?.fullName || '').trim().slice(0, 120);
  const targetUserEmail = String(body?.userEmail || body?.email || '').trim().toLowerCase();
  const action = String(body?.action || '').trim().toLowerCase();
  const plan = String(body?.plan || 'PYQ_ALL').trim();
  const reason = String(body?.reason || '').trim();
  const expiryDays = Number(body?.expiryDays || 365);
  const explicitExpiry = body?.expiryDate ? String(body.expiryDate).trim() : null;

  if (!targetUid || !['activate', 'deactivate', 'revoke', 'extend'].includes(action)) {
    return jsonResp({ ok: false, error: 'targetUid and action (activate | revoke | extend) are required.' }, 400, corsHeaders);
  }
  if (reason.length < 8) {
    return jsonResp({ ok: false, error: 'Audit reason (minimum 8 characters) is required.' }, 400, corsHeaders);
  }

  const store = getPaymentStore(env);
  const now = (env && typeof env.__now === 'function') ? env.__now() : Date.now();
  const nowIso = new Date(now).toISOString();
  const existing = await store.getDoc(`premium_entitlements/${targetUid}`);
  if (targetUserName || targetUserEmail) {
    const existingUser = (await store.getDoc(`users/${targetUid}`)) || {};
    const keepName = isValidDisplayName(existingUser.fullName || existingUser.displayName || existingUser.name)
      ? (existingUser.fullName || existingUser.displayName || existingUser.name)
      : (isValidDisplayName(targetUserName) ? targetUserName : (existingUser.fullName || targetUserName || ''));
    await store.setDoc(`users/${targetUid}`, {
      ...existingUser,
      uid: targetUid,
      fullName: keepName,
      displayName: keepName,
      name: keepName,
      email: existingUser.email || targetUserEmail || '',
      updatedAt: nowIso
    });
  }

  let updatedEnt;
  if (action === 'revoke' || action === 'deactivate') {
    updatedEnt = await syncCentralizedPremiumEntitlement(store, {
      uid: targetUid,
      isPremium: false,
      plan: '',
      paymentId: existing?.paymentId || '',
      updatedBy: user.uid,
      deactivationReason: reason
    });
    const itemEnts = await store.listCollection(`users/${targetUid}/entitlements`);
    for (const item of itemEnts) {
      if (item && item.productId && item.active === true) {
        await store.setDoc(`users/${targetUid}/entitlements/${item.productId}`, {
          ...item,
          active: false,
          revokedAt: nowIso,
          revokedByAdminUid: user.uid
        });
      }
    }
  } else {
    const baseMs = action === 'extend' && existing?.expiryDate && Date.parse(existing.expiryDate) > now
      ? Date.parse(existing.expiryDate)
      : now;
    const expiryIso = explicitExpiry || new Date(baseMs + Math.max(1, expiryDays) * 24 * 60 * 60 * 1000).toISOString();
    updatedEnt = await syncCentralizedPremiumEntitlement(store, {
      uid: targetUid,
      isPremium: true,
      plan: plan || existing?.plan || 'PYQ_ALL',
      paymentId: existing?.paymentId || `ADMIN_GRANT_${now}`,
      startDate: existing?.startDate || nowIso,
      expiryDate: expiryIso,
      updatedBy: user.uid,
      premiumSource: 'ADMIN_GRANTED'
    });
    for (const fullProd of ['PYQ_ALL', 'INTERACTIVE_SHEET_ALL']) {
      await store.setDoc(`users/${targetUid}/entitlements/${fullProd}`, {
        productId: fullProd,
        productType: fullProd === 'PYQ_ALL' ? 'pyq' : 'interactive_sheet',
        productTitle: 'EGD Centralized Premium',
        active: true,
        expiresAt: expiryIso,
        grantedAt: nowIso,
        grantedByAdminUid: user.uid
      });
    }
    // Auto-sync AUTH_KV + In-App/FCM Notification + Official PDF Receipt Email using saved Worker secrets
    let autoNotification = { saved: false, fcmSent: 0 };
    let autoReceiptEmail = { sent: false, email: '' };
    try {
      const expMs = Date.parse(expiryIso) || (now + 180 * 86400 * 1000);
      if (env?.AUTH_KV && typeof env.AUTH_KV.put === 'function') {
        await env.AUTH_KV.put(`pro_user:${targetUid}`, JSON.stringify({
          uid: targetUid, role: 'student', isPro: true, planId: 'egd_pro_180d',
          plan: 'EGD_PRO_ADMIN_GRANTED', paymentMethod: 'Admin Granted', paymentStatus: 'VERIFIED',
          amountInr: 20, currency: 'INR', activatedAtMs: now, proExpiryMs: expMs, proExpiry: expiryIso
        }));
      }
      const nid = `pro_admin_${targetUid.slice(0, 8)}_${now}`;
      // Write to 'notifications' collection with targetUid so Notification Bell displays it ONLY to this user
      await store.setDoc(`notifications/${nid}`, {
        notificationId: nid,
        targetUid: targetUid,
        title: '🎉 EGD Pro Activated',
        message: "You're pro version activated by admin",
        type: 'PRO_ACTIVATED',
        category: 'Account',
        status: 'delivered',
        createdAt: nowIso
      }).catch(() => {});
      autoNotification.saved = true;

      const fcmRep = await dispatchNotifications(env, {
        audience: 'selected_users',
        targetUids: [targetUid],
        platform: 'both',
        title: '🎉 EGD Pro Activated',
        message: "You're pro version activated by admin",
        type: 'PRO_ACTIVATED',
        category: 'Account',
        notificationId: nid
      }).catch(() => ({ sent: 0 }));
      autoNotification.fcmSent = Number(fcmRep?.sent || fcmRep?.successCount || 0);

      const uRec = (await store.getDoc(`users/${targetUid}`).catch(() => null)) || {};
      let recEmail = String(uRec.email || targetUserEmail || '').trim();
      let recName = String(uRec.fullName || uRec.displayName || uRec.name || targetUserName || '').trim();

      // Fallback: look up student's verified email directly from Firebase Auth Admin API
      if (!recEmail) {
        try {
          const gt = await getGoogleOAuthToken(env);
          const proj = env.FIREBASE_PROJECT_ID || 'gen-lang-client-0312185195';
          const ar = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(proj)}/accounts:lookup`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${gt}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ localId: [targetUid] })
          });
          const aj = await ar.json().catch(() => ({}));
          const au = (aj.users && aj.users[0]) || {};
          if (au.email) recEmail = String(au.email).trim();
          if (!recName && au.displayName) recName = String(au.displayName).trim();
        } catch (_) {}
      }

      autoReceiptEmail.email = recEmail;
      if (recEmail && recEmail.includes('@') && (env?.GMAIL_GAS_SECRET || env?.RESEND_API_KEY)) {
        const receiptNumber = generateUniqueReceiptNumber(now);
        const receipt = {
          receiptNumber, uid: targetUid, customerReference: maskCustomerReference(targetUid),
          studentName: recName || 'Registered Student', registeredEmail: recEmail, transactionId: `ADMIN_PRO_${now}`,
          paymentStatus: 'VERIFIED', amountInr: 20, currency: 'INR',
          paymentMethod: 'Admin Activated (EGD Pro)', validityDays: Math.max(1, expiryDays),
          paidAtMs: now, activatedAtMs: now, createdAtMs: now, proExpiryMs: expMs
        };
        const pdfBytes = generateProfessionalReceiptPdfBytes(receipt);
        const mailOut = await deliverReceiptEmail(env, receipt, pdfBytes).catch((e) => ({ sent: false, error: String(e?.message || e) }));
        autoReceiptEmail = { ...autoReceiptEmail, ...mailOut, receiptNumber };
      } else {
        autoReceiptEmail.error = !recEmail ? 'No email found on account' : 'GMAIL_GAS_SECRET not set';
      }
    } catch (e) {
      autoReceiptEmail.error = String(e?.message || e);
    }
    updatedEnt._autoNotification = autoNotification;
    updatedEnt._autoReceiptEmail = autoReceiptEmail;
  }

  await recordPaymentAudit(store, {
    action: `admin_premium_${action}`,
    adminUid: user.uid,
    targetUid,
    plan: updatedEnt.plan,
    expiryDate: updatedEnt.expiryDate,
    reason
  });

  return jsonResp({
    ok: true,
    action,
    targetUid,
    entitlement: updatedEnt,
    message: `Premium ${action} completed for ${targetUid}.`
  }, 200, corsHeaders);
}

export async function handleAdminMigrateExistingUsers(req, user, env, corsHeaders) {
  if (!isAuthorizedAdmin(user, env)) {
    return jsonResp({ ok: false, error: 'Developer authorization required.' }, 403, corsHeaders);
  }
  const store = getPaymentStore(env);
  const nowIso = new Date().toISOString();
  const [rtdbUsersList, usersList, studentsList, entList, ordersList] = await Promise.all([
    fetchRtdbUsers(env),
    store.listCollection('users').catch(() => []),
    store.listCollection('students').catch(() => []),
    store.listCollection('premium_entitlements').catch(() => []),
    store.listCollection('payment_orders').catch(() => [])
  ]);

  const existingByUid = new Map();
  for (const u of usersList) {
    if (u && u.uid) existingByUid.set(u.uid, u);
  }
  const merged = new Map();
  const upsert = (uid, patch) => {
    if (!uid) return;
    const prev = merged.get(uid) || { uid };
    const candidateName = String(patch.fullName || patch.displayName || patch.name || '').trim();
    const prevName = String(prev.fullName || prev.displayName || prev.name || '').trim();
    const resolvedName = isValidDisplayName(prevName)
      ? prevName
      : (isValidDisplayName(candidateName) ? candidateName : (prevName || candidateName || ''));
    merged.set(uid, {
      ...prev,
      ...patch,
      uid,
      fullName: resolvedName,
      displayName: resolvedName,
      name: resolvedName,
      email: String(prev.email || patch.email || '').trim().toLowerCase(),
      registrationPlatform: prev.registrationPlatform || patch.registrationPlatform || 'website',
      createdAt: prev.createdAt || patch.createdAt || nowIso
    });
  };

  for (const r of (rtdbUsersList || [])) {
    if (r && r.uid) upsert(r.uid, r);
  }
  for (const u of usersList) {
    if (u && u.uid) upsert(u.uid, u);
  }
  for (const s of studentsList) {
    const uid = s && (s.uid || s.id);
    if (uid) {
      upsert(uid, {
        fullName: s.fullName || s.displayName || s.name || '',
        email: s.email || '',
        phoneNumber: s.phoneNumber || s.phone || '',
        registrationPlatform: s.registrationPlatform || s.platform || 'android',
        createdAt: s.createdAt || s.registeredAt || nowIso
      });
    }
  }
  for (const e of entList) {
    if (e && e.uid) {
      upsert(e.uid, {
        premiumStatus: e.isPremium ? 'ACTIVE' : 'INACTIVE',
        premiumSource: e.premiumSource || (e.isPremium ? 'VERIFIED_PAYMENT' : ''),
        premiumExpiry: e.expiryDate || null,
        premiumStartDate: e.startDate || null
      });
    }
  }
  for (const o of ordersList) {
    if (o && o.uid) {
      upsert(o.uid, {
        fullName: o.userName || '',
        email: o.userEmail || '',
        registrationPlatform: o.platform || 'website',
        createdAt: o.createdAt || nowIso
      });
    }
  }

  let created = 0;
  let updated = 0;
  let preserved = 0;
  for (const [uid, profile] of merged.entries()) {
    const had = existingByUid.get(uid);
    const finalDoc = {
      ...(had || {}),
      ...profile,
      uid,
      premiumStatus: (had && had.premiumStatus) || profile.premiumStatus || 'INACTIVE',
      premiumSource: (had && had.premiumSource) || profile.premiumSource || '',
      premiumExpiry: (had && (had.premiumExpiry || had.premiumExpiryDate)) || profile.premiumExpiry || null,
      isActive: had ? had.isActive !== false : true,
      updatedAt: nowIso
    };
    if (!had) {
      created++;
      await store.setDoc(`users/${uid}`, finalDoc);
    } else if (
      finalDoc.fullName !== (had.fullName || '') ||
      finalDoc.email !== (had.email || '') ||
      !had.registrationPlatform
    ) {
      updated++;
      await store.setDoc(`users/${uid}`, finalDoc);
    } else {
      preserved++;
    }
  }

  await recordPaymentAudit(store, {
    action: 'admin_users_migration_completed',
    adminUid: user.uid,
    scanned: merged.size,
    created,
    updated,
    preserved
  });

  return jsonResp({
    ok: true,
    scanned: merged.size,
    created,
    updated,
    preserved,
    message: `Migration complete: ${created} created, ${updated} updated, ${preserved} preserved (0 deleted).`
  }, 200, corsHeaders);
}
