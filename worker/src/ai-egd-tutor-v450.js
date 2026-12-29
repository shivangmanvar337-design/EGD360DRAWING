/**
 * EGD Drafting Studio — Smart Cloudflare Worker AI Tutor (v4.5.0)
 * Endpoint: POST /api/ai/egd-tutor
 * - Gemini 2.5 Flash with multi-key failover (GEMINI_API_KEYS pool + GEMINI_API_KEY fallback)
 * - Smart SHA-256 30-day KV cache (`ai_ans_cache:<hash>`) for text-only questions (never caches private photos)
 * - Daily Quota: 15/day Free Student, 50/day Active Pro Student (server-verified entitlement)
 * - Photo Sheet Checker: compressed JPEG evaluation in English + Gujarati (zero photo persistence)
 *
 * Concurrency Note: When env.AI_QUOTA_DO (Durable Object) is bound, quota increments run
 * atomically inside the DO. When only AUTH_KV is bound on free tier, an isolate-level mutex
 * + AUTH_KV persistence is used (KV is eventually consistent across isolates).
 */
import { isAuthorizedAdmin } from './admin-service.js';

export const AI_MODEL_DEFAULT = 'gemini-2.5-flash';
export const AI_CACHE_VERSION = 'v450-egd-tutor-1';
export const AI_CACHE_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days
export const FREE_DAILY_AI_LIMIT = 15;
export const PRO_DAILY_AI_LIMIT = 50;
export const MAX_PHOTO_BYTES = 1_500_000; // ~1.5 MB compressed JPEG

const memKv = new Map();
const inFlightCache = new Map();
const quotaLocks = new Map();

function hasKv(env) {
  return Boolean(env?.AUTH_KV && typeof env.AUTH_KV.get === 'function' && typeof env.AUTH_KV.put === 'function');
}

async function storeGet(env, key) {
  if (hasKv(env)) return await env.AUTH_KV.get(key);
  const hit = memKv.get(key);
  if (!hit) return null;
  if (hit.exp && Date.now() > hit.exp) { memKv.delete(key); return null; }
  return hit.val;
}

async function storePut(env, key, value, ttlSec = 0) {
  if (hasKv(env)) {
    const opts = ttlSec > 0 ? { expirationTtl: ttlSec } : undefined;
    await env.AUTH_KV.put(key, value, opts);
  } else {
    memKv.set(key, { val: value, exp: ttlSec > 0 ? Date.now() + ttlSec * 1000 : 0 });
  }
}

export function normalizeQuestionForCache(text, lang = 'en') {
  const normText = String(text || '').trim().replace(/\s+/g, ' ').toLowerCase();
  const normLang = String(lang || 'en').trim().toLowerCase();
  return `${AI_CACHE_VERSION}|${AI_MODEL_DEFAULT}|${normLang}|${normText}`;
}

export async function buildAiCacheKey(text, lang = 'en') {
  const canonical = normalizeQuestionForCache(text, lang);
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical));
  const hex = Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  return `ai_ans_cache:${hex}`;
}

