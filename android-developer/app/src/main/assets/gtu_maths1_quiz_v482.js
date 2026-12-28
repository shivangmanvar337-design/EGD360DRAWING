/* ============================================================================
 * GTU STUDY - SEM 1 MATHS 1 — QUIZ & LIVE AUTO-RANK LEADERBOARD (v4.8.2)
 * Gujarati UI Labels + English/KaTeX Stacked Mathematical Notation
 *
 * Uses ALL 233 unique disjoint questions from window.GTU_MATHS1_QUIZ_BANK:
 *   maths1_ch01 (48 Qs, 60 min)  | maths1_ch02 (81 Qs, 90 min)
 *   maths1_ch03 (67 Qs, 75 min)  | maths1_ch04 (24 Qs, 30 min)
 *   maths1_ch05 (13 Qs, 20 min)  | maths1_full_233 (233 Qs, 180 min)
 *
 * Features:
 * - Strict anti-refresh Start-to-Submit timer persisted in localStorage
 *   under activeQuiz_${quizId}_${uid}
 * - Auto-locks & auto-submits at 00:00 with timeTakenMs = maxDurationMs
 * - Instant 0-delay Score, Right/Wrong/Unanswered breakdown & Step Solutions
 * - Stacked KaTeX rendering via bundled offline katex.min.js + katex.min.css
 * - Real-time Firestore quizLeaderboard (onSnapshot + Android REST live poll)
 * - Deterministic doc ID ${quizId}_${uid}, best-attempt overwrite rule, and
 *   strict ranking tie-breaker: score DESC, timeTakenMs ASC, submittedAt ASC
 * - Strictly reuses GTU STUDY SEM 1 sleek dark design system
 * ============================================================================ */
