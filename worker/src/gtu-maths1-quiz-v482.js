/**
 * GTU Study - Sem 1 Maths 1 Quiz Leaderboard Backend Routes (v4.8.2)
 * Fallback + atomic server-side mirror for quizLeaderboard so live ranking
 * works via Worker OAuth even before Firestore client rules are redeployed.
 *
 * Deterministic doc ID: ${quizId}_${uid}
 * Overwrite ONLY when: newScore > oldScore || (newScore === oldScore && newTimeTakenMs < oldTimeTakenMs)
 * Sort strictly: score DESC, timeTakenMs ASC, submittedAt ASC
 */
import { getGoogleOAuthToken } from './firebase-token.js';

const VALID_QUIZ_IDS = new Set([
  'maths1_ch01',
  'maths1_ch02',
  'maths1_ch03',
  'maths1_ch04',
  'maths1_ch05',
  'maths1_full_233'
]);

const QUIZ_MAX_COUNTS = {
  maths1_ch01: 48,
  maths1_ch02: 81,
  maths1_ch03: 67,
  maths1_ch04: 24,
  maths1_ch05: 13,
  maths1_full_233: 233
};

function fsBase(env) {
  const pid = env.FIREBASE_PROJECT_ID || 'gen-lang-client-0312185195';
  const db = env.FIRESTORE_DATABASE_ID || 'ai-studio-android-egd360st-3c2027a5-3bd1-4a49-b5fa-4321c759f4f9';
  return `https://firestore.googleapis.com/v1/projects/${pid}/databases/${db}/documents`;
}

function json(data, status, hdrs) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...(hdrs || {}) }
  });
}

function parseEntry(doc) {
  const f = doc?.fields || {};
  const str = (k) => String(f[k]?.stringValue || '');
  const num = (k) => Number(f[k]?.integerValue ?? f[k]?.doubleValue ?? 0);
  const uid = str('uid') || str('userId');
  const timeTakenMs = num('timeTakenMs') || num('timeTaken');
  return {
    quizId: str('quizId'),
    uid,
    userId: uid,
    displayName: str('displayName') || 'GTU Student',
    score: num('score'),
    totalQuestions: num('totalQuestions'),
    rightCount: num('rightCount'),
    wrongCount: num('wrongCount'),
    unansweredCount: num('unansweredCount'),
    timeTakenMs,
    timeTaken: timeTakenMs,
    submittedAt: num('submittedAt'),
    status: str('status') || 'submitted'
  };
}

function toFields(e) {
  const timeMs = Number(e.timeTakenMs || e.timeTaken || 0);
  const uid = String(e.uid || e.userId || '');
  return {
    quizId: { stringValue: e.quizId },
    uid: { stringValue: uid },
    userId: { stringValue: uid },
    displayName: { stringValue: e.displayName },
    score: { integerValue: String(e.score) },
    totalQuestions: { integerValue: String(e.totalQuestions) },
    rightCount: { integerValue: String(e.rightCount) },
    wrongCount: { integerValue: String(e.wrongCount) },
    unansweredCount: { integerValue: String(e.unansweredCount) },
    timeTakenMs: { integerValue: String(timeMs) },
    timeTaken: { integerValue: String(timeMs) },
    submittedAt: { integerValue: String(e.submittedAt) },
    status: { stringValue: String(e.status || 'submitted') }
  };
}

export function shouldOverwriteLeaderboardEntry(existing, candidate) {
  if (!existing) return true;
  if (candidate.score > existing.score) return true;
  if (candidate.score === existing.score && candidate.timeTakenMs < existing.timeTakenMs) return true;
  return false;
}

export function sortAndRankEntries(entries) {
  const sorted = [...entries].sort((a, b) =>
    (b.score - a.score) ||
    (a.timeTakenMs - b.timeTakenMs) ||
    (a.submittedAt - b.submittedAt)
  );
  return sorted.map((e, i) => ({ ...e, rank: i + 1 }));
}