export function resolveGeminiKeyPool(env = {}) {
  const poolRaw = String(env?.GEMINI_API_KEYS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const single = String(env?.GEMINI_API_KEY || '').trim();
  const merged = single ? [...poolRaw, single] : poolRaw;
  const keys = Array.from(new Set(merged));
  if (keys.length <= 1) return keys;
  const start = Math.floor(Math.random() * keys.length);
  return [...keys.slice(start), ...keys.slice(0, start)];
}

function todayUtcKey() {
  return new Date().toISOString().slice(0, 10);
}

async function isServerVerifiedPro(env, user) {
  if (isAuthorizedAdmin(user, env)) return true;
  if (env?.AI_TEST_IS_PRO === 'true') return true;
  const raw = await storeGet(env, `pro_user:${user.uid}`);
  if (!raw) return false;
  try {
    const u = JSON.parse(raw);
    return Boolean(u.isPro) && Number(u.proExpiryMs || 0) > Date.now();
  } catch (_) {
    return false;
  }
}

async function withQuotaLock(lockKey, fn) {
  const prev = quotaLocks.get(lockKey) || Promise.resolve();
  let release;
  const next = new Promise((r) => { release = r; });
  quotaLocks.set(lockKey, prev.then(() => next));
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

async function getQuotaCount(env, uid) {
  const key = `ai_quota:${uid}:${todayUtcKey()}`;
  const raw = await storeGet(env, key);
  return Number(raw || 0) || 0;
}

async function reserveQuotaAtomically(env, uid, maxLimit) {
  // Prefer Durable Object when bound for strict cross-isolate atomicity
  if (env?.AI_QUOTA_DO && typeof env.AI_QUOTA_DO.idFromName === 'function') {
    const id = env.AI_QUOTA_DO.idFromName(`${uid}:${todayUtcKey()}`);
    const stub = env.AI_QUOTA_DO.get(id);
    const r = await stub.fetch('https://quota.internal/reserve', {
      method: 'POST',
      body: JSON.stringify({ maxLimit })
    });
    return await r.json();
  }
  const key = `ai_quota:${uid}:${todayUtcKey()}`;
  return await withQuotaLock(key, async () => {
    const used = await getQuotaCount(env, uid);
    if (used >= maxLimit) return { allowed: false, used };
    const nextUsed = used + 1;
    await storePut(env, key, String(nextUsed), 2 * 24 * 60 * 60);
    return { allowed: true, used: nextUsed };
  });
}

async function refundQuotaAtomically(env, uid) {
  if (env?.AI_QUOTA_DO && typeof env.AI_QUOTA_DO.idFromName === 'function') {
    const id = env.AI_QUOTA_DO.idFromName(`${uid}:${todayUtcKey()}`);
    await env.AI_QUOTA_DO.get(id).fetch('https://quota.internal/refund', { method: 'POST' });
    return;
  }
  const key = `ai_quota:${uid}:${todayUtcKey()}`;
  await withQuotaLock(key, async () => {
    const used = await getQuotaCount(env, uid);
    if (used > 0) await storePut(env, key, String(used - 1), 2 * 24 * 60 * 60);
  });
}

async function callGeminiWithFailover({ env, contents, fetchImpl = fetch }) {
  const keys = resolveGeminiKeyPool(env);
  if (!keys.length) {
    return { ok: false, status: 503, errorCode: 'AI_KEY_UNAVAILABLE', error: 'AI service is temporarily unavailable.' };
  }
  const model = String(env?.GEMINI_MODEL || AI_MODEL_DEFAULT).trim();
  let lastStatus = 503;

  for (const apiKey of keys) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    try {
      const resp = await fetchImpl(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents,
          generationConfig: { temperature: 0.3, maxOutputTokens: 1200 }
        })
      });
      lastStatus = resp.status;
      if (resp.status === 429 || resp.status === 503) {
        continue; // Failover to next authorized key
      }
      if (!resp.ok) {
        return { ok: false, status: resp.status, errorCode: 'GEMINI_UPSTREAM_ERROR', error: 'Unable to generate AI answer right now.' };
      }
      const data = await resp.json().catch(() => ({}));
      const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n').trim() || '';
      if (!text) {
        return { ok: false, status: 502, errorCode: 'EMPTY_AI_RESPONSE', error: 'AI returned an empty response.' };
      }
      return { ok: true, status: 200, answer: text };
    } catch (_) {
      lastStatus = 504;
      continue;
    }
  }
  return {
    ok: false,
    status: lastStatus === 429 ? 429 : 503,
    errorCode: lastStatus === 429 ? 'RATE_LIMITED' : 'SERVICE_BUSY',
    error: 'AI servers are currently busy. Please retry in a moment.'
  };
}

export const DEFAULT_RECAPTCHA_V3_MIN_SCORE = 0.5;
export const DEFAULT_RECAPTCHA_ALLOWED_HOSTNAMES = [
  'egd360drawing.web.app',
  'egd360drawing.firebaseapp.com',
  'gen-lang-client-0312185195.web.app',
  'gen-lang-client-0312185195.firebaseapp.com'
];
export const DEFAULT_RECAPTCHA_ALLOWED_ACTIONS = ['gtu_ai_tutor', 'egd_ai_tutor'];

