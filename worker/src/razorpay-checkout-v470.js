import { issueOfficialPaymentReceipt } from './receipt-service-v460.js';

const MIN_AMOUNT_PAISE = 100;
const PRO_VALIDITY_DAYS = 180;
const memKv = new Map();

function hasKv(env) {
  return Boolean(env?.AUTH_KV && typeof env.AUTH_KV.get === 'function' && typeof env.AUTH_KV.put === 'function');
}
async function kvPut(env, key, val) {
  if (hasKv(env)) await env.AUTH_KV.put(key, String(val));
  else memKv.set(key, String(val));
}
async function kvGet(env, key) {
  if (hasKv(env)) return await env.AUTH_KV.get(key);
  return memKv.has(key) ? memKv.get(key) : null;
}

export async function computeRazorpayHmacSha256(orderId, paymentId, keySecret) {
  const wc = globalThis.crypto || (await import('node:crypto')).webcrypto;
  const enc = new TextEncoder();
  const key = await wc.subtle.importKey('raw', enc.encode(String(keySecret)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sigBuf = await wc.subtle.sign('HMAC', key, enc.encode(`${orderId}|${paymentId}`));
  return Array.from(new Uint8Array(sigBuf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeEqualHex(a, b) {
  const s1 = String(a || '').toLowerCase();
  const s2 = String(b || '').toLowerCase();
  if (!s1 || s1.length !== s2.length) return false;
  let diff = 0;
  for (let i = 0; i < s1.length; i++) diff |= s1.charCodeAt(i) ^ s2.charCodeAt(i);
  return diff === 0;
}

export async function handleRazorpayCreateOrder(req, user, env, hdrs, fetchImpl = fetch) {
  if (!user || !user.uid) {
    return new Response(JSON.stringify({ ok: false, error: 'Authentication required.' }), { status: 401, headers: hdrs });
  }
  const keyId = String(env?.RAZORPAY_KEY_ID || '').trim();
  const keySecret = String(env?.RAZORPAY_KEY_SECRET || '').trim();
  if (!keyId || !keySecret) {
    return new Response(JSON.stringify({ ok: false, error: 'Razorpay credentials not configured on server.' }), { status: 500, headers: hdrs });
  }

  const body = await req.json().catch(() => ({}));
  const amount = Math.round(Number(body?.amount ?? 2000));
  const currency = String(body?.currency || 'INR').trim().toUpperCase();
  const receipt = String(body?.receipt || `egd_pro_${user.uid.slice(0, 12)}_${Date.now()}`).trim().slice(0, 40);

  if (!Number.isFinite(amount) || amount < MIN_AMOUNT_PAISE) {
    return new Response(JSON.stringify({ ok: false, error: 'Minimum amount is 100 paise (₹1).' }), { status: 400, headers: hdrs });
  }

  try {
    const authHeader = 'Basic ' + btoa(`${keyId}:${keySecret}`);
    const rzpResp = await fetchImpl('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: { Authorization: authHeader, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount,
        currency,
        receipt,
        notes: { uid: user.uid, email: user.email || '', product: 'EGD Drafting Studio Pro' },
      }),
    });
    const rzpJson = await rzpResp.json().catch(() => ({}));
    if (rzpResp.status === 401) {
      return new Response(JSON.stringify({ ok: false, error: 'Razorpay authentication failed.' }), { status: 401, headers: hdrs });
    }
    if (!rzpResp.ok || !rzpJson?.id) {
      return new Response(JSON.stringify({ ok: false, error: rzpJson?.error?.description || `Razorpay API error (HTTP ${rzpResp.status})` }), { status: 500, headers: hdrs });
    }

    await kvPut(env, `rzp_order:${rzpJson.id}`, JSON.stringify({
      orderId: rzpJson.id, uid: user.uid, email: user.email || '',
      studentName: user.name || body?.studentName || 'Registered Student',
      amount: rzpJson.amount, currency: rzpJson.currency, receipt: rzpJson.receipt || receipt,
      status: 'CREATED', createdAtMs: Date.now(),
    }));

    return new Response(JSON.stringify({
      ok: true, order_id: rzpJson.id, amount: rzpJson.amount, currency: rzpJson.currency, key_id: keyId,
    }), { status: 200, headers: hdrs });
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: `Razorpay order creation failed: ${err?.message || err}` }), { status: 500, headers: hdrs });
  }
}

export async function handleRazorpayVerifyPayment(req, user, env, hdrs, fetchImpl = fetch) {
  if (!user || !user.uid) {
    return new Response(JSON.stringify({ ok: false, error: 'Authentication required.' }), { status: 401, headers: hdrs });
  }
  const keySecret = String(env?.RAZORPAY_KEY_SECRET || '').trim();
  if (!keySecret) {
    return new Response(JSON.stringify({ ok: false, error: 'Razorpay secret not configured on server.' }), { status: 500, headers: hdrs });
  }

  const body = await req.json().catch(() => ({}));
  const orderId = String(body?.razorpay_order_id || '').trim();
  const paymentId = String(body?.razorpay_payment_id || '').trim();
  const signature = String(body?.razorpay_signature || '').trim();
  if (!orderId || !paymentId || !signature) {
    return new Response(JSON.stringify({ ok: false, verified: false, error: 'Missing required Razorpay payment fields.' }), { status: 400, headers: hdrs });
  }

  const expectedSig = await computeRazorpayHmacSha256(orderId, paymentId, keySecret);
  if (!timingSafeEqualHex(expectedSig, signature)) {
    return new Response(JSON.stringify({ ok: false, verified: false, error: 'Signature verification failed. Payment not marked as paid.' }), { status: 400, headers: hdrs });
  }

  const orderRaw = await kvGet(env, `rzp_order:${orderId}`);
  const orderRec = orderRaw ? JSON.parse(orderRaw) : {};
  const amountInr = Math.max(1, Number(orderRec.amount || 2000) / 100);
  const nowMs = Date.now();
  const proExpiryMs = nowMs + PRO_VALIDITY_DAYS * 86400 * 1000;

  const proRecord = {
    uid: user.uid, email: user.email || orderRec.email || '', isPro: true,
    plan: 'EGD_PRO_RAZORPAY', paymentMethod: 'Razorpay Standard Checkout',
    razorpayOrderId: orderId, razorpayPaymentId: paymentId, amountInr,
    activatedAtMs: nowMs, proExpiryMs, proExpiry: new Date(proExpiryMs).toISOString(),
  };
  await kvPut(env, `pro_user:${user.uid}`, JSON.stringify(proRecord));
  await kvPut(env, `rzp_order:${orderId}`, JSON.stringify({ ...orderRec, status: 'PAID', paymentId, verifiedAtMs: nowMs }));

  let receiptResult = null;
  try {
    receiptResult = await issueOfficialPaymentReceipt(env, {
      uid: user.uid, studentName: user.name || orderRec.studentName || 'Registered Student',
      registeredEmail: user.email || orderRec.email || '', transactionId: paymentId,
      paymentStatus: 'VERIFIED', amountInr, paymentMethod: 'Razorpay Standard Checkout',
      validityDays: PRO_VALIDITY_DAYS, paidAtMs: nowMs, activatedAtMs: nowMs, proExpiryMs, policyAccepted: true,
    }, fetchImpl);
  } catch (_) {}

  return new Response(JSON.stringify({
    ok: true, verified: true, proActive: true, proExpiry: proRecord.proExpiry,
    proExpiryMs, paymentId, orderId, receipt: receiptResult?.receipt || null,
  }), { status: 200, headers: hdrs });
}