(function initGtuMaths1QuizV482() {
  if (window.__gtuMaths1QuizV482Loaded) return;
  window.__gtuMaths1QuizV482Loaded = true;

  const PROJECT_ID = 'gen-lang-client-0312185195';
  const FS_REST_BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/ai-studio-android-egd360st-3c2027a5-3bd1-4a49-b5fa-4321c759f4f9/documents`;
  const COLLECTION = 'quizLeaderboard';
  const RESULT_CACHE_PREFIX = 'gtu_m1_last_result_';
  const LB_CACHE_PREFIX = 'gtu_m1_lb_cache_';

  const qState = {
    view: 'hub', // 'hub' | 'intro' | 'active' | 'result' | 'leaderboard'
    selectedQuizId: null,
    activeSession: null, // { quizId, uid, startTimeMs, maxDurationMs, answers, currentIndex, submitted }
    lastResult: null,
    reviewFilter: 'all', // 'all' | 'right' | 'wrong' | 'unanswered'
    resultSubTab: 'leaderboard', // 'leaderboard' | 'review'
    showPalette: false,
    leaderboard: [],
    leaderboardStatus: 'idle', // 'idle' | 'loading' | 'live' | 'polling' | 'offline' | 'guest' | 'error'
    leaderboardQuizId: null,
    leaderboardErr: '',
    timerHandle: null,
    lbUnsub: null,
    lbPollHandle: null,
    submitting: false
  };

  function getBank() {
    return window.GTU_MATHS1_QUIZ_BANK || { quizzes: [], questions: [] };
  }
  function getQuiz(quizId) {
    return (getBank().quizzes || []).find((q) => q.quizId === quizId) || null;
  }
  function getQuestionsMap() {
    const map = Object.create(null);
    for (const q of (getBank().questions || [])) map[q.questionId] = q;
    return map;
  }
  function getQuizQuestions(quizId) {
    const quiz = getQuiz(quizId);
    if (!quiz) return [];
    const map = getQuestionsMap();
    return quiz.questionIds.map((id) => map[id]).filter(Boolean);
  }

  function esc(v) {
    return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function toast(msg) {
    if (typeof window.showToast === 'function') window.showToast(msg);
  }

  function getCurrentUser() {
    try {
      const u = (window.STATE && window.STATE.user) || {};
      const fbUser = window.firebase && window.firebase.auth && window.firebase.auth().currentUser;
      const uid = u.uid || (fbUser && fbUser.uid) || '';
      const rawName = u.displayName || u.name || (fbUser && fbUser.displayName) || (u.email ? String(u.email).split('@')[0] : '') || 'GTU Student';
      const displayName = String(rawName).trim().slice(0, 80) || 'GTU Student';
      return { uid, displayName, isSignedIn: Boolean(uid) };
    } catch (_) {
      return { uid: '', displayName: 'GTU Student', isSignedIn: false };
    }
  }
  function getEffectiveUid() {
    const u = getCurrentUser();
    return u.uid || 'guest';
  }
  function getActiveStorageKey(quizId, uid) {
    return `activeQuiz_${quizId}_${uid || getEffectiveUid()}`;
  }

  // ---- Pure grading, timing & leaderboard helpers (shared with tests) ----
  function computeTimeTakenMs(startTimeMs, nowMs, maxDurationMs) {
    const raw = Math.max(1, Number(nowMs || Date.now()) - Number(startTimeMs || Date.now()));
    return Math.min(Number(maxDurationMs || 60000), raw);
  }
  function formatCountdownMMSS(remainingMs) {
    const totalSec = Math.max(0, Math.ceil(Number(remainingMs || 0) / 1000));
    const mm = Math.floor(totalSec / 60);
    const ss = totalSec % 60;
    return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  }
  function formatElapsedMMmSSs(elapsedMs) {
    const totalSec = Math.max(0, Math.round(Number(elapsedMs || 0) / 1000));
    const mm = Math.floor(totalSec / 60);
    const ss = totalSec % 60;
    return `${String(mm).padStart(2, '0')}m ${String(ss).padStart(2, '0')}s`;
  }
  function gradeQuiz(questions, answersMap) {
    let rightCount = 0;
    let wrongCount = 0;
    let unansweredCount = 0;
    const details = [];
    for (const q of questions) {
      const sel = (answersMap && Object.prototype.hasOwnProperty.call(answersMap, q.questionId))
        ? Number(answersMap[q.questionId])
        : null;
      let status = 'unanswered';
      if (sel === null || Number.isNaN(sel) || sel < 0 || sel > 3) {
        unansweredCount++;
      } else if (sel === q.correctIndex) {
        rightCount++;
        status = 'right';
      } else {
        wrongCount++;
        status = 'wrong';
      }
      details.push({
        questionId: q.questionId,
        selectedIndex: status === 'unanswered' ? null : sel,
        correctIndex: q.correctIndex,
        status
      });
    }
    return {
      score: rightCount,
      totalQuestions: questions.length,
      rightCount,
      wrongCount,
      unansweredCount,
      details
    };
  }
  function shouldOverwriteAttempt(existing, candidate) {
    if (!existing) return true;
    const newScore = Number(candidate.score || 0);
    const oldScore = Number(existing.score || 0);
    if (newScore > oldScore) return true;
    if (newScore === oldScore && Number(candidate.timeTakenMs || 0) < Number(existing.timeTakenMs || 0)) return true;
    return false;
  }
  function compareLeaderboardEntries(a, b) {
    const scoreDiff = Number(b.score || 0) - Number(a.score || 0);
    if (scoreDiff !== 0) return scoreDiff;
    const timeDiff = Number(a.timeTakenMs || 0) - Number(b.timeTakenMs || 0);
    if (timeDiff !== 0) return timeDiff;
    return Number(a.submittedAt || 0) - Number(b.submittedAt || 0);
  }
  function assignRanks(entries) {
    const sorted = [...(entries || [])].sort(compareLeaderboardEntries);
    return sorted.map((item, idx) => ({ ...item, rank: idx + 1 }));
  }

  // ---- localStorage persistence ----
  function loadJson(key) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; } catch (_) { return null; }
  }
  function saveJson(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
  }
  function removeKey(key) {
    try { localStorage.removeItem(key); } catch (_) {}
  }
  function getActiveDraft(quizId) {
    const key = getActiveStorageKey(quizId);
    const data = loadJson(key);
    if (!data || typeof data !== 'object' || data.submitted) {
      if (data && data.submitted) removeKey(key);
      return null;
    }
    const startMs = Number(data.startTimeMs);
    const maxMs = Number(data.maxDurationMs);
    if (!Number.isFinite(startMs) || startMs <= 0 || !Number.isFinite(maxMs) || maxMs <= 0 || startMs > Date.now() + 60000) {
      removeKey(key);
      return null;
    }
    const remainingMs = (startMs + maxMs) - Date.now();
    if (remainingMs <= 1000) {
      // Stale expired draft from an earlier abandoned attempt — clear it so opening a quiz starts cleanly
      removeKey(key);
      return null;
    }
    return data;
  }
  function saveActiveDraft(session) {
    if (!session) return;
    saveJson(getActiveStorageKey(session.quizId, session.uid), session);
  }
  function getSavedResult(quizId) {
    return loadJson(`${RESULT_CACHE_PREFIX}${quizId}_${getEffectiveUid()}`);
  }
  function saveResult(res) {
    if (!res || !res.quizId) return;
    saveJson(`${RESULT_CACHE_PREFIX}${res.quizId}_${getEffectiveUid()}`, res);
  }

  // ---- KaTeX Rich Math Renderer ----
  function renderRichMath(text) {
    const src = String(text ?? '');
    if (!src) return '';
    // Split on $$...$$ or $...$
    const parts = [];
    const re = /(\$\$[\s\S]+?\$\$|\$[^$]+?\$)/g;
    let last = 0;
    let m;
    while ((m = re.exec(src)) !== null) {
      if (m.index > last) {
        parts.push(esc(src.slice(last, m.index)).replace(/\n/g, '<br>'));
      }
      const token = m[0];
      const isDisplay = token.startsWith('$$');
      const expr = isDisplay ? token.slice(2, -2) : token.slice(1, -1);
      if (window.katex && typeof window.katex.renderToString === 'function') {
        try {
          parts.push(window.katex.renderToString(expr, {
            displayMode: isDisplay,
            throwOnError: false,
            strict: 'ignore'
          }));
        } catch (_) {
          parts.push(`<span class="m1-math-fallback">${esc(expr)}</span>`);
        }
      } else {
        parts.push(`<span class="m1-math-fallback">${esc(expr)}</span>`);
      }
      last = m.index + token.length;
    }
    if (last < src.length) {
      parts.push(esc(src.slice(last)).replace(/\n/g, '<br>'));
    }
    return parts.join('');
  }

  // ---- Auth & Firestore Dual-Engine Sync (onSnapshot + REST fallback) ----
  async function getIdToken() {
    try {
      if (typeof window.refreshFirebaseIdTokenForFcm === 'function') {
        const t = await window.refreshFirebaseIdTokenForFcm(false);
        if (t) return t;
      }
    } catch (_) {}
    try {
      if (window.firebase && window.firebase.auth && window.firebase.auth().currentUser) {
        return await window.firebase.auth().currentUser.getIdToken(false);
      }
    } catch (_) {}
    return (window.STATE && window.STATE.user && window.STATE.user.idToken)
      || localStorage.getItem('egd_id_token')
      || localStorage.getItem('egd_fb_id_token')
      || '';
  }

  function hasCompatFirestore() {
    // Project uses named Firestore database ai-studio-android-*; compat SDK defaults to (default).
    // Use authenticated Firestore REST API targeting the named database directly unless overridden.
    if (!window.__useCompatDefaultFirestoreForQuiz) return false;
    try {
      return Boolean(
        window.firebase
        && typeof window.firebase.firestore === 'function'
        && window.firebase.apps
        && window.firebase.apps.length > 0
        && window.firebase.auth
        && window.firebase.auth().currentUser
      );
    } catch (_) {
      return false;
    }
  }

  function fromFsRestDoc(doc) {
    if (!doc || !doc.fields) return null;
    const f = doc.fields;
    const str = (k) => (f[k] && f[k].stringValue) || '';
    const num = (k) => {
      if (!f[k]) return 0;
      if (f[k].integerValue !== undefined) return Number(f[k].integerValue);
      if (f[k].doubleValue !== undefined) return Number(f[k].doubleValue);
      return 0;
    };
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

  function toFsRestFields(entry) {
    const uid = String(entry.uid || entry.userId || '');
    const timeMs = Math.round(Number(entry.timeTakenMs || entry.timeTaken || 0));
    return {
      quizId: { stringValue: String(entry.quizId) },
      uid: { stringValue: uid },
      userId: { stringValue: uid },
      displayName: { stringValue: String(entry.displayName || 'GTU Student').slice(0, 80) },
      score: { integerValue: String(Math.round(entry.score)) },
      totalQuestions: { integerValue: String(Math.round(entry.totalQuestions)) },
      rightCount: { integerValue: String(Math.round(entry.rightCount)) },
      wrongCount: { integerValue: String(Math.round(entry.wrongCount)) },
      unansweredCount: { integerValue: String(Math.round(entry.unansweredCount)) },
      timeTakenMs: { integerValue: String(timeMs) },
      timeTaken: { integerValue: String(timeMs) },
      submittedAt: { integerValue: String(Math.round(entry.submittedAt)) },
      status: { stringValue: String(entry.status || 'submitted') }
    };
  }

  const WORKER_BASE = () => (window.EGD_FCM_WORKER_URL || 'https://egd-pro-fcm-backend.shivangmanvar337.workers.dev');
  const RTDB_BASE = 'https://gen-lang-client-0312185195-default-rtdb.firebaseio.com';

  function isQuizDevUser() {
    try {
      if (String(window.EGD_APP_CHANNEL || '').toLowerCase() === 'student') return false;
      const u = (window.STATE && window.STATE.user) || {};
      return u.uid === 'wndMxxj8LmOGBYkJX7gklU9J9ty1' && u.backendAdminVerified === true;
    } catch (_) { return false; }
  }

  async function saveScoreViaRtdb(payload) {
    const token = await getIdToken();
    if (!token || !payload.uid) return { saved: false, reason: 'no_token' };
    const url = `${RTDB_BASE}/quizLeaderboard/${encodeURIComponent(payload.quizId)}/${encodeURIComponent(payload.uid)}.json?auth=${encodeURIComponent(token)}`;
    try {
      const g = await fetch(url);
      if (!g.ok && g.status !== 404) return { saved: false, reason: 'rtdb_' + g.status };
      const existing = g.ok ? await g.json().catch(() => null) : null;
      if (existing && !shouldOverwriteAttempt(existing, payload)) {
        return { saved: false, reason: 'not_better', existing };
      }
      const p = await fetch(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (p.ok) return { saved: true, method: 'rtdb' };
      return { saved: false, reason: 'rtdb_' + p.status };
    } catch (_) {
      return { saved: false, reason: 'rtdb_net' };
    }
  }

  async function fetchLeaderboardViaRtdb(quizId) {
    const token = await getIdToken();
    if (!token) return false;
    try {
      const r = await fetch(`${RTDB_BASE}/quizLeaderboard/${encodeURIComponent(quizId)}.json?auth=${encodeURIComponent(token)}`);
      if (!r.ok) return false;
      const obj = await r.json().catch(() => null);
      const entries = obj && typeof obj === 'object'
        ? Object.values(obj).filter((x) => x && typeof x === 'object' && x.quizId === quizId)
        : [];
      applyLeaderboardEntries(quizId, entries, 'polling');
      return true;
    } catch (_) {
      return false;
    }
  }

  async function saveScoreViaWorker(payload) {
    const token = await getIdToken();
    if (!token) return { saved: false, reason: 'no_token' };
    try {
      const r = await fetch(`${WORKER_BASE()}/api/quiz/leaderboard`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.ok) {
        return { saved: Boolean(d.saved), reason: d.reason || (d.saved ? 'worker' : 'not_better'), method: 'worker' };
      }
      return saveScoreViaRtdb(payload);
    } catch (_) {
      return saveScoreViaRtdb(payload);
    }
  }

  async function fetchLeaderboardViaWorker(quizId) {
    const token = await getIdToken();
    if (!token) return false;
    try {
      const r = await fetch(`${WORKER_BASE()}/api/quiz/leaderboard?quizId=${encodeURIComponent(quizId)}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!r.ok) return false;
      const d = await r.json().catch(() => ({}));
      if (d && d.ok && Array.isArray(d.entries)) {
        applyLeaderboardEntries(quizId, d.entries, 'polling');
        return true;
      }
      return false;
    } catch (_) {
      return false;
    }
  }

  async function saveScoreToFirestore(entry) {
    const user = getCurrentUser();
    if (!user.isSignedIn) {
      return { saved: false, reason: 'guest' };
    }
    const docId = `${entry.quizId}_${user.uid}`;
    const payload = {
      quizId: entry.quizId,
      uid: user.uid,
      userId: user.uid,
      displayName: user.displayName,
      score: Math.round(entry.score),
      totalQuestions: Math.round(entry.totalQuestions),
      rightCount: Math.round(entry.rightCount),
      wrongCount: Math.round(entry.wrongCount),
      unansweredCount: Math.round(entry.unansweredCount),
      timeTakenMs: Math.max(1, Math.round(entry.timeTakenMs)),
      timeTaken: Math.max(1, Math.round(entry.timeTakenMs)),
      submittedAt: Math.round(entry.submittedAt),
      status: 'submitted'
    };

    // Try RTDB first (zero Spark 429 Firestore read quota burn), then Worker, then Firestore REST
    const rtdbRes = await saveScoreViaRtdb(payload);
    if (rtdbRes.saved || rtdbRes.reason === 'not_better') return rtdbRes;

    const wkRes = await saveScoreViaWorker(payload);
    if (wkRes.saved || wkRes.reason === 'not_better') return wkRes;

    // Native Firestore SDK path (optional override)
    if (hasCompatFirestore()) {
      try {
        const db = window.firebase.firestore();
        const ref = db.collection(COLLECTION).doc(docId);
        const snap = await ref.get();
        const existing = snap.exists ? snap.data() : null;
        if (!shouldOverwriteAttempt(existing, payload)) {
          return { saved: false, reason: 'not_better', existing };
        }
        await ref.set(payload, { merge: false });
        return { saved: true, method: 'sdk' };
      } catch (err) {
        console.warn('[Quiz LB] Compat SDK save failed:', err);
      }
    }

    // Authenticated Named Firestore REST fallback
    const token = await getIdToken();
    if (!token) return { saved: false, reason: 'no_token' };
    const docUrl = `${FS_REST_BASE}/${COLLECTION}/${encodeURIComponent(docId)}`;
    try {
      const getRes = await fetch(docUrl, { headers: { Authorization: `Bearer ${token}` } });
      if (getRes.status === 403 || getRes.status === 401 || getRes.status === 429) {
        console.warn('[Quiz LB] Firestore REST get status:', getRes.status);
        return { saved: false, reason: 'http_' + getRes.status };
      }
      let existing = null;
      if (getRes.ok) existing = fromFsRestDoc(await getRes.json());
      if (!shouldOverwriteAttempt(existing, payload)) {
        return { saved: false, reason: 'not_better', existing };
      }
      const patchRes = await fetch(docUrl, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: toFsRestFields(payload) })
      });
      if (patchRes.ok) return { saved: true, method: 'rest' };
      console.warn('[Quiz LB] Firestore REST patch status:', patchRes.status);
      return { saved: false, reason: 'http_' + patchRes.status };
    } catch (err) {
      console.warn('[Quiz LB] Save network error:', err);
      return { saved: false, reason: 'network' };
    }
  }

  function stopLeaderboardListeners() {
    if (typeof qState.lbUnsub === 'function') {
      try { qState.lbUnsub(); } catch (_) {}
      qState.lbUnsub = null;
    }
    if (qState.lbPollHandle) {
      clearInterval(qState.lbPollHandle);
      qState.lbPollHandle = null;
    }
  }

  function applyLeaderboardEntries(quizId, rawEntries, status) {
    const normalized = rawEntries
      .filter((e) => e && e.quizId === quizId)
      .map((e) => ({
        ...e,
        uid: e.uid || e.userId || '',
        userId: e.userId || e.uid || '',
        timeTakenMs: Number(e.timeTakenMs || e.timeTaken || 0),
        timeTaken: Number(e.timeTakenMs || e.timeTaken || 0),
        status: e.status || 'submitted'
      }));
    const ranked = assignRanks(normalized);
    qState.leaderboard = ranked;
    qState.leaderboardQuizId = quizId;
    qState.leaderboardStatus = status;
    qState.leaderboardErr = '';
    saveJson(`${LB_CACHE_PREFIX}${quizId}`, ranked);
    if (qState.view === 'result' || qState.view === 'leaderboard') {
      updateLiveLeaderboardSlots();
    }
  }

  async function fetchLeaderboardViaRest(quizId) {
    const token = await getIdToken();
    if (!token) {
      qState.leaderboardStatus = getCurrentUser().isSignedIn ? 'offline' : 'guest';
      qState.leaderboardErr = '';
      updateLiveLeaderboardSlots();
      return;
    }
    // 1. Try RTDB first (fast, zero Firestore 429 read quota burn)
    if (await fetchLeaderboardViaRtdb(quizId)) return;
    // 2. Try Worker OAuth endpoint
    if (await fetchLeaderboardViaWorker(quizId)) return;
    // 3. Try Named Firestore REST query (single equality filter, sorted client-side — zero index failures)
    try {
      const r = await fetch(`${FS_REST_BASE}:runQuery`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: COLLECTION }],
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
        console.warn(`[Quiz LB] Backend leaderboard unavailable (HTTP ${r.status}).`);
        qState.leaderboardStatus = 'unavailable';
        qState.leaderboardErr = 'લાઇવ રેન્કિંગ સર્વર અત્યારે ઉપલબ્ધ નથી — તમારો સ્કોર અને સમય આ ઉપકરણમાં સુરક્ષિત છે.';
        updateLiveLeaderboardSlots();
        return;
      }
      const rows = await r.json();
      const parsed = [];
      for (const row of (rows || [])) {
        if (row && row.document) {
          const item = fromFsRestDoc(row.document);
          if (item && item.quizId === quizId) parsed.push(item);
        }
      }
      applyLeaderboardEntries(quizId, parsed, 'polling');
    } catch (err) {
      console.warn('[Quiz LB] REST leaderboard network error:', err);
      qState.leaderboardStatus = 'offline';
      qState.leaderboardErr = '';
      updateLiveLeaderboardSlots();
    }
  }

  function subscribeLeaderboard(quizId) {
    stopLeaderboardListeners();
    qState.leaderboardQuizId = quizId;
    const cached = loadJson(`${LB_CACHE_PREFIX}${quizId}`);
    if (Array.isArray(cached) && cached.length) {
      qState.leaderboard = assignRanks(cached);
    } else {
      qState.leaderboard = [];
    }
    qState.leaderboardStatus = 'loading';
    qState.leaderboardErr = '';

    if (!getCurrentUser().isSignedIn) {
      qState.leaderboardStatus = 'guest';
      return;
    }

    if (hasCompatFirestore()) {
      try {
        const db = window.firebase.firestore();
        qState.lbUnsub = db.collection(COLLECTION)
          .where('quizId', '==', quizId)
          .onSnapshot(
            (snap) => {
              const items = [];
              snap.forEach((doc) => {
                const d = doc.data();
                if (d) items.push(d);
              });
              applyLeaderboardEntries(quizId, items, 'live');
            },
            (err) => {
              console.warn('Quiz leaderboard onSnapshot error, falling back to REST:', err);
              fetchLeaderboardViaRest(quizId);
              qState.lbPollHandle = setInterval(() => fetchLeaderboardViaRest(quizId), 5000);
            }
          );
        return;
      } catch (err) {
        console.warn('onSnapshot setup failed, using REST polling:', err);
      }
    }

    // Android WebView / non-SDK live polling fallback
    fetchLeaderboardViaRest(quizId);
    qState.lbPollHandle = setInterval(() => fetchLeaderboardViaRest(quizId), 5000);
  }

  // ---- Styling (reuses GTU STUDY SEM 1 dark theme) ----
  function injectStyles() {
    if (document.getElementById('gtuMaths1QuizStyles')) return;
    const st = document.createElement('style');
    st.id = 'gtuMaths1QuizStyles';
    st.textContent = `
      .m1-hero {
        border-radius: 18px; padding: 18px; margin-bottom: 14px;
        background: linear-gradient(135deg, #1E1B4B 0%, #831843 52%, #0F172A 100%);
        border: 1px solid rgba(236, 72, 153, 0.38);
      }
      .m1-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-top: 12px; }
      @media (max-width: 640px) { .m1-grid { grid-template-columns: 1fr; } }
      .m1-stat-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin: 12px 0; }
      @media (max-width: 580px) { .m1-stat-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
      .m1-stat-card {
        background: #0F172A; border: 1px solid rgba(148,163,184,0.18);
        border-radius: 14px; padding: 12px; text-align: center;
      }
      .m1-stat-val { font-size: 20px; font-weight: 900; color: #F8FAFC; margin-top: 3px; }
      .m1-stat-lbl { font-size: 10.5px; color: #94A3B8; font-weight: 700; line-height: 1.3; }
      .m1-sticky-timer {
        position: sticky; top: 0; z-index: 20;
        display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
        background: rgba(7, 13, 25, 0.96); backdrop-filter: blur(10px);
        border-bottom: 1px solid rgba(148,163,184,0.2);
        padding: 10px 12px; margin: 0 -14px 12px;
      }
      .m1-timer-pill {
        display: inline-flex; align-items: center; gap: 6px;
        background: rgba(14,165,233,0.16); color: #38BDF8;
        border: 1px solid rgba(56,189,248,0.4); border-radius: 999px;
        padding: 6px 12px; font-size: 13.5px; font-weight: 900; font-variant-numeric: tabular-nums;
      }
      .m1-timer-pill.danger {
        background: rgba(239,68,68,0.22); color: #FCA5A5;
        border-color: rgba(239,68,68,0.75); animation: m1Pulse 1s infinite;
      }
      @keyframes m1Pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.65; } }
      .m1-q-card {
        background: #0F172A; border: 1px solid rgba(148,163,184,0.22);
        border-radius: 16px; padding: 16px; margin-bottom: 12px;
      }
      .m1-q-text {
        font-size: 15px; line-height: 1.85; color: #F8FAFC; font-weight: 600;
        overflow-x: auto; padding: 6px 0;
      }
      .m1-q-text .katex, .m1-opt .katex, .m1-sol .katex { font-size: 1.06em; }
      .m1-opt {
        display: flex; align-items: flex-start; gap: 11px; width: 100%; text-align: left;
        background: #0B1220; border: 1.5px solid rgba(148,163,184,0.22); color: #E2E8F0;
        border-radius: 13px; padding: 12px 13px; margin-top: 9px; cursor: pointer;
        font-size: 14px; line-height: 1.65; transition: border-color 0.14s, background 0.14s;
        overflow-x: auto;
      }
      .m1-opt:hover { border-color: rgba(56,189,248,0.55); }
      .m1-opt.selected { border-color: #38BDF8; background: rgba(14,165,233,0.16); color: #F8FAFC; }
      .m1-opt.correct { border-color: #10B981; background: rgba(16,185,129,0.16); color: #D1FAE5; }
      .m1-opt.wrong { border-color: #EF4444; background: rgba(239,68,68,0.16); color: #FEE2E2; }
      .m1-opt-key {
        flex-shrink: 0; width: 26px; height: 26px; border-radius: 8px;
        display: inline-flex; align-items: center; justify-content: center;
        background: rgba(148,163,184,0.16); font-size: 12px; font-weight: 900; color: #E2E8F0;
      }
      .m1-opt.selected .m1-opt-key { background: #38BDF8; color: #041221; }
      .m1-opt.correct .m1-opt-key { background: #10B981; color: #052E16; }
      .m1-opt.wrong .m1-opt-key { background: #EF4444; color: #450A0A; }
      .m1-sol {
        margin-top: 10px; padding: 12px 13px; border-radius: 12px;
        background: rgba(2,6,23,0.75); border-left: 3px solid #38BDF8;
        font-size: 13px; line-height: 1.9; color: #CBD5E1; overflow-x: auto;
      }
      .m1-pal-grid {
        display: grid; grid-template-columns: repeat(auto-fill, minmax(38px, 1fr)); gap: 6px;
        background: #0B1220; border: 1px solid rgba(148,163,184,0.2); border-radius: 14px;
        padding: 10px; margin-bottom: 12px; max-height: 220px; overflow-y: auto;
      }
      .m1-pal-btn {
        height: 34px; border-radius: 8px; border: 1px solid rgba(148,163,184,0.24);
        background: #0F172A; color: #94A3B8; font-size: 11.5px; font-weight: 800; cursor: pointer;
      }
      .m1-pal-btn.ans { background: rgba(16,185,129,0.2); border-color: rgba(16,185,129,0.55); color: #6EE7B7; }
      .m1-pal-btn.cur { border-color: #38BDF8; box-shadow: 0 0 0 2px rgba(56,189,248,0.35); color: #F8FAFC; }
      .m1-lb-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
      .m1-lb-table th {
        text-align: left; padding: 9px 8px; color: #94A3B8; font-size: 11px;
        border-bottom: 1px solid rgba(148,163,184,0.2); font-weight: 800;
      }
      .m1-lb-table td {
        padding: 10px 8px; border-bottom: 1px solid rgba(148,163,184,0.12); color: #E2E8F0;
      }
      .m1-lb-row-me {
        background: rgba(14,165,233,0.16) !important;
        box-shadow: inset 3px 0 0 #38BDF8;
      }
      .m1-math-fallback { font-family: Georgia, serif; font-style: italic; color: #E0F2FE; }
      .katex-display { overflow-x: auto; overflow-y: hidden; padding: 4px 0; }
      .gtu-m1-promo {
        display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;
        margin: 14px 0 4px; padding: 14px 16px; border-radius: 16px; cursor: pointer;
        background: linear-gradient(135deg, rgba(236,72,153,0.18) 0%, rgba(139,92,246,0.18) 100%);
        border: 1px solid rgba(236,72,153,0.45);
      }
    `;
    document.head.appendChild(st);
  }

  function markHubInQuizMode() {
    const hub = window.GTU_SUBJECTS_HUB;
    if (!hub) return;
    if (typeof hub.pauseBannerCarousel === 'function') hub.pauseBannerCarousel();
    if (typeof hub.setExternalView === 'function') hub.setExternalView('QUIZ');
    else if (typeof hub.getState === 'function') hub.getState().view = 'QUIZ';
  }

  function ensureOverlay() {
    injectStyles();
    markHubInQuizMode();
    const hub = window.GTU_SUBJECTS_HUB;
    let ov = document.getElementById('gtuSubjectsOverlay');
    if (!ov && hub && typeof hub.openSubjectsHomeScreen === 'function') {
      hub.openSubjectsHomeScreen();
      markHubInQuizMode();
      ov = document.getElementById('gtuSubjectsOverlay');
    }
    if (ov) {
      ov.style.display = '';
      ov.classList.add('gtu-open');
      document.body.classList.add('gtu-subjects-open');
      document.body.style.overflow = 'hidden';
    }
    return ov;
  }

  function stopBackgroundTasks() {
    stopQuizTimer();
    stopLeaderboardListeners();
  }

  function stopQuizTimer() {
    if (qState.timerHandle) {
      clearInterval(qState.timerHandle);
      qState.timerHandle = null;
    }
  }

  function startQuizTimer() {
    stopQuizTimer();
    const tick = () => {
      const s = qState.activeSession;
      if (!s || s.submitted || !s.isStarted || !s.questionsLoaded || qState.isLoading || qState.view !== 'active') {
        if (qState.view !== 'active' || (s && s.submitted)) stopQuizTimer();
        return;
      }
      const startMs = Number(s.startTimeMs);
      const maxMs = Number(s.maxDurationMs);
      if (!Number.isFinite(startMs) || startMs <= 0 || !Number.isFinite(maxMs) || maxMs <= 0) {
        return;
      }
      const elapsedMs = Date.now() - startMs;
      const rem = (startMs + maxMs) - Date.now();
      const pill = document.getElementById('m1TimerPill');
      const txt = document.getElementById('m1TimerVal');
      if (txt) txt.textContent = formatCountdownMMSS(rem);
      if (pill) pill.classList.toggle('danger', rem < 120000);
      // Grace guard: never auto-submit during the first 1000ms of a fresh start
      if (elapsedMs >= 1000 && rem <= 0) {
        stopQuizTimer();
        submitActiveQuiz(true);
      }
    };
    tick();
    qState.timerHandle = setInterval(tick, 1000);
  }

  function backToMathsOrHome() {
    stopQuizTimer();
    stopLeaderboardListeners();
    if (window.GTU_SUBJECTS_HUB && typeof window.GTU_SUBJECTS_HUB.openSubject === 'function') {
      window.GTU_SUBJECTS_HUB.openSubject('maths');
    } else if (typeof window.openSubjectsHomeScreen === 'function') {
      window.openSubjectsHomeScreen();
    }
  }

  // ---- Navigation Entries ----
  function openMaths1QuizHub() {
    stopQuizTimer();
    stopLeaderboardListeners();
    markHubInQuizMode();
    qState.isLoading = false;
    qState.view = 'hub';
    qState.selectedQuizId = null;
    renderQuizHub();
  }

  function openQuizIntro(quizId) {
    stopQuizTimer();
    stopLeaderboardListeners();
    markHubInQuizMode();
    // Never auto-submit on opening intro — getActiveDraft automatically clears stale/expired keys
    getActiveDraft(quizId);
    qState.isLoading = false;
    qState.selectedQuizId = quizId;
    qState.view = 'intro';
    renderQuizIntro();
  }

  function startOrResumeQuiz(quizId) {
    markHubInQuizMode();
    const quiz = getQuiz(quizId);
    if (!quiz) {
      console.warn('[Quiz] Quiz metadata missing for:', quizId);
      qState.selectedQuizId = quizId;
      qState.view = 'active';
      renderActiveQuiz();
      return;
    }
    const questions = getQuizQuestions(quizId);
    const uid = getEffectiveUid();
    let session = getActiveDraft(quizId);
    if (!session) {
      // Fresh attempt — clear any leftover stale timer key and initialize startTimeMs cleanly
      removeKey(getActiveStorageKey(quizId, uid));
      session = {
        quizId,
        uid,
        startTimeMs: Date.now(),
        maxDurationMs: Math.max(60000, Number(quiz.maxDurationMs || quiz.timeLimitMin * 60000 || 1800000)),
        answers: {},
        currentIndex: 0,
        submitted: false,
        isStarted: true,
        questionsLoaded: questions.length > 0
      };
      if (questions.length > 0) saveActiveDraft(session);
    } else {
      session.isStarted = true;
      session.questionsLoaded = questions.length > 0;
    }
    qState.isLoading = false;
    qState.selectedQuizId = quizId;
    qState.activeSession = session;
    qState.view = 'active';
    qState.showPalette = false;
    renderActiveQuiz();
    if (questions.length > 0) startQuizTimer();
  }

  function openStandaloneLeaderboard(quizId) {
    stopQuizTimer();
    markHubInQuizMode();
    qState.selectedQuizId = quizId;
    qState.view = 'leaderboard';
    subscribeLeaderboard(quizId);
    renderStandaloneLeaderboard();
  }

  // ---- Submit & Grade ----
  async function submitActiveQuiz(isAutoSubmit = false) {
    if (qState.submitting) return;
    const session = qState.activeSession;
    if (!session || session.submitted) return;
    const quiz = getQuiz(session.quizId);
    if (!quiz) return;
    qState.submitting = true;
    stopQuizTimer();

    try {
      const questions = getQuizQuestions(quiz.quizId);
      const timeTakenMs = isAutoSubmit
        ? session.maxDurationMs
        : computeTimeTakenMs(session.startTimeMs, Date.now(), session.maxDurationMs);
      const graded = gradeQuiz(questions, session.answers);
      const user = getCurrentUser();
      const submittedAt = Date.now();

      session.submitted = true;
      session.timeTakenMs = timeTakenMs;
      session.submittedAt = submittedAt;
      removeKey(getActiveStorageKey(quiz.quizId, session.uid));

      const resultObj = {
        quizId: quiz.quizId,
        quizTitle: quiz.title,
        gujaratiTitle: quiz.gujaratiTitle,
        uid: user.uid || 'guest',
        displayName: user.displayName,
        score: graded.score,
        totalQuestions: graded.totalQuestions,
        rightCount: graded.rightCount,
        wrongCount: graded.wrongCount,
        unansweredCount: graded.unansweredCount,
        timeTakenMs,
        submittedAt,
        isAutoSubmit,
        answers: { ...(session.answers || {}) },
        details: graded.details,
        syncStatus: 'saving'
      };
      qState.lastResult = resultObj;
      qState.activeSession = null;
      qState.reviewFilter = 'all';
      qState.resultSubTab = 'leaderboard';
      qState.view = 'result';
      saveResult(resultObj);

      // Render immediately (0 delay!)
      renderResultDashboard();
      if (isAutoSubmit) {
        toast('⏰ સમય સમાપ્ત! ટેસ્ટ ઓટો-સબમિટ થઈ ગયો છે.');
      } else {
        toast(`✅ સબમિટ થયું! કુલ ગુણ: ${graded.score} / ${graded.totalQuestions}`);
      }

      // Start live leaderboard listener + submit best attempt
      subscribeLeaderboard(quiz.quizId);
      const saveRes = await saveScoreToFirestore(resultObj);
      resultObj.syncStatus = saveRes.saved
        ? 'updated'
        : (saveRes.reason === 'not_better' ? 'kept_best' : (saveRes.reason === 'guest' ? 'guest' : 'offline'));
      saveResult(resultObj);
      updateLiveLeaderboardSlots();
      // Refresh REST snapshot immediately after write
      if (!hasCompatFirestore() && getCurrentUser().isSignedIn) {
        fetchLeaderboardViaRest(quiz.quizId);
      }
    } finally {
      qState.submitting = false;
    }
  }

  // ---- Screen Renderers ----
  function renderQuizHub() {
    const ov = ensureOverlay();
    const bank = getBank();
    const quizzes = bank.quizzes || [];
    const bNav = window.GTU_ADMIN_MONETIZATION ? window.GTU_ADMIN_MONETIZATION.renderBottomNav('quiz') : '';

    const cardsHtml = quizzes.map((qz) => {
      const isFull = qz.quizId === 'maths1_full_233';
      const draft = getActiveDraft(qz.quizId);
      const last = getSavedResult(qz.quizId);
      const borderCol = isFull ? 'rgba(250,204,21,0.55)' : 'rgba(236,72,153,0.34)';
      const bgStyle = isFull
        ? 'background:linear-gradient(135deg,#1E1B4B 0%,#4C1D95 55%,#0F172A 100%);'
        : '';
      const statusBadge = draft
        ? `<span class="gtu-badge" style="background:rgba(245,158,11,0.22);color:#FCD34D;">⏳ ચાલુ ટેસ્ટ</span>`
        : (last ? `<span class="gtu-badge gtu-free">શ્રેષ્ઠ: ${last.score}/${last.totalQuestions}</span>` : `<span class="gtu-badge gtu-code">નવો ટેસ્ટ</span>`);
      return `
        <div class="gtu-card" style="border-color:${borderCol};${bgStyle}${isFull ? 'grid-column:1/-1;' : ''}">
          <div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
              <span class="gtu-badge" style="background:rgba(236,72,153,0.2);color:#F9A8D4;">${esc(qz.chapter === 'all' ? 'MASTER TEST' : qz.chapter.toUpperCase())}</span>
              ${statusBadge}
            </div>
            <div style="font-size:15px;font-weight:900;color:#F8FAFC;line-height:1.35;">${esc(qz.gujaratiTitle)}</div>
            <div style="font-size:12px;color:#CBD5E1;margin-top:3px;font-weight:600;">${esc(qz.title)}</div>
            <div style="display:flex;gap:10px;flex-wrap:wrap;font-size:11.5px;color:#94A3B8;font-weight:700;margin:10px 0 12px;">
              <span>📝 ${qz.questionIds.length} પ્રશ્નો</span>
              <span>⏱ ${qz.timeLimitMin} મિનિટ</span>
              <span>📄 ${esc(qz.slideRange)}</span>
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="gtu-mini-btn primary" style="flex:1;padding:9px 12px;font-size:12.5px;" data-m1-open="${esc(qz.quizId)}">
              ${draft ? '▶ ચાલુ રાખો (Resume)' : 'ટેસ્ટ શરૂ કરો (Start)'}
            </button>
            <button class="gtu-mini-btn" style="padding:9px 12px;font-size:12.5px;" data-m1-lb="${esc(qz.quizId)}">🏆 રેન્ક</button>
          </div>
        </div>
      `;
    }).join('');

    ov.innerHTML = `
      <div class="gtu-shell" style="padding-bottom:108px;">
        <div class="gtu-topbar">
          <button class="gtu-back-pill" id="m1BackBtn">← Maths 1</button>
          <div style="text-align:right;min-width:0;">
            <div style="font-size:14px;font-weight:900;color:#F8FAFC;">GTU Study - Sem 1 Maths 1</div>
            <div style="font-size:10.5px;color:#F9A8D4;font-weight:700;">${bank.totalUniqueQuestions || 233} Unique Qs • Zero Repetition</div>
          </div>
        </div>

        <div class="m1-hero">
          <div class="gtu-badge" style="background:rgba(255,255,255,0.16);color:#F8FAFC;margin-bottom:8px;">SLIDES 1–251 • VERIFIED KaTeX BANK</div>
          <div style="font-size:20px;font-weight:900;color:#F8FAFC;line-height:1.25;">Maths 1 ક્વિઝ અને લાઇવ ઓટો-રેન્ક</div>
          <div style="font-size:12.5px;color:#E2E8F0;margin-top:6px;line-height:1.5;">
            ૪૮ + ૮૧ + ૬૭ + ૨૪ + ૧૩ = <strong>233</strong> અલગ-અલગ પ્રશ્નો (Zero Overlap).
            બધા Slide 251 સુધારા અને ઊભાં અપૂર્ણાંક (Stacked KaTeX) સાથે!
          </div>
        </div>

        <div class="m1-grid">${cardsHtml}</div>
      </div>
      ${bNav}
    `;
    if (window.GTU_ADMIN_MONETIZATION) window.GTU_ADMIN_MONETIZATION.bindBottomNav(ov);
    ov.querySelector('#m1BackBtn').onclick = (e) => { if (e) { e.preventDefault(); e.stopPropagation(); } backToMathsOrHome(); };
    ov.querySelectorAll('[data-m1-open]').forEach((b) => {
      b.onclick = (e) => {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        const qid = b.dataset.m1Open;
        if (getActiveDraft(qid)) startOrResumeQuiz(qid);
        else openQuizIntro(qid);
      };
    });
    ov.querySelectorAll('[data-m1-lb]').forEach((b) => {
      b.onclick = (e) => {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        openStandaloneLeaderboard(b.dataset.m1Lb);
      };
    });
  }

  function renderQuizIntro() {
    const ov = ensureOverlay();
    const quiz = getQuiz(qState.selectedQuizId);
    if (!quiz) {
      ov.innerHTML = `<div class="gtu-shell"><div class="gtu-topbar"><button class="gtu-back-pill" id="m1IntroBack">← બધી ક્વિઝ</button></div><div class="m1-q-card" style="text-align:center;color:#CBD5E1;">ક્વિઝ લોડ થઈ રહી છે અથવા ઉપલબ્ધ નથી. કૃપા કરીને ફરી પ્રયાસ કરો.</div></div>`;
      ov.querySelector('#m1IntroBack')?.addEventListener('click', (e) => { e.stopPropagation(); openMaths1QuizHub(); });
      return;
    }
    const last = getSavedResult(quiz.quizId);
    ov.innerHTML = `
      <div class="gtu-shell" style="padding-bottom:96px;" onclick="event.stopPropagation()">
        <div class="gtu-topbar">
          <button class="gtu-back-pill" id="m1IntroBack">← બધી ક્વિઝ</button>
          <span class="gtu-badge" style="background:rgba(236,72,153,0.2);color:#F9A8D4;">${esc(quiz.slideRange)}</span>
        </div>

        <div class="m1-q-card">
          <div style="font-size:18px;font-weight:900;color:#F8FAFC;">${esc(quiz.gujaratiTitle)}</div>
          <div style="font-size:13px;color:#94A3B8;margin-top:4px;font-weight:700;">${esc(quiz.title)}</div>

          <div class="m1-stat-grid" style="margin-top:16px;">
            <div class="m1-stat-card">
              <div class="m1-stat-lbl">કુલ પ્રશ્નો (Questions)</div>
              <div class="m1-stat-val" style="color:#38BDF8;">${quiz.questionIds.length}</div>
            </div>
            <div class="m1-stat-card">
              <div class="m1-stat-lbl">સમય મર્યાદા (Time Limit)</div>
              <div class="m1-stat-val" style="color:#FCD34D;">${quiz.timeLimitMin}m</div>
            </div>
            <div class="m1-stat-card">
              <div class="m1-stat-lbl">સોર્સ (Source)</div>
              <div class="m1-stat-val" style="font-size:14px;color:#F9A8D4;">${esc(quiz.pdfPages)}</div>
            </div>
          </div>

          <div style="background:#0B1220;border:1px solid rgba(148,163,184,0.18);border-radius:13px;padding:12px 14px;font-size:12.5px;color:#CBD5E1;line-height:1.7;">
            <div style="font-weight:900;color:#F8FAFC;margin-bottom:4px;">📌 અગત્યની સૂચનાઓ (Instructions):</div>
            <div>• <strong>ટેસ્ટ શરૂ કરો (Start Test)</strong> બટન દબાવતા પહેલાં ટાઈમર શરૂ થશે નહીં.</div>
            <div>• પેજ રિફ્રેશ કરવાથી ટાઈમર રીસેટ થશે નહીં (Anti-Refresh Timer).</div>
            <div>• <strong>૦૦:૦૦</strong> થતા જ બધા વિકલ્પો લોક થઈ ઓટો-સબમિટ થઈ જશે.</div>
            <div>• <strong>રેન્ક ટાઈ-બ્રેકર:</strong> સરખા ગુણ હોય તો જે વિદ્યાર્થીએ <strong>ઓછો સમય</strong> લીધો હશે તેનો રેન્ક ઊંચો રહેશે.</div>
            <div>• દરેક વિદ્યાર્થીનો <strong>શ્રેષ્ઠ પ્રયાસ (Best Score / Least Time)</strong> જ લાઇવ લીડરબોર્ડમાં સેવ થશે.</div>
          </div>

          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px;">
            <button type="button" class="gtu-mini-btn primary" style="flex:1;padding:13px 16px;font-size:14px;font-weight:900;" id="m1StartBtn">
              ટેસ્ટ શરૂ કરો (Start Test) →
            </button>
            <button type="button" class="gtu-mini-btn" style="padding:13px 16px;font-size:13px;" id="m1IntroLbBtn">🏆 લાઇવ રેન્ક જુઓ</button>
          </div>

          ${last ? `
            <div style="margin-top:12px;text-align:center;">
              <button type="button" class="gtu-mini-btn" style="padding:8px 14px;font-size:12px;" id="m1ViewLastBtn">
                છેલ્લું રિઝલ્ટ જુઓ (${last.score}/${last.totalQuestions} • ${formatElapsedMMmSSs(last.timeTakenMs)})
              </button>
            </div>
          ` : ''}
        </div>
      </div>
    `;
    ov.querySelector('#m1IntroBack').onclick = (e) => { if (e) { e.preventDefault(); e.stopPropagation(); } openMaths1QuizHub(); };
    ov.querySelector('#m1StartBtn').onclick = (e) => { if (e) { e.preventDefault(); e.stopPropagation(); } startOrResumeQuiz(quiz.quizId); };
    ov.querySelector('#m1IntroLbBtn').onclick = (e) => { if (e) { e.preventDefault(); e.stopPropagation(); } openStandaloneLeaderboard(quiz.quizId); };
    ov.querySelector('#m1ViewLastBtn')?.addEventListener('click', (e) => {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      qState.lastResult = last;
      qState.reviewFilter = 'all';
      qState.resultSubTab = 'leaderboard';
      qState.view = 'result';
      subscribeLeaderboard(quiz.quizId);
      renderResultDashboard();
    });
  }

  function renderActiveQuiz() {
    const ov = ensureOverlay();
    const session = qState.activeSession;
    if (!session) { openMaths1QuizHub(); return; }
    const quiz = getQuiz(session.quizId);
    const questions = getQuizQuestions(session.quizId);
    // Do NOT auto-close/redirect when loading or briefly empty — show explicit retry card
    if (qState.isLoading) {
      ov.innerHTML = `<div class="gtu-shell"><div class="m1-q-card" style="text-align:center;color:#CBD5E1;padding:28px;">પ્રશ્નો લોડ થઈ રહ્યા છે...</div></div>`;
      return;
    }
    if (!quiz || !questions.length) {
      ov.innerHTML = `
        <div class="gtu-shell" onclick="event.stopPropagation()">
          <div class="gtu-topbar">
            <button type="button" class="gtu-back-pill" id="m1EmptyBack">← બધી ક્વિઝ</button>
          </div>
          <div class="m1-q-card" style="text-align:center;color:#CBD5E1;padding:28px;">
            <div style="font-size:15px;font-weight:800;color:#F8FAFC;margin-bottom:8px;">પ્રશ્નો લોડ થઈ શક્યા નથી.</div>
            <div style="font-size:12.5px;color:#94A3B8;margin-bottom:14px;">કૃપા કરીને ઇન્ટરનેટ/ડેટા ચેક કરી ફરી પ્રયાસ કરો.</div>
            <button type="button" class="gtu-mini-btn primary" id="m1EmptyRetry">↻ ફરી પ્રયાસ કરો</button>
          </div>
        </div>
      `;
      ov.querySelector('#m1EmptyBack')?.addEventListener('click', (e) => { e.stopPropagation(); openMaths1QuizHub(); });
      ov.querySelector('#m1EmptyRetry')?.addEventListener('click', (e) => { e.stopPropagation(); startOrResumeQuiz(session.quizId); });
      return;
    }

    const idx = Math.max(0, Math.min(questions.length - 1, Number(session.currentIndex || 0)));
    session.currentIndex = idx;
    const q = questions[idx];
    const selected = Object.prototype.hasOwnProperty.call(session.answers || {}, q.questionId)
      ? Number(session.answers[q.questionId])
      : null;
    const answeredCount = Object.keys(session.answers || {}).length;
    const remMs = (session.startTimeMs + session.maxDurationMs) - Date.now();
    const optLetters = ['A', 'B', 'C', 'D'];

    const paletteHtml = qState.showPalette ? `
      <div class="m1-pal-grid">
        ${questions.map((item, i) => {
          const isAns = Object.prototype.hasOwnProperty.call(session.answers || {}, item.questionId);
          return `<button type="button" class="m1-pal-btn ${isAns ? 'ans' : ''} ${i === idx ? 'cur' : ''}" data-m1-jump="${i}">${i + 1}</button>`;
        }).join('')}
      </div>
    ` : '';

    ov.innerHTML = `
      <div class="gtu-shell" style="padding-bottom:64px;" onclick="event.stopPropagation()">
        <div class="m1-sticky-timer">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span id="m1TimerPill" class="m1-timer-pill ${remMs < 120000 ? 'danger' : ''}">
              ⏱ બાકી સમય: <span id="m1TimerVal">${formatCountdownMMSS(remMs)}</span>
            </span>
            <span class="gtu-badge gtu-code">જવાબ: ${answeredCount} / ${questions.length}</span>
          </div>
          <div style="display:flex;gap:6px;">
            <button type="button" class="gtu-mini-btn" style="padding:7px 11px;font-size:12px;" id="m1TogglePalBtn">${qState.showPalette ? '✕ બંધ' : '⊞ નંબર'}</button>
            <button type="button" class="gtu-mini-btn" style="padding:7px 12px;font-size:12px;background:#10B981;border-color:#10B981;color:#052E16;font-weight:900;" id="m1SubmitBtn">સબમિટ કરો (Submit)</button>
          </div>
        </div>

        ${paletteHtml}

        <div class="m1-q-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
              <span class="gtu-badge" style="background:rgba(56,189,248,0.18);color:#38BDF8;">પ્રશ્ન ${idx + 1} / ${questions.length}</span>
              <span class="gtu-badge gtu-code">${esc(q.label || q.questionId)}</span>
              ${q.badge ? `<span class="gtu-badge gtu-pro">${esc(q.badge)}</span>` : ''}
              ${q.verifiedCorrection ? `<span class="gtu-badge gtu-free">✓ Slide 251 Verified</span>` : ''}
            </div>
            <span style="font-size:11px;color:#64748B;font-weight:700;">Slide ${q.slideNo} • PDF p.${esc(q.pdfPage)}</span>
          </div>

          <div class="m1-q-text">${renderRichMath(q.questionLatex)}</div>

          <div style="margin-top:8px;">
            ${q.options.map((opt, oi) => `
              <button type="button" class="m1-opt ${selected === oi ? 'selected' : ''}" data-m1-opt="${oi}">
                <span class="m1-opt-key">${optLetters[oi]}</span>
                <span style="flex:1;min-width:0;">${renderRichMath(opt)}</span>
              </button>
            `).join('')}
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:16px;">
            <button type="button" class="gtu-mini-btn" style="padding:10px 14px;font-size:12.5px;" id="m1PrevBtn" ${idx === 0 ? 'disabled' : ''}>← પાછલું</button>
            <button type="button" class="gtu-mini-btn" style="padding:10px 12px;font-size:12px;" id="m1ClearBtn">જવાબ સાફ કરો</button>
            <button type="button" class="gtu-mini-btn primary" style="padding:10px 16px;font-size:12.5px;" id="m1NextBtn">
              ${idx === questions.length - 1 ? 'સબમિટ કરો →' : 'આગળ →'}
            </button>
          </div>
        </div>
      </div>
    `;

    ov.querySelector('#m1TogglePalBtn').onclick = (e) => { if (e) e.stopPropagation(); qState.showPalette = !qState.showPalette; renderActiveQuiz(); };
    ov.querySelectorAll('[data-m1-jump]').forEach((b) => {
      b.onclick = (e) => { if (e) e.stopPropagation(); session.currentIndex = Number(b.dataset.m1Jump); saveActiveDraft(session); renderActiveQuiz(); };
    });
    ov.querySelectorAll('[data-m1-opt]').forEach((b) => {
      b.onclick = (e) => {
        if (e) e.stopPropagation();
        if (session.submitted) return;
        session.answers[q.questionId] = Number(b.dataset.m1Opt);
        saveActiveDraft(session);
        renderActiveQuiz();
      };
    });
    ov.querySelector('#m1ClearBtn').onclick = (e) => {
      if (e) e.stopPropagation();
      if (session.submitted) return;
      delete session.answers[q.questionId];
      saveActiveDraft(session);
      renderActiveQuiz();
    };
    ov.querySelector('#m1PrevBtn').onclick = (e) => {
      if (e) e.stopPropagation();
      if (idx > 0) { session.currentIndex = idx - 1; saveActiveDraft(session); renderActiveQuiz(); }
    };
    ov.querySelector('#m1NextBtn').onclick = (e) => {
      if (e) e.stopPropagation();
      if (idx < questions.length - 1) {
        session.currentIndex = idx + 1;
        saveActiveDraft(session);
        renderActiveQuiz();
      } else {
        confirmAndSubmit();
      }
    };
    ov.querySelector('#m1SubmitBtn').onclick = (e) => { if (e) e.stopPropagation(); confirmAndSubmit(); };
  }

  function confirmAndSubmit() {
    const session = qState.activeSession;
    if (!session || session.submitted) return;
    const total = getQuizQuestions(session.quizId).length;
    const answered = Object.keys(session.answers || {}).length;
    const unanswered = total - answered;
    const msg = unanswered > 0
      ? `તમારા ${unanswered} પ્રશ્નો બાકી છે. શું તમે ટેસ્ટ સબમિટ કરવા માંગો છો?`
      : 'બધા પ્રશ્નોના જવાબ આપી દીધા છે. શું તમે ટેસ્ટ સબમિટ કરવા માંગો છો?';
    if (window.confirm(msg)) submitActiveQuiz(false);
  }

  // ---- Leaderboard HTML Builder ----
  function buildLeaderboardHtml(quizId) {
    const myUid = getCurrentUser().uid;
    const list = (qState.leaderboardQuizId === quizId) ? qState.leaderboard : [];
    const st = qState.leaderboardStatus;
    let statusBadge = '';
    if (st === 'live') statusBadge = `<span class="gtu-badge gtu-free">● LIVE</span>`;
    else if (st === 'polling') statusBadge = `<span class="gtu-badge" style="background:rgba(56,189,248,0.18);color:#38BDF8;">● LIVE Sync</span>`;
    else if (st === 'loading') statusBadge = `<span class="gtu-badge gtu-code">લોડ થઈ રહ્યું છે...</span>`;
    else if (st === 'guest') statusBadge = `<span class="gtu-badge gtu-pro">લોગિન જરૂરી</span>`;
    else if (st === 'unavailable') statusBadge = `<span class="gtu-badge gtu-pro">સિંક ઉપલબ્ધ નથી</span>`;
    else statusBadge = `<span class="gtu-badge gtu-code">Offline Cache</span>`;

    const myRes = qState.lastResult && qState.lastResult.quizId === quizId ? qState.lastResult : null;
    const syncNote = myRes && myRes.syncStatus === 'kept_best'
      ? `<div style="font-size:11.5px;color:#FCD34D;margin-bottom:8px;">ℹ️ તમારો જૂનો રેકોર્ડ વધુ સારો હોવાથી તે જ લાઇવ લીડરબોર્ડમાં યથાવત રાખ્યો છે.</div>`
      : (myRes && myRes.syncStatus === 'updated'
        ? `<div style="font-size:11.5px;color:#6EE7B7;margin-bottom:8px;">✅ તમારો શ્રેષ્ઠ રેકોર્ડ લાઇવ લીડરબોર્ડમાં અપડેટ થઈ ગયો છે!</div>`
        : '');

    const rows = list.map((row) => {
      const isMe = Boolean(myUid && row.uid === myUid);
      const medal = row.rank === 1 ? '🥇' : (row.rank === 2 ? '🥈' : (row.rank === 3 ? '🥉' : `#${row.rank}`));
      return `
        <tr class="${isMe ? 'm1-lb-row-me' : ''}">
          <td style="font-weight:900;white-space:nowrap;">${medal}</td>
          <td style="font-weight:${isMe ? '900' : '700'};color:${isMe ? '#38BDF8' : '#F8FAFC'};">
            ${esc(row.displayName)} ${isMe ? '<span class="gtu-badge gtu-code" style="font-size:9px;">તમે</span>' : ''}
          </td>
          <td style="font-weight:900;color:#6EE7B7;white-space:nowrap;">${row.score} / ${row.totalQuestions}</td>
          <td style="font-variant-numeric:tabular-nums;color:#CBD5E1;white-space:nowrap;">${formatElapsedMMmSSs(row.timeTakenMs)}</td>
        </tr>
      `;
    }).join('');

    return `
      <div class="m1-q-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
          <div style="font-size:14.5px;font-weight:900;color:#F8FAFC;">🏆 લાઇવ ઓટો-રેન્ક લીડરબોર્ડ <span style="font-size:11.5px;color:#94A3B8;font-weight:700;">(${list.length} વિદ્યાર્થી)</span></div>
          ${statusBadge}
        </div>
        ${syncNote}
        ${st === 'unavailable' && qState.leaderboardErr ? `<div style="font-size:11.5px;color:#FCD34D;background:rgba(245,158,11,0.12);border:1px solid rgba(245,158,11,0.3);border-radius:10px;padding:8px 10px;margin-bottom:8px;">${esc(qState.leaderboardErr)}</div>` : ''}
        <div style="font-size:11px;color:#94A3B8;margin-bottom:10px;">ક્રમ નિયમ: ૧) વધુ ગુણ (Score DESC) • ૨) ઓછો સમય (Time ASC Tie-Breaker) • ૩) વહેલું સબમિટ</div>
        ${list.length ? `
          <div style="overflow-x:auto;">
            <table class="m1-lb-table">
              <thead><tr><th>રેન્ક</th><th>વિદ્યાર્થી (Student)</th><th>ગુણ (Score)</th><th>લીધેલ સમય (Time)</th></tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        ` : `<div style="text-align:center;padding:22px;color:#94A3B8;font-size:12.5px;">
          ${st === 'guest' ? 'લાઇવ રેન્કિંગ જોવા અને સેવ કરવા માટે કૃપા કરીને લોગિન કરો.' : 'હજુ સુધી કોઈ વિદ્યાર્થીએ આ ટેસ્ટ સબમિટ કર્યો નથી. પ્રથમ રેન્ક મેળવો!'}
        </div>`}
      </div>
    `;
  }

  function updateLiveLeaderboardSlots() {
    // Never touch DOM or unmount while a student is actively answering a quiz
    if (qState.view !== 'result' && qState.view !== 'leaderboard') return;
    const qid = qState.view === 'result'
      ? (qState.lastResult && qState.lastResult.quizId)
      : qState.selectedQuizId;
    if (!qid) return;
    const lbSlot = document.getElementById('m1LiveLbSlot');
    const rankEl = document.getElementById('m1MyLiveRankVal');
    const totEl = document.getElementById('m1TotalStudentsVal');
    if (!lbSlot && !rankEl && !totEl) {
      stopLeaderboardListeners();
      return;
    }
    const list = (qState.leaderboardQuizId === qid) ? qState.leaderboard : [];
    if (lbSlot) lbSlot.innerHTML = buildLeaderboardHtml(qid);
    if (rankEl) {
      const myUid = getCurrentUser().uid;
      const me = myUid ? list.find((x) => x.uid === myUid) : null;
      rankEl.textContent = me ? `#${me.rank} / ${list.length}` : (list.length ? `— / ${list.length}` : '—');
    }
    if (totEl) totEl.textContent = `કુલ વિદ્યાર્થી: ${list.length}`;
  }

  function buildReviewHtml(res) {
    const questions = getQuizQuestions(res.quizId);
    const detailMap = Object.create(null);
    for (const d of (res.details || [])) detailMap[d.questionId] = d;
    const filtered = questions.filter((q) => {
      const d = detailMap[q.questionId];
      if (!d) return false;
      if (qState.reviewFilter === 'all') return true;
      return d.status === qState.reviewFilter;
    });
    const optLetters = ['A', 'B', 'C', 'D'];

    const filters = [
      { id: 'all', lbl: `બધા (${res.totalQuestions})` },
      { id: 'right', lbl: `સાચા (${res.rightCount})` },
      { id: 'wrong', lbl: `ખોટા (${res.wrongCount})` },
      { id: 'unanswered', lbl: `બાકી (${res.unansweredCount})` }
    ];

    const listHtml = filtered.map((q) => {
      const d = detailMap[q.questionId];
      const qIdx = questions.indexOf(q);
      const badge = d.status === 'right'
        ? `<span class="gtu-badge gtu-free">✓ સાચો જવાબ</span>`
        : (d.status === 'wrong' ? `<span class="gtu-badge" style="background:rgba(239,68,68,0.22);color:#FCA5A5;">✕ ખોટો જવાબ</span>` : `<span class="gtu-badge gtu-pro">— બાકી રાખેલ</span>`);
      return `
        <div class="m1-q-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
              <span class="gtu-badge gtu-code">Q${qIdx + 1} • ${esc(q.label || q.questionId)}</span>
              ${badge}
              ${q.verifiedCorrection ? `<span class="gtu-badge gtu-free">Slide 251 ✓</span>` : ''}
            </div>
            <span style="font-size:11px;color:#64748B;">Slide ${q.slideNo}</span>
          </div>
          <div class="m1-q-text">${renderRichMath(q.questionLatex)}</div>
          <div>
            ${q.options.map((opt, oi) => {
              const cls = oi === q.correctIndex ? 'correct' : (d.selectedIndex === oi ? 'wrong' : '');
              return `
                <div class="m1-opt ${cls}" style="cursor:default;">
                  <span class="m1-opt-key">${optLetters[oi]}</span>
                  <span style="flex:1;min-width:0;">${renderRichMath(opt)}</span>
                </div>
              `;
            }).join('')}
          </div>
          <div class="m1-sol">
            <div style="font-weight:900;color:#38BDF8;font-size:11.5px;margin-bottom:4px;">📘 COMPLETE STEP-BY-STEP SOLUTION:</div>
            ${renderRichMath(q.solutionLatex)}
          </div>
        </div>
      `;
    }).join('') || `<div class="m1-q-card" style="text-align:center;color:#94A3B8;">આ ફિલ્ટરમાં કોઈ પ્રશ્ન નથી.</div>`;

    return `
      <div class="gtu-tabs">
        ${filters.map((f) => `<button class="gtu-tab ${qState.reviewFilter === f.id ? 'active' : ''}" data-m1-rev="${f.id}">${esc(f.lbl)}</button>`).join('')}
      </div>
      ${listHtml}
    `;
  }

  function renderResultDashboard() {
    const ov = ensureOverlay();
    const res = qState.lastResult;
    if (!res) { openMaths1QuizHub(); return; }
    const myUid = getCurrentUser().uid;
    const list = (qState.leaderboardQuizId === res.quizId) ? qState.leaderboard : [];
    const me = myUid ? list.find((x) => x.uid === myUid) : null;
    const rankStr = me ? `#${me.rank} / ${list.length}` : (list.length ? `— / ${list.length}` : '—');
    const bNav = window.GTU_ADMIN_MONETIZATION ? window.GTU_ADMIN_MONETIZATION.renderBottomNav('quiz') : '';

    ov.innerHTML = `
      <div class="gtu-shell" style="padding-bottom:108px;">
        <div class="gtu-topbar">
          <button class="gtu-back-pill" id="m1ResBack">← બધી ક્વિઝ</button>
          <button class="gtu-mini-btn primary" style="padding:7px 12px;font-size:12px;" id="m1RetakeBtn">🔄 ફરી ટેસ્ટ આપો</button>
        </div>

        <div class="m1-hero">
          <div class="gtu-badge" style="background:rgba(255,255,255,0.16);color:#F8FAFC;margin-bottom:6px;">
            ${res.isAutoSubmit ? '⏰ ઓટો-સબમિટ (Time Up)' : '✅ ઇન્સ્ટન્ટ રિઝલ્ટ ડેશબોર્ડ'}
          </div>
          <div style="font-size:18px;font-weight:900;color:#F8FAFC;">${esc(res.gujaratiTitle)}</div>
          <div style="font-size:12px;color:#E2E8F0;margin-top:2px;">${esc(res.quizTitle)}</div>
        </div>

        <div class="m1-stat-grid">
          <div class="m1-stat-card">
            <div class="m1-stat-lbl">કુલ ગુણ (Total Score)</div>
            <div class="m1-stat-val" style="color:#38BDF8;">${res.score} / ${res.totalQuestions}</div>
          </div>
          <div class="m1-stat-card">
            <div class="m1-stat-lbl">સાચા જવાબ (Right)</div>
            <div class="m1-stat-val" style="color:#10B981;">${res.rightCount}</div>
          </div>
          <div class="m1-stat-card">
            <div class="m1-stat-lbl">ખોટા જવાબ (Wrong)</div>
            <div class="m1-stat-val" style="color:#EF4444;">${res.wrongCount}</div>
          </div>
          <div class="m1-stat-card">
            <div class="m1-stat-lbl">બાકી રાખેલ (Unanswered)</div>
            <div class="m1-stat-val" style="color:#F59E0B;">${res.unansweredCount}</div>
          </div>
          <div class="m1-stat-card">
            <div class="m1-stat-lbl">લીધેલ સમય (Time Taken)</div>
            <div class="m1-stat-val" style="color:#FCD34D;font-size:17px;">${formatElapsedMMmSSs(res.timeTakenMs)}</div>
          </div>
          <div class="m1-stat-card" style="border-color:rgba(56,189,248,0.45);">
            <div class="m1-stat-lbl">તમારો લાઇવ રેન્ક (Live Rank)</div>
            <div class="m1-stat-val" id="m1MyLiveRankVal" style="color:#F9A8D4;font-size:18px;">${esc(rankStr)}</div>
            <div id="m1TotalStudentsVal" style="font-size:10.5px;color:#94A3B8;margin-top:2px;font-weight:700;">કુલ વિદ્યાર્થી: ${list.length}</div>
          </div>
        </div>

        <div class="gtu-tabs">
          <button class="gtu-tab ${qState.resultSubTab === 'leaderboard' ? 'active' : ''}" data-m1-tab="leaderboard">🏆 લાઇવ લીડરબોર્ડ</button>
          <button class="gtu-tab ${qState.resultSubTab === 'review' ? 'active' : ''}" data-m1-tab="review">📘 વિગતવાર સોલ્યુશન (Review)</button>
        </div>

        ${qState.resultSubTab === 'leaderboard' ? `<div id="m1LiveLbSlot">${buildLeaderboardHtml(res.quizId)}</div>` : buildReviewHtml(res)}
      </div>
      ${bNav}
    `;
    if (window.GTU_ADMIN_MONETIZATION) window.GTU_ADMIN_MONETIZATION.bindBottomNav(ov);
    ov.querySelector('#m1ResBack').onclick = openMaths1QuizHub;
    ov.querySelector('#m1RetakeBtn').onclick = () => openQuizIntro(res.quizId);
    ov.querySelectorAll('[data-m1-tab]').forEach((b) => {
      b.onclick = () => { qState.resultSubTab = b.dataset.m1Tab; renderResultDashboard(); };
    });
    ov.querySelectorAll('[data-m1-rev]').forEach((b) => {
      b.onclick = () => { qState.reviewFilter = b.dataset.m1Rev; renderResultDashboard(); };
    });
  }

  function renderStandaloneLeaderboard() {
    const ov = ensureOverlay();
    const quiz = getQuiz(qState.selectedQuizId);
    if (!quiz) {
      ov.innerHTML = `<div class="gtu-shell"><div class="gtu-topbar"><button class="gtu-back-pill" id="m1LbBack">← બધી ક્વિઝ</button></div><div class="m1-q-card" style="text-align:center;color:#CBD5E1;">લીડરબોર્ડ લોડ થઈ રહ્યું છે...</div></div>`;
      ov.querySelector('#m1LbBack')?.addEventListener('click', (e) => { e.stopPropagation(); openMaths1QuizHub(); });
      return;
    }
    const bNav = window.GTU_ADMIN_MONETIZATION ? window.GTU_ADMIN_MONETIZATION.renderBottomNav('quiz') : '';
    ov.innerHTML = `
      <div class="gtu-shell" style="padding-bottom:108px;" onclick="event.stopPropagation()">
        <div class="gtu-topbar">
          <button type="button" class="gtu-back-pill" id="m1LbBack">← બધી ક્વિઝ</button>
          <button type="button" class="gtu-mini-btn primary" style="padding:7px 12px;font-size:12px;" id="m1LbStartBtn">ટેસ્ટ આપો →</button>
        </div>
        <div class="m1-hero">
          <div style="font-size:18px;font-weight:900;color:#F8FAFC;">${esc(quiz.gujaratiTitle)}</div>
          <div style="font-size:12px;color:#E2E8F0;margin-top:3px;">${esc(quiz.title)} • ${quiz.questionIds.length} પ્રશ્નો • ${quiz.timeLimitMin} મિનિટ</div>
        </div>
        <div id="m1LiveLbSlot">${buildLeaderboardHtml(quiz.quizId)}</div>
      </div>
      ${bNav}
    `;
    if (window.GTU_ADMIN_MONETIZATION) window.GTU_ADMIN_MONETIZATION.bindBottomNav(ov);
    ov.querySelector('#m1LbBack').onclick = (e) => { if (e) { e.preventDefault(); e.stopPropagation(); } openMaths1QuizHub(); };
    ov.querySelector('#m1LbStartBtn').onclick = (e) => { if (e) { e.preventDefault(); e.stopPropagation(); } openQuizIntro(quiz.quizId); };
  }

  function handleBackPress() {
    if (qState.view === 'active') {
      // Keep active quiz open on accidental Back press; ask confirmation explicitly
      toast('ક્વિઝ ચાલુ છે — બહાર જવા "સબમિટ કરો" બટનનો ઉપયોગ કરો.');
      return true;
    }
    if (qState.view === 'intro' || qState.view === 'result' || qState.view === 'leaderboard') {
      openMaths1QuizHub();
      return true;
    }
    if (qState.view === 'hub') {
      backToMathsOrHome();
      return true;
    }
    return false;
  }

  window.GTU_MATHS1_QUIZ = {
    openMaths1QuizHub,
    openQuizIntro,
    startOrResumeQuiz,
    openStandaloneLeaderboard,
    stopBackgroundTasks,
    handleBackPress,
    // Pure helpers exported for automated verification
    computeTimeTakenMs,
    formatCountdownMMSS,
    formatElapsedMMmSSs,
    gradeQuiz,
    shouldOverwriteAttempt,
    compareLeaderboardEntries,
    assignRanks,
    getActiveStorageKey,
    renderRichMath
  };
  window.openMaths1QuizHub = openMaths1QuizHub;
})();