export async function handleGetQuizLeaderboard(url, user, env, hdrs) {
  const quizId = String(url.searchParams.get('quizId') || '').trim();
  if (!VALID_QUIZ_IDS.has(quizId)) {
    return json({ ok: false, error: 'Invalid quizId.' }, 400, hdrs);
  }
  const token = await getGoogleOAuthToken(env);
  const r = await fetch(`${fsBase(env)}:runQuery`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'quizLeaderboard' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'quizId' },
            op: 'EQUAL',
            value: { stringValue: quizId }
          }
        },
        limit: 500
      }
    })
  });
  if (!r.ok) {
    return json({ ok: false, error: `Leaderboard query failed (HTTP ${r.status})` }, 502, hdrs);
  }
  const rows = await r.json().catch(() => []);
  const entries = [];
  for (const row of (rows || [])) {
    if (row?.document) {
      const e = parseEntry(row.document);
      if (e.quizId === quizId) entries.push(e);
    }
  }
  return json({ ok: true, quizId, entries: sortAndRankEntries(entries) }, 200, hdrs);
}

export async function handlePostQuizLeaderboard(body, user, env, hdrs) {
  if (!user?.uid) return json({ ok: false, error: 'Authentication required.' }, 401, hdrs);
  const quizId = String(body?.quizId || '').trim();
  if (!VALID_QUIZ_IDS.has(quizId)) {
    return json({ ok: false, error: 'Invalid quizId.' }, 400, hdrs);
  }
  const maxQ = QUIZ_MAX_COUNTS[quizId];
  const totalQuestions = Math.round(Number(body?.totalQuestions || maxQ));
  const score = Math.round(Number(body?.score ?? -1));
  const rightCount = Math.round(Number(body?.rightCount ?? score));
  const wrongCount = Math.round(Number(body?.wrongCount ?? 0));
  const unansweredCount = Math.round(Number(body?.unansweredCount ?? 0));
  const timeTakenMs = Math.round(Number(body?.timeTakenMs ?? body?.timeTaken ?? 0));
  const submittedAt = Math.round(Number(body?.submittedAt || Date.now()));

  if (
    totalQuestions !== maxQ ||
    score < 0 || score > maxQ ||
    rightCount !== score ||
    wrongCount < 0 || wrongCount > maxQ ||
    unansweredCount < 0 || unansweredCount > maxQ ||
    (rightCount + wrongCount + unansweredCount) !== totalQuestions ||
    timeTakenMs <= 0 || timeTakenMs > 10800000
  ) {
    return json({ ok: false, error: 'Invalid quiz score payload.' }, 400, hdrs);
  }

  const displayName = String(body?.displayName || user.displayName || user.name || (user.email ? user.email.split('@')[0] : 'GTU Student')).trim().slice(0, 80) || 'GTU Student';
  const entry = {
    quizId,
    uid: user.uid,
    userId: user.uid,
    displayName,
    score,
    totalQuestions,
    rightCount,
    wrongCount,
    unansweredCount,
    timeTakenMs,
    timeTaken: timeTakenMs,
    submittedAt: submittedAt > 0 ? submittedAt : Date.now(),
    status: 'submitted'
  };

  const docId = `${quizId}_${user.uid}`;
  const token = await getGoogleOAuthToken(env);
  const docUrl = `${fsBase(env)}/quizLeaderboard/${encodeURIComponent(docId)}`;

  const existingRes = await fetch(docUrl, { headers: { Authorization: `Bearer ${token}` } });
  const existing = existingRes.ok ? parseEntry(await existingRes.json().catch(() => null)) : null;

  if (!shouldOverwriteLeaderboardEntry(existing, entry)) {
    return json({ ok: true, saved: false, reason: 'not_better', entry: existing }, 200, hdrs);
  }

  const wr = await fetch(docUrl, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: toFields(entry) })
  });
  if (!wr.ok) {
    return json({ ok: false, error: `Failed to save leaderboard entry (HTTP ${wr.status})` }, 502, hdrs);
  }
  return json({ ok: true, saved: true, entry }, 200, hdrs);
}