const SUBJECT_NAMES = {
  egd: 'Engineering Graphics & Design (BE01000061, BIS SP 46:2003)',
  pps: 'Programming for Problem Solving in ANSI C (BE01R00121)',
  physics: 'Engineering Physics (BE01RR0021)',
  ipdc: 'Integrated Personality Development Course (BE01R00161)',
  bee: 'Basic Electrical Engineering (BE01R00051)',
  maths: 'Engineering Mathematics-I (BE01R00041)'
};

export async function verifyAiRecaptchaV3Token(token, env = {}, fetchImpl = fetch, options = {}) {
  const secret = String(env?.RECAPTCHA_V3_SECRET_KEY || '').trim();
  if (!secret) {
    if (String(env?.RECAPTCHA_V3_REQUIRED || '').toLowerCase() === 'true') {
      return { ok: false, status: 503, errorCode: 'RECAPTCHA_V3_NOT_CONFIGURED', error: 'Server reCAPTCHA v3 verification secret is not configured.' };
    }
    return { ok: true, skipped: true };
  }

  const tok = String(token || '').trim();
  if (!tok) {
    return { ok: false, status: 403, errorCode: 'RECAPTCHA_TOKEN_MISSING', error: 'Missing reCAPTCHA v3 verification token.' };
  }

  const minScoreRaw = Number(env?.RECAPTCHA_V3_MIN_SCORE);
  const minScore = Number.isFinite(minScoreRaw) && minScoreRaw >= 0 && minScoreRaw <= 1
    ? minScoreRaw
    : DEFAULT_RECAPTCHA_V3_MIN_SCORE;

  const allowedHosts = new Set(
    String(env?.RECAPTCHA_V3_ALLOWED_HOSTNAMES || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
  if (!allowedHosts.size) {
    DEFAULT_RECAPTCHA_ALLOWED_HOSTNAMES.forEach((h) => allowedHosts.add(h));
  }

  const optionActions = Array.isArray(options?.allowedActions)
    ? options.allowedActions.map((s) => String(s || '').trim()).filter(Boolean)
    : [];
  const expectedActionsRaw = optionActions.length
    ? optionActions
    : String(env?.RECAPTCHA_V3_EXPECTED_ACTION || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  const allowedActions = new Set(expectedActionsRaw.length ? expectedActionsRaw : DEFAULT_RECAPTCHA_ALLOWED_ACTIONS);

  try {
    // Omit remoteip to avoid Cloudflare IPv6/proxy mismatch in Google siteverify
    const form = new URLSearchParams({ secret, response: tok });
    const verifyRes = await fetchImpl('https://www.google.com/recaptcha/api/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString()
    });
    const data = await verifyRes.json().catch(() => ({}));
    if (!verifyRes.ok || !data.success) {
      return { ok: false, status: 403, errorCode: 'RECAPTCHA_FAILED', error: 'reCAPTCHA verification failed.' };
    }
    const hostname = String(data.hostname || '').trim().toLowerCase();
    if (hostname && !allowedHosts.has(hostname)) {
      return { ok: false, status: 403, errorCode: 'RECAPTCHA_HOSTNAME_MISMATCH', error: 'reCAPTCHA token hostname is not authorized.' };
    }
    const action = String(data.action || '').trim();
    if (action && !allowedActions.has(action)) {
      return { ok: false, status: 403, errorCode: 'RECAPTCHA_ACTION_MISMATCH', error: 'reCAPTCHA token action mismatch.' };
    }
    if (typeof data.score === 'number' && data.score < minScore) {
      return { ok: false, status: 403, errorCode: 'RECAPTCHA_LOW_SCORE', error: 'reCAPTCHA score below threshold.' };
    }
    return { ok: true, score: typeof data.score === 'number' ? data.score : null, hostname, action };
  } catch (_) {
    return { ok: false, status: 503, errorCode: 'RECAPTCHA_VERIFY_UNAVAILABLE', error: 'Unable to verify reCAPTCHA token right now.' };
  }
}

export async function handleEgdAiTutor(req, user, env, hdrs, fetchImpl = fetch) {
  const body = await req.json().catch(() => ({}));
  const question = String(body.question || '').trim();
  const language = String(body.language || body.lang || 'en').trim().toLowerCase();
  const subjectId = String(body.subjectId || 'egd').trim().toLowerCase();
  const markType = ['2m', '4m', '7m'].includes(String(body.markType || '').trim().toLowerCase())
    ? String(body.markType).trim().toLowerCase()
    : '';
  const easyLang = body.easyLang === true;
  const photoBase64 = String(body.photoBase64 || '').trim();
  const photoMime = String(body.photoMimeType || 'image/jpeg').trim().toLowerCase();
  const hasPhoto = photoBase64.length > 0;
  const recaptchaToken = String(body.recaptchaToken || req.headers.get('X-Recaptcha-Token') || '').trim();

  if (!question && !hasPhoto) {
    return new Response(JSON.stringify({ ok: false, errorCode: 'EMPTY_QUESTION', error: 'Please enter an EGD question or attach a sheet photo.' }), { status: 400, headers: hdrs });
  }

  // Server-side reCAPTCHA v3 check (when RECAPTCHA_V3_SECRET_KEY is configured, or fail-closed if RECAPTCHA_V3_REQUIRED=true)
  const rcCheck = await verifyAiRecaptchaV3Token(recaptchaToken, env, fetchImpl);
  if (!rcCheck.ok) {
    return new Response(JSON.stringify({
      ok: false,
      errorCode: rcCheck.errorCode,
      error: rcCheck.error
    }), { status: rcCheck.status || 403, headers: hdrs });
  }

  if (hasPhoto) {
    if (photoMime !== 'image/jpeg' && photoMime !== 'image/jpg') {
      return new Response(JSON.stringify({ ok: false, errorCode: 'INVALID_IMAGE_TYPE', error: 'Photo Sheet Checker accepts compressed JPEG images only.' }), { status: 400, headers: hdrs });
    }
    const cleanB64 = photoBase64.includes(',') ? photoBase64.split(',')[1] : photoBase64;
    const approxBytes = Math.floor((cleanB64.length * 3) / 4);
    if (approxBytes > MAX_PHOTO_BYTES) {
      return new Response(JSON.stringify({ ok: false, errorCode: 'IMAGE_TOO_LARGE', error: 'Please compress your sheet photo below 800px / 1.5MB.' }), { status: 413, headers: hdrs });
    }
  }

  // Server-authoritative Pro check (NEVER trusts client-provided isPro)
  const isPro = await isServerVerifiedPro(env, user);
  const maxLimit = isPro ? PRO_DAILY_AI_LIMIT : FREE_DAILY_AI_LIMIT;

  // Atomically reserve 1 daily quota unit before proceeding
  const reservation = await reserveQuotaAtomically(env, user.uid, maxLimit);
  if (!reservation.allowed) {
    return new Response(JSON.stringify({
      ok: false,
      errorCode: 'DAILY_QUOTA_EXCEEDED',
      error: `Today's AI Quota reached (${reservation.used} / ${maxLimit}).`,
      usedQuota: reservation.used,
      remainingQuota: 0,
      maxLimit,
      isPro,
      cached: false,
      answer: ''
    }), { status: 429, headers: hdrs });
  }

  // Smart SHA-256 30-day KV Cache (text-only questions; NEVER cache private sheet photos)
  const cacheVariant = (subjectId === 'egd' && !markType && !easyLang)
    ? language
    : `${subjectId}|${markType || 'std'}|${easyLang ? '1' : '0'}|${language}`;
  const cacheKey = !hasPhoto ? await buildAiCacheKey(question, cacheVariant) : '';
  if (cacheKey) {
    const cachedAns = await storeGet(env, cacheKey);
    if (cachedAns) {
      return new Response(JSON.stringify({
        ok: true,
        answer: cachedAns,
        cached: true,
        isPro,
        usedQuota: reservation.used,
        remainingQuota: Math.max(0, maxLimit - reservation.used),
        maxLimit
      }), { status: 200, headers: hdrs });
    }
  }

  const subjectLabel = SUBJECT_NAMES[subjectId] || SUBJECT_NAMES.egd;
  const markRule = markType === '2m'
    ? 'Format strictly for 2 marks: crisp definition + formula + 1 key point.'
    : (markType === '7m'
      ? 'Format strictly for 7 marks: Given/Statement, Formula, Step-by-Step Derivation/Solution, and Final Result.'
      : (markType === '4m' ? 'Format strictly for 3-4 marks: core concept + numbered steps + short example.' : ''));
  const langRule = (easyLang || language === 'gu' || language === 'both')
    ? ' Append a short, simple explanation in Gujarati/Hinglish below the English answer while keeping technical terms in English.'
    : '';
  const sysPrompt = hasPhoto
    ? (subjectId === 'egd'
      ? 'You are an expert GTU Engineering Graphics & Design (EGD) professor checking a student drawing sheet photograph. Evaluate: (1) XY line, (2) 2H projection lines, (3) dashed hidden edges, (4) chain center lines, (5) 1:3 dimension arrowheads, (6) a\'/b\' vs a/b notation, (7) view alignment, and (8) neatness. Provide clear actionable feedback in English AND simple Gujarati.'
      : `You are an expert GTU ${subjectLabel} professor analyzing a student's uploaded question/solution photo. Transcribe clearly and give an accurate exam-ready step-by-step solution using LaTeX ($...$ / $$...$$).${markRule ? ' ' + markRule : ''}${langRule}`)
    : (subjectId === 'egd' && !markType && !easyLang
      ? `You are an expert GTU Engineering Graphics & Design (BE01000061) professor. Give a clear, accurate step-by-step engineering drawing explanation${language === 'gu' ? ' in English and simple Gujarati' : ''}.`
      : `You are the GTU Sem-1 Engineering Tutor for ${subjectLabel}. Start directly with the core formula, definition, or answer (zero greetings). Use proper LaTeX ($...$ inline, $$...$$ block, \\frac{a}{b}).${markRule ? ' ' + markRule : ''}${langRule}`);

  const parts = [{ text: `${sysPrompt}\n\nQuestion: ${question || 'Check my engineering drawing sheet photograph.'}` }];
  if (hasPhoto) {
    const cleanB64 = photoBase64.includes(',') ? photoBase64.split(',')[1] : photoBase64;
    parts.push({ inline_data: { mime_type: 'image/jpeg', data: cleanB64 } });
  }
  const contents = [{ role: 'user', parts }];

  let aiRes;
  if (cacheKey && inFlightCache.has(cacheKey)) {
    aiRes = await inFlightCache.get(cacheKey);
  } else {
    const p = callGeminiWithFailover({ env, contents, fetchImpl });
    if (cacheKey) inFlightCache.set(cacheKey, p);
    try {
      aiRes = await p;
    } finally {
      if (cacheKey) inFlightCache.delete(cacheKey);
    }
  }

  if (!aiRes.ok) {
    // Failed requests MUST NOT consume student quota
    await refundQuotaAtomically(env, user.uid);
    const currentUsed = Math.max(0, reservation.used - 1);
    return new Response(JSON.stringify({
      ok: false,
      errorCode: aiRes.errorCode,
      error: aiRes.error,
      usedQuota: currentUsed,
      remainingQuota: Math.max(0, maxLimit - currentUsed),
      maxLimit,
      isPro,
      cached: false,
      answer: ''
    }), { status: aiRes.status || 503, headers: hdrs });
  }

  if (cacheKey) {
    await storePut(env, cacheKey, aiRes.answer, AI_CACHE_TTL_SECONDS);
  }

  return new Response(JSON.stringify({
    ok: true,
    answer: aiRes.answer,
    cached: false,
    isPro,
    usedQuota: reservation.used,
    remainingQuota: Math.max(0, maxLimit - reservation.used),
    maxLimit
  }), { status: 200, headers: hdrs });
}

export function __resetAiTutorStoreForTests() {
  memKv.clear();
  inFlightCache.clear();
  quotaLocks.clear();
}

export async function reserveUserAiQuota(env, user) {
  const isPro = await isServerVerifiedPro(env, user);
  const maxLimit = isPro ? PRO_DAILY_AI_LIMIT : FREE_DAILY_AI_LIMIT;
  const reservation = await reserveQuotaAtomically(env, user.uid, maxLimit);
  return {
    allowed: reservation.allowed,
    isPro,
    tier: isPro ? 'PRO' : 'FREE',
    usedQuota: reservation.used,
    remainingQuota: Math.max(0, maxLimit - reservation.used),
    maxLimit
  };
}

export async function refundUserAiQuota(env, uid) {
  if (!uid) return;
  await refundQuotaAtomically(env, uid);
}
