import { issueOfficialPaymentReceipt } from './receipt-service-v460.js';

export const TRUSTED_PRO_PLANS = Object.freeze({
  egd_pro_180d: Object.freeze({
    planId: 'egd_pro_180d',
    name: 'EGD Drafting Studio Pro (180 Days)',
    amountPaise: 2000,
    currency: 'INR',
    validityDays: 180,
  }),
});

const MIN_AMOUNT_PAISE = 100;
const memKv = new Map();

function hasKv(env) { return Boolean(env?.AUTH_KV && typeof env.AUTH_KV.get === 'function' && typeof env.AUTH_KV.put === 'function'); }
async function kvPut(env, key, val) { if (hasKv(env)) await env.AUTH_KV.put(key, String(val)); else memKv.set(key, String(val)); }
async function kvGet(env, key) { return hasKv(env) ? await env.AUTH_KV.get(key) : (memKv.has(key) ? memKv.get(key) : null); }

export async function hmacSha256Hex(payload, secret) {
  const wc = globalThis.crypto || (await import('node:crypto')).webcrypto;
  const enc = new TextEncoder();
  const key = await wc.subtle.importKey('raw', enc.encode(String(secret)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const buf = await wc.subtle.sign('HMAC', key, enc.encode(String(payload)));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeEqualHex(a, b) {
  const s1 = String(a || '').trim().toLowerCase();
  const s2 = String(b || '').trim().toLowerCase();
  if (!s1 || s1.length !== s2.length) return false;
  let diff = 0;
  for (let i = 0; i < s1.length; i++) diff |= s1.charCodeAt(i) ^ s2.charCodeAt(i);
  return diff === 0;
}

async function activateProEntitlementIdempotently(env, { uid, email, studentName, plan, orderId, paymentId, amountPaise }, fetchImpl = fetch) {
  const nowMs = Date.now();
  const amountInr = Number(amountPaise) / 100;
  const validityDays = Number(plan.validityDays || 180);
  const proExpiryMs = nowMs + validityDays * 86400 * 1000;
  const existingRaw = await kvGet(env, `pro_user:${uid}`);
  const existing = existingRaw ? (() => { try { return JSON.parse(existingRaw); } catch (_) { return {}; } })() : {};
  const proRecord = {
    ...existing, uid, email: email || existing.email || '',
    role: existing.role === 'developer' ? 'developer' : 'student',
    isPro: true, planId: plan.planId, plan: 'EGD_PRO_RAZORPAY',
    paymentMethod: 'Razorpay Standard Checkout', razorpayOrderId: orderId, razorpayPaymentId: paymentId,
    amountInr, currency: plan.currency, paymentStatus: 'CAPTURED',
    activatedAtMs: nowMs, proExpiryMs, proExpiry: new Date(proExpiryMs).toISOString(),
  };
  await kvPut(env, `pro_user:${uid}`, JSON.stringify(proRecord));
  let receiptResult = null;
  try {
    receiptResult = await issueOfficialPaymentReceipt(env, {
      uid, studentName: studentName || 'Registered Student', registeredEmail: proRecord.email,
      transactionId: paymentId, paymentStatus: 'VERIFIED', amountInr,
      paymentMethod: 'Razorpay Standard Checkout', validityDays, paidAtMs: nowMs, activatedAtMs: nowMs, proExpiryMs, policyAccepted: true,
    }, fetchImpl);
  } catch (_) {}
  return { proRecord, receipt: receiptResult?.receipt || null };
}

export async function handleRazorpayCreateOrder(req, user, env, hdrs, fetchImpl = fetch) {
  if (!user || !user.uid) return new Response(JSON.stringify({ ok: false, error: 'Authentication required.' }), { status: 401, headers: hdrs });
  const keyId = String(env?.RAZORPAY_KEY_ID || '').replace(/[\r\n\s]+/g, '');
  const keySecret = String(env?.RAZORPAY_KEY_SECRET || '').replace(/[\r\n\s]+/g, '');
  if (!keyId || !keySecret) return new Response(JSON.stringify({ ok: false, error: 'Payment gateway not configured.' }), { status: 500, headers: hdrs });
  const body = await req.json().catch(() => ({}));
  const planId = String(body?.planId || 'egd_pro_180d').trim();
  const plan = TRUSTED_PRO_PLANS[planId];
  if (!plan || plan.amountPaise < MIN_AMOUNT_PAISE) return new Response(JSON.stringify({ ok: false, error: 'Invalid Premium/Pro plan.' }), { status: 400, headers: hdrs });

  const receipt = `egd_${user.uid.slice(0, 10)}_${Date.now()}`.slice(0, 40);
  try {
    const rzpResp = await fetchImpl('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: { Authorization: 'Basic ' + btoa(`${keyId}:${keySecret}`), 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: plan.amountPaise, currency: plan.currency, receipt, notes: { uid: user.uid, planId: plan.planId, email: user.email || '' } }),
    });
    const rzpJson = await rzpResp.json().catch(() => ({}));
    if (rzpResp.status === 401) return new Response(JSON.stringify({ ok: false, error: 'Payment gateway authentication failed.' }), { status: 401, headers: hdrs });
    if (!rzpResp.ok || !rzpJson?.id) return new Response(JSON.stringify({ ok: false, error: 'Unable to create Razorpay order.' }), { status: 502, headers: hdrs });

    await kvPut(env, `rzp_order:${rzpJson.id}`, JSON.stringify({
      orderId: rzpJson.id, uid: user.uid, email: user.email || '',
      studentName: user.name || String(body?.studentName || 'Registered Student').slice(0, 80),
      planId: plan.planId, amount: plan.amountPaise, currency: plan.currency, receipt, status: 'CREATED', createdAtMs: Date.now(),
    }));
    return new Response(JSON.stringify({ ok: true, order_id: rzpJson.id, amount: plan.amountPaise, currency: plan.currency, key_id: keyId, plan_id: plan.planId }), { status: 200, headers: hdrs });
  } catch (_) {
    return new Response(JSON.stringify({ ok: false, error: 'Payment service temporarily unreachable.' }), { status: 502, headers: hdrs });
  }
}

export async function handleRazorpayVerifyPayment(req, user, env, hdrs, fetchImpl = fetch) {
  if (!user || !user.uid) return new Response(JSON.stringify({ ok: false, verified: false, error: 'Authentication required.' }), { status: 401, headers: hdrs });
  const keyId = String(env?.RAZORPAY_KEY_ID || '').replace(/[\r\n\s]+/g, '');
  const keySecret = String(env?.RAZORPAY_KEY_SECRET || '').replace(/[\r\n\s]+/g, '');
  if (!keyId || !keySecret) return new Response(JSON.stringify({ ok: false, verified: false, error: 'Payment gateway not configured.' }), { status: 500, headers: hdrs });
  const body = await req.json().catch(() => ({}));
  const reqOrderId = String(body?.razorpay_order_id || '').trim();
  const paymentId = String(body?.razorpay_payment_id || '').trim();
  const signature = String(body?.razorpay_signature || '').trim();
  if (!reqOrderId || !paymentId || !signature) return new Response(JSON.stringify({ ok: false, verified: false, error: 'Missing required payment fields.' }), { status: 400, headers: hdrs });

  const orderRaw = await kvGet(env, `rzp_order:${reqOrderId}`);
  if (!orderRaw) return new Response(JSON.stringify({ ok: false, verified: false, error: 'Order record not found.' }), { status: 400, headers: hdrs });
  const orderRec = JSON.parse(orderRaw);
  if (orderRec.uid !== user.uid) return new Response(JSON.stringify({ ok: false, verified: false, error: 'Forbidden: Order belongs to another user.' }), { status: 403, headers: hdrs });
  const plan = TRUSTED_PRO_PLANS[orderRec.planId];
  if (!plan) return new Response(JSON.stringify({ ok: false, verified: false, error: 'Unknown plan.' }), { status: 400, headers: hdrs });

  if (orderRec.status === 'PAID' && orderRec.paymentId === paymentId) {
    return new Response(JSON.stringify({ ok: true, verified: true, duplicate: true, proActive: true, orderId: orderRec.orderId, paymentId, proExpiry: orderRec.proExpiry || null }), { status: 200, headers: hdrs });
  }

  const expectedSig = await hmacSha256Hex(`${orderRec.orderId}|${paymentId}`, keySecret);
  if (!timingSafeEqualHex(expectedSig, signature)) return new Response(JSON.stringify({ ok: false, verified: false, error: 'Invalid payment signature.' }), { status: 400, headers: hdrs });

  try {
    const pResp = await fetchImpl(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
      method: 'GET', headers: { Authorization: 'Basic ' + btoa(`${keyId}:${keySecret}`) },
    });
    const pJson = await pResp.json().catch(() => ({}));
    if (!pResp.ok || !pJson?.id) return new Response(JSON.stringify({ ok: false, verified: false, error: 'Unable to confirm payment status.' }), { status: 502, headers: hdrs });
    if (pJson.order_id !== orderRec.orderId || Number(pJson.amount) !== Number(orderRec.amount) || String(pJson.currency || '').toUpperCase() !== String(orderRec.currency).toUpperCase()) {
      return new Response(JSON.stringify({ ok: false, verified: false, error: 'Payment amount, currency, or order mismatch.' }), { status: 400, headers: hdrs });
    }
    if (String(pJson.status || '').toLowerCase() !== 'captured') {
      return new Response(JSON.stringify({ ok: false, verified: false, status: pJson.status || 'pending', error: 'Payment is not captured yet.' }), { status: 400, headers: hdrs });
    }
  } catch (_) {
    return new Response(JSON.stringify({ ok: false, verified: false, error: 'Payment status verification failed.' }), { status: 502, headers: hdrs });
  }

  const { proRecord, receipt } = await activateProEntitlementIdempotently(env, {
    uid: user.uid, email: user.email || orderRec.email, studentName: user.name || orderRec.studentName,
    plan, orderId: orderRec.orderId, paymentId, amountPaise: orderRec.amount,
  }, fetchImpl);
  await kvPut(env, `rzp_order:${orderRec.orderId}`, JSON.stringify({ ...orderRec, status: 'PAID', paymentId, verifiedAtMs: Date.now(), proExpiry: proRecord.proExpiry }));
  return new Response(JSON.stringify({ ok: true, verified: true, proActive: true, orderId: orderRec.orderId, paymentId, proExpiry: proRecord.proExpiry, proExpiryMs: proRecord.proExpiryMs, receipt }), { status: 200, headers: hdrs });
}

export async function handleRazorpayWebhook(req, env, hdrs, fetchImpl = fetch) {
  const webhookSecret = String(env?.RAZORPAY_WEBHOOK_SECRET || '').replace(/[\r\n\s]+/g, '');
  if (!webhookSecret) return new Response(JSON.stringify({ ok: false, error: 'Webhook secret not configured.' }), { status: 500, headers: hdrs });
  const sig = String(req.headers.get('x-razorpay-signature') || '').trim();
  const eventId = String(req.headers.get('x-razorpay-event-id') || '').trim();
  if (!sig) return new Response(JSON.stringify({ ok: false, error: 'Missing X-Razorpay-Signature header.' }), { status: 400, headers: hdrs });

  const rawBody = await req.text();
  const expectedSig = await hmacSha256Hex(rawBody, webhookSecret);
  if (!timingSafeEqualHex(expectedSig, sig)) return new Response(JSON.stringify({ ok: false, error: 'Invalid webhook signature.' }), { status: 400, headers: hdrs });

  if (eventId) {
    if (await kvGet(env, `rzp_wh_evt:${eventId}`)) return new Response(JSON.stringify({ ok: true, duplicate: true }), { status: 200, headers: hdrs });
    await kvPut(env, `rzp_wh_evt:${eventId}`, String(Date.now()));
  }
  const evt = JSON.parse(rawBody || '{}');
  const eventType = String(evt?.event || '');
  const payEntity = evt?.payload?.payment?.entity || {};
  const ordEntity = evt?.payload?.order?.entity || {};
  const orderId = String(payEntity.order_id || ordEntity.id || '').trim();
  const paymentId = String(payEntity.id || '').trim();
  if (!orderId) return new Response(JSON.stringify({ ok: true, ignored: true }), { status: 200, headers: hdrs });
  const orderRaw = await kvGet(env, `rzp_order:${orderId}`);
  if (!orderRaw) return new Response(JSON.stringify({ ok: true, ignored: 'unknown_order' }), { status: 200, headers: hdrs });
  const orderRec = JSON.parse(orderRaw);

  if (eventType === 'payment.failed') {
    if (orderRec.status !== 'PAID') await kvPut(env, `rzp_order:${orderId}`, JSON.stringify({ ...orderRec, status: 'FAILED', paymentId, updatedAtMs: Date.now() }));
    return new Response(JSON.stringify({ ok: true, status: 'FAILED' }), { status: 200, headers: hdrs });
  }
  if (eventType === 'payment.captured' || eventType === 'order.paid') {
    if (orderRec.status === 'PAID') return new Response(JSON.stringify({ ok: true, duplicate: true }), { status: 200, headers: hdrs });
    const plan = TRUSTED_PRO_PLANS[orderRec.planId];
    if (!plan) return new Response(JSON.stringify({ ok: true, ignored: 'unknown_plan' }), { status: 200, headers: hdrs });
    const paidAmt = Number(payEntity.amount || ordEntity.amount_paid || 0);
    if (paidAmt !== Number(orderRec.amount)) return new Response(JSON.stringify({ ok: false, error: 'Webhook amount mismatch.' }), { status: 400, headers: hdrs });
    const { proRecord } = await activateProEntitlementIdempotently(env, {
      uid: orderRec.uid, email: orderRec.email, studentName: orderRec.studentName,
      plan, orderId, paymentId: paymentId || `wh_${orderId}`, amountPaise: orderRec.amount,
    }, fetchImpl);
    await kvPut(env, `rzp_order:${orderId}`, JSON.stringify({ ...orderRec, status: 'PAID', paymentId, verifiedAtMs: Date.now(), proExpiry: proRecord.proExpiry }));
    return new Response(JSON.stringify({ ok: true, proActive: true }), { status: 200, headers: hdrs });
  }
  return new Response(JSON.stringify({ ok: true, ignored: eventType }), { status: 200, headers: hdrs });
}
