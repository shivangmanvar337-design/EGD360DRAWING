/* ============================================================================
 * GTU STUDY SEM 1 — ZERO-BACKEND ENGINEERING AI DOUBT SOLVER & TUTOR (v4.9.0)
 * 100% Free Firebase Spark Plan (NO Cloud Functions, NO Blaze, NO Server)
 *
 * - Official Firebase AI Logic Client SDK (firebase/ai v12.6.0, GoogleAIBackend)
 * - Model: gemini-2.5-flash with generateContentStream() real-time streaming
 * - Auth Enforcement: Blocks unauthenticated requests strictly
 * - Firebase App Check: ReCaptchaEnterpriseProvider / Fraud Defense (Web) with
 *   isTokenAutoRefreshEnabled: true + useLimitedUseAppCheckTokens: true (Replay-safe)
 *   (Android uses native PlayIntegrityAppCheckProviderFactory in EgdApplication.kt)
 * - Shared Firestore Smart Cache: ai_cache/{sha256Hash} (immutable create-only)
 * - Per-Student Daily Limit: users/{uid}/ai_usage/{YYYY-MM-DD} (IST, max 15/day)
 * - Offline KaTeX math ($...$, $$...$$), syntax-styled code, Copy, Delete & History
 * ============================================================================ */
(function initGtuAiTutorV490() {
  if (window.__gtuAiTutorV490Loaded) return;
  window.__gtuAiTutorV490Loaded = true;

  const FB_MOD_CDN = 'https://www.gstatic.com/firebasejs/12.6.0';
  const FS_DB_ID = 'ai-studio-android-egd360st-3c2027a5-3bd1-4a49-b5fa-4321c759f4f9';
  const DEFAULT_RECAPTCHA_V3_SITE_KEY = '6LfOSlMuAAAAAHUlDHDPPnyK3x-TIqZSezHs2L6o';
  const DAILY_LIMIT = 15;
  const LOCAL_CACHE_KEY = 'gtu_ai_local_cache_v1';
  const HISTORY_KEY_PREFIX = 'gtu_ai_history_v1_';
  const MAX_QUESTION_LEN = 600;
  const MAX_ANSWER_LEN = 12000;
  const WORKER_AI_ENDPOINT = 'https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/api/ai/egd-tutor';

  const SUBJECTS = [
    { id: 'egd', name: 'EGD', code: 'BE01000061', full: 'Engineering Graphics & Design' },
    { id: 'pps', name: 'PPS', code: 'BE01R00121', full: 'Programming for Problem Solving (C)' },
    { id: 'physics', name: 'PHYSICS', code: 'BE01RR0021', full: 'Engineering Physics' },
    { id: 'ipdc', name: 'IPDC', code: 'BE01R00161', full: 'Integrated Personality Dev.' },
    { id: 'bee', name: 'BEE', code: 'BE01R00051', full: 'Basic Electrical Engineering' },
    { id: 'maths', name: 'MATHS', code: 'BE01R00041', full: 'Mathematics-I' }
  ];

  // Compact GTU NEP-2024 syllabus grounding snippets (keeps input tokens minimal)
  const SYLLABUS_GROUNDING = {
    egd: 'GTU BE01000061 / BIS SP 46:2003. Units: 1 Scales (Plain/Diagonal/RF), 2 Curves (Ellipse/Parabola/Hyperbola/Cycloid/Involute), 3 Points & Lines (True length, angles, traces), 4 Planes, 5 Solids (Sections/Development), 6 Orthographic (1st/3rd angle), 7 AutoCAD & Isometric.',
    pps: 'GTU BE01R00121 ANSI C (C89/C99). Units: 1 Flowcharts/Algorithms, 2 Data types/Operators/I/O, 3 if-else/switch, 4 for/while/do-while, 5 1D/2D Arrays & Strings, 6 Functions/Recursion, 7 Pointers/Structures/Unions, 8 File Handling & malloc/calloc/free.',
    physics: 'GTU BE01RR0021. Units: 1 Elasticity & Stress-Strain, 2 Waves/Acoustics/Sabine formula, 3 Ultrasonics & NDT, 4 Superconductivity (Meissner/Type I&II), 5 Lasers (He-Ne/Ruby/Population Inversion) & Fiber Optics (NA, Acceptance angle), 6 Quantum Mechanics & Semiconductors.',
    ipdc: 'GTU BE01R00161. Units: 1 Remaking Yourself & Thought Restructuring, 2 Power of Habits & Time Management, 3 Legends & Failures, 4 Financial Wisdom & Career, 5 Teamwork/Leadership/Communication, 6 My India My Pride & Social Responsibility.',
    bee: 'GTU BE01R00051. Units: 1 DC Circuits (Ohm, KCL, KVL, Superposition, Thevenin, Norton), 2 AC Circuits (1-phase RLC, phasors, resonance, 3-phase star-delta), 3 Transformers (EMF, losses, efficiency), 4 Electrical Machines (DC & Induction motors), 5 Installations, Earthing & MCB/ELCB safety.',
    maths: 'GTU BE01R00041. Modules: 1 Basic Calculus (Improper integrals, Beta-Gamma, volumes), 2 Single-variable (Taylor, Maclaurin, extrema, L\'Hopital), 3 Sequences & Series (Ratio/Root/Comparison/Power series), 4 Multivariable Differentiation (Partial, Euler, Gradient, Lagrange), 5 Double & Triple Integrals.'
  };

  const MARK_MODES = {
    '2m': {
      id: '2m',
      label: 'Quick 2-Mark',
      maxTokens: 320,
      rule: 'Strict 2-mark exam format: crisp definition + key formula (if applicable) + 1 concise bullet point. Keep total output compact.'
    },
    '4m': {
      id: '4m',
      label: '3-4 Marks',
      maxTokens: 680,
      rule: 'Strict 3-4 mark exam format: core concept/definition + numbered labeled steps (or ASCII/text diagram notes) + 1 short worked example.'
    },
    '7m': {
      id: '7m',
      label: '7-Mark Full',
      maxTokens: 1550,
      rule: 'Strict 7-mark GTU exam format: Given / Statement, Core Formula or Law, Complete Step-by-Step Derivation or Solution, and highlighted Final Result.'
    }
  };

  const state = {
    isOpen: false,
    subjectId: 'egd',
    chapterId: '',
    markType: '4m',
    easyLang: true,
    question: '',
    photoDataUrl: '',
    photoName: '',
    streaming: false,
    streamText: '',
    lastSource: '', // 'cache' | 'live' | ''
    lastLatencyMs: 0,
    errorMsg: '',
    remainingToday: DAILY_LIMIT,
    usedToday: 0,
    usageLoaded: false,
    appCheckActive: false,
    lastAppCheckError: '',
    sdkStatus: 'idle', // 'idle' | 'ready' | 'error'
    sdkError: '',
    history: [],
    showHistory: false
  };

  let _fbModPromise = null;
  let _fbHandles = null; // { app, auth, db, ai, fns }

  function esc(v) {
    return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function toast(msg) {
    if (typeof window.showToast === 'function') window.showToast(msg);
  }

  function decodeJwtPayload(tok) {
    try {
      const parts = String(tok || '').split('.');
      if (parts.length !== 3) return null;
      const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const pad = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
      return JSON.parse(decodeURIComponent(atob(pad).split('').map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join('')));
    } catch (_) { return null; }
  }

  function isJwtFresh(tok, minMarginSec = 45) {
    const p = decodeJwtPayload(tok);
    if (!p || !p.exp) return false;
    return (p.exp * 1000) > (Date.now() + (minMarginSec * 1000));
  }

  function getStoredIdToken() {
    try {
      return String(
        (window.STATE && window.STATE.user && window.STATE.user.idToken) ||
        localStorage.getItem('egd_id_token') ||
        localStorage.getItem('egd_fb_id_token') ||
        ''
      ).trim();
    } catch (_) { return ''; }
  }

  function getStoredRefreshToken() {
    try {
      return String(
        (window.STATE && window.STATE.user && window.STATE.user.refreshToken) ||
        localStorage.getItem('egd_fb_refresh_token') ||
        localStorage.getItem('egd_refresh_token') ||
        ''
      ).trim();
    } catch (_) { return ''; }
  }

  function persistRefreshedTokens(idToken, refreshToken) {
    try {
      if (idToken) {
        localStorage.setItem('egd_id_token', idToken);
        localStorage.setItem('egd_fb_id_token', idToken);
        if (window.STATE && window.STATE.user) window.STATE.user.idToken = idToken;
      }
      if (refreshToken) {
        localStorage.setItem('egd_fb_refresh_token', refreshToken);
        if (window.STATE && window.STATE.user) window.STATE.user.refreshToken = refreshToken;
      }
    } catch (_) {}
  }

  function getCurrentCompatUser() {
    try {
      const fbUser = window.firebase && window.firebase.auth && window.firebase.auth().currentUser;
      if (fbUser && fbUser.uid) return { uid: fbUser.uid, email: fbUser.email || '', name: fbUser.displayName || '' };
    } catch (_) {}
    const su = window.STATE && window.STATE.user;
    if (window.STATE && window.STATE.isAuthenticated && su && su.uid) {
      return { uid: su.uid, email: su.email || '', name: su.displayName || su.name || '' };
    }
    try {
      if (window.STATE && window.STATE.isAuthenticated === false) return null;
      if (localStorage.getItem('egd_auth_active') === '1') {
        const claims = decodeJwtPayload(getStoredIdToken());
        const uid = claims && (claims.user_id || claims.sub);
        if (uid) return { uid: String(uid), email: String(claims.email || ''), name: String(claims.name || '') };
      }
    } catch (_) {}
    return null;
  }

  function getIstDateKey(dateObj = new Date()) {
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(dateObj);
    } catch (_) {
      const istMs = dateObj.getTime() + (330 * 60 * 1000);
      return new Date(istMs).toISOString().slice(0, 10);
    }
  }

  function normalizeCacheKey(subjectId, markType, easyLang, question) {
    return `${String(subjectId || 'egd').trim().toLowerCase()}|${String(markType || '4m').trim().toLowerCase()}|${easyLang ? '1' : '0'}|${String(question || '').trim().toLowerCase().replace(/\s+/g, ' ')}`;
  }

  async function sha256Hex(text) {
    const data = new TextEncoder().encode(String(text || ''));
    const buf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  function getReCaptchaV3SiteKey() {
    const ignored = new Set([
      '6LcdrT8uAAAAADU1IZYoeXuTVgr65emWpzuJQij8',
      '6LfOSIMuAAAAAHUIDHDPPnyK3x-TIqZSezHs2L60'
    ]);
    const fromWin = String(window.EGD_RECAPTCHA_V3_SITE_KEY || '').trim();
    if (fromWin && !ignored.has(fromWin)) return fromWin;
    try {
      const fromLs = String(localStorage.getItem('gtu_recaptcha_v3_site_key') || '').trim();
      if (fromLs && !ignored.has(fromLs)) return fromLs;
    } catch (_) {}
    return DEFAULT_RECAPTCHA_V3_SITE_KEY;
  }

  function getFirebaseConfig() {
    const cfg = window.EGD_FIREBASE_CONFIG || window.firebaseConfig;
    if (cfg && cfg.apiKey && cfg.projectId) return cfg;
    return {
      apiKey: 'AIzaSyDHcyWoN9dBwiYJZIwQPW-D87WqZDO5wQ4',
      authDomain: 'gen-lang-client-0312185195.firebaseapp.com',
      databaseURL: 'https://gen-lang-client-0312185195-default-rtdb.firebaseio.com',
      projectId: 'gen-lang-client-0312185195',
      storageBucket: 'gen-lang-client-0312185195.firebasestorage.app',
      messagingSenderId: '348975638533',
      appId: '1:348975638533:web:75a6f5ee02b76669e7546c'
    };
  }

  function getLocalCacheMap() {
    try { return JSON.parse(localStorage.getItem(LOCAL_CACHE_KEY) || '{}') || {}; } catch (_) { return {}; }
  }
  function saveLocalCacheEntry(hash, entry) {
    try {
      const map = getLocalCacheMap();
      const keys = Object.keys(map);
      if (keys.length > 60) {
        keys.sort((a, b) => (map[a].createdAt || 0) - (map[b].createdAt || 0));
        keys.slice(0, keys.length - 50).forEach((k) => delete map[k]);
      }
      map[hash] = entry;
      localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(map));
    } catch (_) {}
  }

  function getHistoryStorageKey(uid) {
    return `${HISTORY_KEY_PREFIX}${uid || 'guest'}`;
  }
  function loadHistory() {
    const u = getCurrentCompatUser();
    try {
      state.history = JSON.parse(localStorage.getItem(getHistoryStorageKey(u?.uid)) || '[]') || [];
    } catch (_) {
      state.history = [];
    }
  }
  function saveHistory() {
    const u = getCurrentCompatUser();
    try {
      localStorage.setItem(getHistoryStorageKey(u?.uid), JSON.stringify(state.history.slice(0, 40)));
    } catch (_) {}
  }
  function addHistoryItem(entry) {
    state.history = [entry, ...state.history.filter((x) => x.hash !== entry.hash)].slice(0, 40);
    saveHistory();
  }
  function deleteHistoryItem(hash) {
    state.history = state.history.filter((x) => x.hash !== hash);
    saveHistory();
    toast('Deleted doubt from history.');
    render();
  }
  function clearAllHistory() {
    if (!state.history.length) return;
    if (!window.confirm('Delete all saved AI doubt history from this device?')) return;
    state.history = [];
    saveHistory();
    state.streamText = '';
    state.lastSource = '';
    state.question = '';
    toast('All AI doubt history cleared.');
    render();
  }

  // ---- FIREBASE MODULAR SDK + APP CHECK (Fraud Defense / reCAPTCHA Enterprise) + AI LOGIC ----
  async function ensureFirebaseAiSdk() {
    if (_fbHandles) return _fbHandles;
    if (_fbModPromise) return _fbModPromise;
    _fbModPromise = (async () => {
      try {
        const [appMod, acMod, authMod, fsMod, aiMod] = await Promise.all([
          import(`${FB_MOD_CDN}/firebase-app.js`),
          import(`${FB_MOD_CDN}/firebase-app-check.js`),
          import(`${FB_MOD_CDN}/firebase-auth.js`),
          import(`${FB_MOD_CDN}/firebase-firestore.js`),
          import(`${FB_MOD_CDN}/firebase-ai.js`)
        ]);
        const cfg = getFirebaseConfig();
        const existingApps = typeof appMod.getApps === 'function' ? appMod.getApps() : [];
        const app = (typeof window !== 'undefined' && window.__egtFirebaseModularApp)
          || existingApps.find((a) => a.name === '[DEFAULT]')
          || appMod.initializeApp(cfg);
        if (typeof window !== 'undefined' && !window.__egtFirebaseModularApp) {
          window.__egtFirebaseModularApp = app;
        }

        // Firebase App Check singleton with ReCaptchaEnterpriseProvider (Fraud Defense) + auto refresh
        let appCheck = (typeof window !== 'undefined' && window.__egtFirebaseAppCheckInstance) || null;
        const siteKey = getReCaptchaV3SiteKey();
        if (!appCheck && siteKey && typeof window !== 'undefined' && location.protocol !== 'file:') {
          try {
            appCheck = acMod.initializeAppCheck(app, {
              provider: new acMod.ReCaptchaEnterpriseProvider(siteKey),
              isTokenAutoRefreshEnabled: true
            });
            window.__egtFirebaseAppCheckInstance = appCheck;
            state.appCheckActive = true;
          } catch (acErr) {
            if (!String(acErr?.message || '').includes('already')) {
              console.warn('[GTU AI Tutor] App Check init warning:', acErr);
              state.lastAppCheckError = String(acErr?.message || acErr);
            } else {
              state.appCheckActive = true;
            }
          }
        } else if (appCheck) {
          state.appCheckActive = true;
        }

        const auth = authMod.getAuth(app);
        // Reuse named Firestore DB with persistent cache
        let db = null;
        try {
          db = fsMod.initializeFirestore(app, { localCache: fsMod.persistentLocalCache() }, FS_DB_ID);
        } catch (_) {
          db = fsMod.getFirestore(app, FS_DB_ID);
        }

        const ai = aiMod.getAI(app, {
          backend: new aiMod.GoogleAIBackend(),
          useLimitedUseAppCheckTokens: true
        });

        _fbHandles = {
          app, auth, db, ai, appCheck,
          fns: {
            doc: fsMod.doc,
            getDoc: fsMod.getDoc,
            setDoc: fsMod.setDoc,
            updateDoc: fsMod.updateDoc,
            getGenerativeModel: aiMod.getGenerativeModel,
            onAuthStateChanged: authMod.onAuthStateChanged,
            getAppCheckToken: acMod.getToken,
            getLimitedUseAppCheckToken: acMod.getLimitedUseToken
          }
        };
        state.sdkStatus = 'ready';
        state.sdkError = '';
        return _fbHandles;
      } catch (err) {
        state.sdkStatus = 'error';
        state.sdkError = String(err && err.message || err);
        _fbModPromise = null;
        throw err;
      }
    })();
    return _fbModPromise;
  }

  async function waitForModularUser(handles) {
    if (handles && handles.auth && handles.auth.currentUser) return handles.auth.currentUser;
    if (!handles || !handles.auth || !handles.fns || typeof handles.fns.onAuthStateChanged !== 'function') return null;
    return await new Promise((resolve) => {
      const t = setTimeout(() => { try { unsub(); } catch (_) {} resolve(handles.auth.currentUser || null); }, 1800);
      const unsub = handles.fns.onAuthStateChanged(handles.auth, (u) => {
        clearTimeout(t);
        try { unsub(); } catch (_) {}
        resolve(u || null);
      });
    });
  }

  function getAndroidBridgeIdToken(timeoutMs = 3500) {
    const b = window.AndroidGoogleAuthBridge;
    if (!b || typeof b.refreshFirebaseIdToken !== 'function') return Promise.resolve('');
    return new Promise((resolve) => {
      let done = false;
      const prev = window.onAndroidFirebaseTokenRefreshed;
      const finish = (tok) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        window.onAndroidFirebaseTokenRefreshed = prev;
        resolve(String(tok || '').trim());
      };
      const timer = setTimeout(() => finish(''), timeoutMs);
      window.onAndroidFirebaseTokenRefreshed = function (tok) {
        try { if (typeof prev === 'function') prev(tok); } catch (_) {}
        finish(tok);
      };
      try { b.refreshFirebaseIdToken(); } catch (_) { finish(''); }
    });
  }

  function getAndroidBridgeAppCheckToken(timeoutMs = 2500) {
    const b = window.AndroidGoogleAuthBridge;
    if (!b || typeof b.getFirebaseAppCheckToken !== 'function') return Promise.resolve('');
    return new Promise((resolve) => {
      let done = false;
      const prev = window.onAndroidAppCheckToken;
      const finish = (tok) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        window.onAndroidAppCheckToken = prev;
        resolve(String(tok || '').trim());
      };
      const timer = setTimeout(() => finish(''), timeoutMs);
      window.onAndroidAppCheckToken = function (tok) {
        try { if (typeof prev === 'function') prev(tok); } catch (_) {}
        finish(tok);
      };
      try { b.getFirebaseAppCheckToken(); } catch (_) { finish(''); }
    });
  }

  async function refreshViaSecureToken() {
    const rt = getStoredRefreshToken();
    if (!rt) return '';
    try {
      const cfg = getFirebaseConfig();
      const res = await fetch(`https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(cfg.apiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(rt)}`
      });
      if (!res.ok) return '';
      const data = await res.json();
      const idTok = String(data && data.id_token || '').trim();
      const nextRt = String(data && data.refresh_token || rt).trim();
      if (idTok) persistRefreshedTokens(idTok, nextRt);
      return idTok;
    } catch (_) {
      return '';
    }
  }

  // Resolves a genuine non-expired Firebase Auth session across modular v12, compat v10, Android native, & refresh tokens
  async function resolveAuthSession(handles, forceRefresh = false) {
    // 1. Modular Firebase Auth (preferred: enables official firebase/ai SDK directly)
    if (handles && handles.auth) {
      try {
        const mUser = await waitForModularUser(handles);
        if (mUser && mUser.uid) {
          const idToken = await mUser.getIdToken(forceRefresh);
          if (idToken) persistRefreshedTokens(idToken, '');
          return { uid: mUser.uid, idToken: idToken || '', mode: 'modular', user: mUser };
        }
      } catch (_) {}
    }

    // 2. Compat Firebase Auth (index.html v10.12.2)
    try {
      const cUser = window.firebase && window.firebase.auth && window.firebase.auth().currentUser;
      if (cUser && cUser.uid) {
        const idToken = await cUser.getIdToken(forceRefresh);
        if (idToken) {
          persistRefreshedTokens(idToken, '');
          return { uid: cUser.uid, idToken, mode: 'token' };
        }
      }
    } catch (_) {}

    // 3. Native Android FirebaseAuth bridge (Google Sign-In & Email+MFA in com.egd.app APK)
    if (window.AndroidGoogleAuthBridge && typeof window.AndroidGoogleAuthBridge.refreshFirebaseIdToken === 'function') {
      const aTok = await getAndroidBridgeIdToken();
      if (aTok && isJwtFresh(aTok, 10)) {
        const claims = decodeJwtPayload(aTok);
        const uid = String((claims && (claims.user_id || claims.sub)) || getCurrentCompatUser()?.uid || '');
        if (uid) {
          persistRefreshedTokens(aTok, '');
          return { uid, idToken: aTok, mode: 'token' };
        }
      }
    }

    // 4. Shared app token refresher (checks Firebase SDK + multiple API keys + egd_refresh_token)
    if (typeof window.refreshFirebaseIdTokenForFcm === 'function') {
      try {
        const sharedTok = await window.refreshFirebaseIdTokenForFcm(Boolean(forceRefresh));
        if (sharedTok && isJwtFresh(sharedTok, 10)) {
          const claims = decodeJwtPayload(sharedTok);
          const uid = String((claims && (claims.user_id || claims.sub)) || getCurrentCompatUser()?.uid || '');
          if (uid) {
            persistRefreshedTokens(sharedTok, '');
            return { uid, idToken: sharedTok, mode: 'token' };
          }
        }
      } catch (_) {}
    }

    // 5. Cached fresh ID token (from egd_unified_auth_v415.js REST login)
    if (!forceRefresh) {
      const storedTok = getStoredIdToken();
      if (storedTok && isJwtFresh(storedTok, 45)) {
        const claims = decodeJwtPayload(storedTok);
        const uid = String((claims && (claims.user_id || claims.sub)) || getCurrentCompatUser()?.uid || '');
        if (uid) return { uid, idToken: storedTok, mode: 'token' };
      }
    }

    // 6. Exchange stored Firebase refresh_token for a fresh ID token
    const freshTok = await refreshViaSecureToken();
    if (freshTok && isJwtFresh(freshTok, 10)) {
      const claims = decodeJwtPayload(freshTok);
      const uid = String((claims && (claims.user_id || claims.sub)) || getCurrentCompatUser()?.uid || '');
      if (uid) return { uid, idToken: freshTok, mode: 'token' };
    }

    return null;
  }

  async function getAppCheckHeaderToken(handles) {
    if (window.AndroidGoogleAuthBridge && typeof window.AndroidGoogleAuthBridge.getFirebaseAppCheckToken === 'function') {
      const nativeTok = await getAndroidBridgeAppCheckToken();
      if (nativeTok) {
        state.lastAppCheckError = '';
        return nativeTok;
      }
    }
    if (handles && handles.appCheck && handles.fns) {
      if (typeof handles.fns.getLimitedUseAppCheckToken === 'function') {
        try {
          const lRes = await handles.fns.getLimitedUseAppCheckToken(handles.appCheck);
          if (lRes && lRes.token) {
            state.lastAppCheckError = '';
            return String(lRes.token);
          }
        } catch (lErr) {
          state.lastAppCheckError = String((lErr && (lErr.message || lErr.code)) || lErr);
          console.warn('[GTU AI Tutor] Limited-use App Check token error:', lErr);
        }
      }
      if (typeof handles.fns.getAppCheckToken === 'function') {
        try {
          const res = await handles.fns.getAppCheckToken(handles.appCheck, false);
          if (res && res.token) {
            state.lastAppCheckError = '';
            return String(res.token);
          }
          const res2 = await handles.fns.getAppCheckToken(handles.appCheck, true);
          if (res2 && res2.token) {
            state.lastAppCheckError = '';
            return String(res2.token);
          }
        } catch (tErr) {
          state.lastAppCheckError = String((tErr && (tErr.message || tErr.code)) || tErr);
          console.warn('[GTU AI Tutor] App Check token error:', tErr);
        }
      }
    }
    return '';
  }

  function fsRestUrl(path) {
    const cfg = getFirebaseConfig();
    return `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/${FS_DB_ID}/documents/${path}`;
  }
  function fsRestEncodeFields(obj) {
    const fields = {};
    for (const [k, v] of Object.entries(obj || {})) {
      if (typeof v === 'boolean') fields[k] = { booleanValue: v };
      else if (typeof v === 'number' && Number.isInteger(v)) fields[k] = { integerValue: String(v) };
      else if (typeof v === 'number') fields[k] = { doubleValue: v };
      else fields[k] = { stringValue: String(v ?? '') };
    }
    return { fields };
  }
  function fsRestDecodeDoc(docJson) {
    const out = {};
    const f = (docJson && docJson.fields) || {};
    for (const [k, v] of Object.entries(f)) {
      if (!v || typeof v !== 'object') continue;
      if ('stringValue' in v) out[k] = v.stringValue;
      else if ('booleanValue' in v) out[k] = Boolean(v.booleanValue);
      else if ('integerValue' in v) out[k] = Number(v.integerValue);
      else if ('doubleValue' in v) out[k] = Number(v.doubleValue);
    }
    return out;
  }

  async function streamViaFirebaseAiLogicRest(session, handles, { sysInst, prompt, maxTokens, photoDataUrl, onTextChunk }) {
    const cfg = getFirebaseConfig();
    const url = `https://firebasevertexai.googleapis.com/v1beta/projects/${cfg.projectId}/models/gemini-2.5-flash:streamGenerateContent?alt=sse`;
    const headers = {
      'Content-Type': 'application/json',
      'x-goog-api-key': cfg.apiKey,
      'Authorization': `Firebase ${session.idToken}`
    };
    const acTok = await getAppCheckHeaderToken(handles);
    if (acTok) headers['X-Firebase-AppCheck'] = acTok;

    const parts = [{ text: prompt }];
    if (photoDataUrl) {
      const cleanB64 = String(photoDataUrl).includes(',') ? String(photoDataUrl).split(',')[1] : String(photoDataUrl);
      if (cleanB64) parts.push({ inline_data: { mime_type: 'image/jpeg', data: cleanB64 } });
    }

    const body = JSON.stringify({
      systemInstruction: { role: 'system', parts: [{ text: sysInst }] },
      contents: [{ role: 'user', parts }],
      generationConfig: { maxOutputTokens: maxTokens, temperature: 0.35 }
    });

    const res = await fetch(url, { method: 'POST', headers, body });
    if (!res.ok) {
      const errTxt = await res.text().catch(() => '');
      let parsedMsg = errTxt.slice(0, 240);
      try {
        const ej = JSON.parse(errTxt);
        if (ej && ej.error && ej.error.message) parsedMsg = String(ej.error.message);
      } catch (_) {}
      const e = new Error(`HTTP ${res.status}: ${parsedMsg}`);
      e.status = res.status;
      throw e;
    }
    if (!res.body || typeof res.body.getReader !== 'function') {
      const raw = await res.text();
      let full = '';
      for (const line of raw.split('\n')) {
        if (!line.startsWith('data:')) continue;
        const j = line.slice(5).trim();
        if (!j || j === '[DONE]') continue;
        try {
          const parsed = JSON.parse(j);
          const parts = parsed?.candidates?.[0]?.content?.parts || [];
          const txt = parts.map((p) => p.text || '').join('');
          if (txt) { full += txt; onTextChunk(txt); }
        } catch (_) {}
      }
      return full;
    }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    let full = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop() || '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const j = trimmed.slice(5).trim();
        if (!j || j === '[DONE]') continue;
        try {
          const parsed = JSON.parse(j);
          const parts = parsed?.candidates?.[0]?.content?.parts || [];
          const txt = parts.map((p) => p.text || '').join('');
          if (txt) { full += txt; onTextChunk(txt); }
        } catch (_) {}
      }
    }
    return full;
  }

  function getRecaptchaEnterpriseActionToken(siteKey, action = 'gtu_ai_tutor', timeoutMs = 4500) {
    return new Promise((resolve) => {
      if (typeof window === 'undefined' || !siteKey) return resolve('');
      const gre = (window.grecaptcha && window.grecaptcha.enterprise) || window.grecaptcha;
      if (!gre || typeof gre.execute !== 'function') return resolve('');
      let done = false;
      const finish = (tok) => {
        if (done) return;
        done = true;
        clearTimeout(t);
        resolve(String(tok || '').trim());
      };
      const t = setTimeout(() => finish(''), timeoutMs);
      try {
        const runExec = () => {
          Promise.resolve(gre.execute(siteKey, { action }))
            .then((tok) => finish(tok))
            .catch(() => finish(''));
        };
        if (typeof gre.ready === 'function') gre.ready(runExec);
        else runExec();
      } catch (_) {
        finish('');
      }
    });
  }

  async function callWorkerAiFallback(session, { rawQ, subjectId, markType, easyLang, photoDataUrl }) {
    const siteKey = getReCaptchaV3SiteKey();
    const recaptchaToken = await getRecaptchaEnterpriseActionToken(siteKey, 'gtu_ai_tutor');
    const payload = {
      question: rawQ,
      subjectId,
      markType,
      easyLang: Boolean(easyLang),
      language: easyLang ? 'both' : 'en',
      recaptchaToken
    };
    if (photoDataUrl) {
      const cleanB64 = String(photoDataUrl).includes(',') ? String(photoDataUrl).split(',')[1] : String(photoDataUrl);
      payload.photoBase64 = cleanB64;
      payload.photoMimeType = 'image/jpeg';
    }
    const headers = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${session.idToken}`
    };
    // Keep recaptchaToken in the JSON body (read by Worker) to prevent CORS preflight rejection on Worker v4.2.2.
    const res = await fetch(WORKER_AI_ENDPOINT, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    });
    const data = await res.json().catch(() => ({}));
    return {
      ok: res.ok && Boolean(data && data.ok && data.answer),
      status: res.status,
      answer: String((data && data.answer) || ''),
      cached: Boolean(data && data.cached),
      errorCode: String((data && data.errorCode) || ''),
      error: String((data && data.error) || `HTTP ${res.status}`)
    };
  }

  function compressImageToJpegDataUrl(file, maxDim = 800, quality = 0.78) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error('No image selected.'));
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Failed to read image file.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Unsupported or corrupt image file.'));
        img.onload = () => {
          const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
          const w = Math.max(1, Math.round((img.width || 1) * scale));
          const h = Math.max(1, Math.round((img.height || 1) * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });
  }

  function getSelectedChapterContext() {
    const parts = [];
    const subId = state.subjectId || 'egd';
    parts.push(SYLLABUS_GROUNDING[subId] || SYLLABUS_GROUNDING.egd);
    const hub = window.GTU_SUBJECTS_HUB;
    const chList = hub && hub.getState ? (hub.getState().chapters || []) : [];
    if (state.chapterId) {
      const ch = chList.find((c) => c.chapterId === state.chapterId);
      if (ch) {
        parts.push(`Selected Chapter: ${ch.title}${ch.description ? ' — ' + ch.description.slice(0, 140) : ''}`);
        if (subId === 'egd' && Array.isArray(window.GTU_PYQ_BANK_2018_2026)) {
          const pyq = window.GTU_PYQ_BANK_2018_2026.find((p) => Number(p.unit) === Number(ch.chapterNumber));
          if (pyq && pyq.text) parts.push(`Sample GTU PYQ (${pyq.session}): ${String(pyq.text).slice(0, 180)}`);
        }
      }
    }
    return parts.join('\n');
  }

  function buildSystemInstruction(subjectId, markType, easyLang) {
    const sub = SUBJECTS.find((s) => s.id === subjectId) || SUBJECTS[0];
    const mm = MARK_MODES[markType] || MARK_MODES['4m'];
    const subjRule = subjectId === 'egd'
      ? 'Follow GTU BE01000061 and BIS SP 46:2003 engineering drawing conventions (line types, RF, 1st/3rd angle projection).'
      : (subjectId === 'pps'
        ? 'Write strict ANSI C (C89/C99) code in ```c fenced blocks with clean indentation and brief dry-run output.'
        : (subjectId === 'maths'
          ? 'Show exact step-by-step mathematical derivations and vertical fractions using LaTeX \\frac{a}{b}, \\int, \\partial, \\sum.'
          : `Follow official GTU ${sub.code} (${sub.full}) exam standards.`));
    const langRule = easyLang
      ? 'Below the standard English exam answer, append a heading "### Easy Gujarati / Hinglish Samjuti" with 2-4 crisp lines explaining the intuition simply in Gujarati/Hinglish while keeping ALL technical terms, symbols, and formulas in English.'
      : 'Answer strictly in clear academic English.';
    return [
      `You are the GTU Sem-1 Engineering Tutor for ${sub.full} (${sub.code}).`,
      'Start DIRECTLY with the core formula, definition, or answer. ZERO greetings, ZERO "Sure!", ZERO filler.',
      subjRule,
      mm.rule,
      'Format ALL math with KaTeX/LaTeX ($...$ inline, $$...$$ block). Use proper \\frac{a}{b} fractions, never ugly inline slashes for complex fractions.',
      langRule
    ].join('\n');
  }

  // ---- QUOTA & CACHE (CLIENT + FIRESTORE, ZERO BACKEND) ----
  function getLocalUsageCount(uid, dateKey) {
    try {
      const v = Number(localStorage.getItem(`gtu_ai_usage_${uid}_${dateKey}`) || '0');
      return Number.isFinite(v) && v >= 0 ? v : 0;
    } catch (_) { return 0; }
  }
  function setLocalUsageCount(uid, dateKey, count) {
    try { localStorage.setItem(`gtu_ai_usage_${uid}_${dateKey}`, String(count)); } catch (_) {}
  }

  async function refreshDailyQuota() {
    const u = getCurrentCompatUser();
    if (!u) {
      state.usedToday = 0;
      state.remainingToday = DAILY_LIMIT;
      state.usageLoaded = false;
      return;
    }
    const dateKey = getIstDateKey();
    const localUsed = getLocalUsageCount(u.uid, dateKey);
    state.usedToday = localUsed;
    state.remainingToday = Math.max(0, DAILY_LIMIT - localUsed);
    try {
      const handles = await ensureFirebaseAiSdk();
      const session = await resolveAuthSession(handles, false);
      if (!session) return;
      let serverUsed = 0;
      if (session.mode === 'modular') {
        const snap = await handles.fns.getDoc(handles.fns.doc(handles.db, 'users', session.uid, 'ai_usage', dateKey));
        serverUsed = snap.exists() ? Number(snap.data()?.count || 0) : 0;
      } else {
        const r = await fetch(fsRestUrl(`users/${encodeURIComponent(session.uid)}/ai_usage/${encodeURIComponent(dateKey)}`), {
          headers: { 'Authorization': `Bearer ${session.idToken}` }
        });
        if (r.ok) serverUsed = Number(fsRestDecodeDoc(await r.json()).count || 0);
      }
      const eff = Math.max(localUsed, Number.isFinite(serverUsed) ? serverUsed : 0);
      state.usedToday = eff;
      state.remainingToday = Math.max(0, DAILY_LIMIT - eff);
      setLocalUsageCount(session.uid, dateKey, eff);
      state.usageLoaded = true;
    } catch (_) {
      state.usageLoaded = true;
    }
    if (state.isOpen) updateQuotaBadgeDom();
  }

  async function readSharedCache(hash) {
    // 1. Instant local micro-cache (<5ms)
    const loc = getLocalCacheMap()[hash];
    if (loc && loc.answer) return { answer: loc.answer, source: 'local_cache' };
    // 2. Shared Firestore cache (<100ms)
    try {
      const handles = await ensureFirebaseAiSdk();
      const session = await resolveAuthSession(handles, false);
      if (!session) return null;
      let d = null;
      if (session.mode === 'modular') {
        const snap = await handles.fns.getDoc(handles.fns.doc(handles.db, 'ai_cache', hash));
        if (snap.exists()) d = snap.data() || null;
      } else {
        const r = await fetch(fsRestUrl(`ai_cache/${encodeURIComponent(hash)}`), {
          headers: { 'Authorization': `Bearer ${session.idToken}` }
        });
        if (r.ok) d = fsRestDecodeDoc(await r.json());
      }
      if (d && d.answer) {
        saveLocalCacheEntry(hash, { answer: d.answer, question: d.question || '', subjectId: d.subjectId || '', markType: d.markType || '', easyLang: Boolean(d.easyLang), createdAt: d.createdAt || Date.now() });
        return { answer: String(d.answer), source: 'firestore_cache' };
      }
    } catch (err) {
      console.warn('[GTU AI Tutor] ai_cache read skipped:', err && err.message || err);
    }
    return null;
  }

  async function writeSharedCache(hash, docData, knownSession = null) {
    saveLocalCacheEntry(hash, docData);
    try {
      const handles = await ensureFirebaseAiSdk();
      const session = knownSession || await resolveAuthSession(handles, false);
      if (!session) return;
      const payload = {
        question: String(docData.question || '').slice(0, MAX_QUESTION_LEN),
        answer: String(docData.answer || '').slice(0, MAX_ANSWER_LEN),
        subjectId: String(docData.subjectId || 'egd').slice(0, 32),
        markType: ['2m', '4m', '7m'].includes(docData.markType) ? docData.markType : '4m',
        easyLang: Boolean(docData.easyLang),
        createdAt: Date.now(),
        createdBy: session.uid
      };
      if (session.mode === 'modular') {
        await handles.fns.setDoc(handles.fns.doc(handles.db, 'ai_cache', hash), payload);
      } else {
        await fetch(fsRestUrl(`ai_cache?documentId=${encodeURIComponent(hash)}`), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${session.idToken}` },
          body: JSON.stringify(fsRestEncodeFields(payload))
        });
      }
    } catch (err) {
      console.warn('[GTU AI Tutor] ai_cache write skipped:', err && err.message || err);
    }
  }

  async function incrementDailyUsage(uid, dateKey, knownSession = null) {
    const nextLocal = Math.min(DAILY_LIMIT, getLocalUsageCount(uid, dateKey) + 1);
    setLocalUsageCount(uid, dateKey, nextLocal);
    state.usedToday = nextLocal;
    state.remainingToday = Math.max(0, DAILY_LIMIT - nextLocal);
    try {
      const handles = await ensureFirebaseAiSdk();
      const session = knownSession || await resolveAuthSession(handles, false);
      if (!session) return;
      if (session.mode === 'modular') {
        const ref = handles.fns.doc(handles.db, 'users', session.uid, 'ai_usage', dateKey);
        const snap = await handles.fns.getDoc(ref);
        if (!snap.exists()) {
          await handles.fns.setDoc(ref, { count: 1, dateKey, updatedAt: Date.now() });
          state.usedToday = 1;
          state.remainingToday = DAILY_LIMIT - 1;
          setLocalUsageCount(session.uid, dateKey, 1);
        } else {
          const cur = Number(snap.data()?.count || 0);
          if (cur < DAILY_LIMIT) {
            await handles.fns.updateDoc(ref, { count: cur + 1, dateKey, updatedAt: Date.now() });
            state.usedToday = cur + 1;
            state.remainingToday = Math.max(0, DAILY_LIMIT - (cur + 1));
            setLocalUsageCount(session.uid, dateKey, cur + 1);
          }
        }
      } else {
        const basePath = `users/${encodeURIComponent(session.uid)}/ai_usage`;
        const getRes = await fetch(fsRestUrl(`${basePath}/${encodeURIComponent(dateKey)}`), {
          headers: { 'Authorization': `Bearer ${session.idToken}` }
        });
        if (getRes.status === 404) {
          await fetch(fsRestUrl(`${basePath}?documentId=${encodeURIComponent(dateKey)}`), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${session.idToken}` },
            body: JSON.stringify(fsRestEncodeFields({ count: 1, dateKey, updatedAt: Date.now() }))
          });
          state.usedToday = 1;
          state.remainingToday = DAILY_LIMIT - 1;
          setLocalUsageCount(session.uid, dateKey, 1);
        } else if (getRes.ok) {
          const cur = Number(fsRestDecodeDoc(await getRes.json()).count || 0);
          if (cur < DAILY_LIMIT) {
            await fetch(fsRestUrl(`${basePath}/${encodeURIComponent(dateKey)}`), {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${session.idToken}` },
              body: JSON.stringify(fsRestEncodeFields({ count: cur + 1, dateKey, updatedAt: Date.now() }))
            });
            state.usedToday = cur + 1;
            state.remainingToday = Math.max(0, DAILY_LIMIT - (cur + 1));
            setLocalUsageCount(session.uid, dateKey, cur + 1);
          }
        }
      }
    } catch (err) {
      console.warn('[GTU AI Tutor] ai_usage write warning:', err && err.message || err);
    }
    updateQuotaBadgeDom();
  }

  // ---- MARKDOWN + KATEX + SYNTAX-HIGHLIGHTED CODE RENDERER ----
  function highlightCode(code, lang) {
    let html = esc(code);
    const l = String(lang || '').toLowerCase();
    if (l === 'c' || l === 'cpp' || l === 'js' || l === 'javascript' || l === 'java' || !l) {
      html = html.replace(/(\/\/[^\n]*)/g, '<span class="gtu-tok-cmt">$1</span>');
      html = html.replace(/\b(int|float|double|char|void|return|if|else|for|while|do|switch|case|break|continue|struct|union|typedef|const|static|include|define|printf|scanf|malloc|calloc|free|main|let|var|function|async|await)\b/g, '<span class="gtu-tok-kw">$1</span>');
      html = html.replace(/\b(\d+(?:\.\d+)?)\b/g, '<span class="gtu-tok-num">$1</span>');
    }
    return html;
  }

  function renderMathExpr(tex, displayMode) {
    const clean = String(tex || '').trim();
    if (!clean) return '';
    try {
      if (window.katex && typeof window.katex.renderToString === 'function') {
        return window.katex.renderToString(clean, { displayMode: Boolean(displayMode), throwOnError: false, strict: 'ignore' });
      }
    } catch (_) {}
    return `<code class="gtu-math-fallback">${esc(clean)}</code>`;
  }

  function renderRichMarkdown(raw) {
    let text = String(raw || '');
    const placeholders = [];
    const stash = (html) => {
      const id = `\u0000P${placeholders.length}\u0000`;
      placeholders.push(html);
      return id;
    };
    // Fenced code blocks first
    text = text.replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, (_, lang, code) =>
      stash(`<pre class="gtu-ai-pre"><div class="gtu-ai-code-hdr">${esc((lang || 'CODE').toUpperCase())}</div><code>${highlightCode(code.trimEnd(), lang)}</code></pre>`)
    );
    // Display math $$...$$ and \[...\]
    text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => stash(`<div class="gtu-ai-math-blk">${renderMathExpr(tex, true)}</div>`));
    text = text.replace(/\\\[([\s\S]+?)\\\]/g, (_, tex) => stash(`<div class="gtu-ai-math-blk">${renderMathExpr(tex, true)}</div>`));
    // Inline math $...$ and \(...\)
    text = text.replace(/(?<!\\)\$([^$\n]+?)\$/g, (_, tex) => stash(renderMathExpr(tex, false)));
    text = text.replace(/\\\(([\s\S]+?)\\\)/g, (_, tex) => stash(renderMathExpr(tex, false)));
    // Inline code
    text = text.replace(/`([^`\n]+)`/g, (_, code) => stash(`<code class="gtu-ai-ic">${esc(code)}</code>`));

    // Escape remaining prose & apply lightweight markdown formatting
    text = esc(text);
    text = text.replace(/^###\s+(.+)$/gm, '<h4 class="gtu-ai-h4">$1</h4>');
    text = text.replace(/^##\s+(.+)$/gm, '<h3 class="gtu-ai-h3">$1</h3>');
    text = text.replace(/^#\s+(.+)$/gm, '<h3 class="gtu-ai-h3">$1</h3>');
    text = text.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    text = text.replace(/^\s*[-*]\s+(.+)$/gm, '<div class="gtu-ai-li">• $1</div>');
    text = text.replace(/^\s*(\d+)\.\s+(.+)$/gm, '<div class="gtu-ai-li"><strong>$1.</strong> $2</div>');
    text = text.replace(/\n{2,}/g, '<br/><br/>').replace(/\n/g, '<br/>');

    // Restore stashed HTML
    text = text.replace(/\u0000P(\d+)\u0000/g, (_, idx) => placeholders[Number(idx)] || '');
    return text;
  }

  // ---- ASK AI (CACHE -> QUOTA -> STREAM -> CACHE -> INCREMENT) ----
  async function askQuestion(overrideText) {
    if (state.streaming) return;
    const rawQ = String(overrideText !== undefined ? overrideText : (document.getElementById('gtuAiQuestionInp')?.value ?? state.question)).trim();
    const photoDataUrl = String(state.photoDataUrl || '');
    const hasPhoto = Boolean(photoDataUrl);
    state.question = rawQ;
    state.errorMsg = '';
    if (!rawQ && !hasPhoto) { toast('Please type your engineering doubt or attach a question photo.'); return; }
    if (rawQ.length > MAX_QUESTION_LEN) {
      state.errorMsg = `Question is too long (${rawQ.length}/${MAX_QUESTION_LEN} chars). Please shorten it.`;
      render();
      return;
    }

    const user = getCurrentCompatUser();
    if (!user) {
      state.errorMsg = '🔒 Please sign in to use the Engineering AI Doubt Solver (authenticated-users mode enforced).';
      render();
      return;
    }

    const t0 = performance.now();
    const effectiveQ = rawQ || 'Analyze the attached engineering question photo and provide a clear step-by-step solution.';
    const normKey = normalizeCacheKey(state.subjectId, state.markType, state.easyLang, effectiveQ);
    const hash = await sha256Hex(normKey);

    // 1. Check Shared Smart Cache BEFORE Gemini (text-only; NEVER cache private photos!)
    if (!hasPhoto) {
      const cached = await readSharedCache(hash);
      if (cached && cached.answer) {
        state.streamText = cached.answer;
        state.lastSource = 'cache';
        state.lastLatencyMs = Math.max(1, Math.round(performance.now() - t0));
        state.streaming = false;
        addHistoryItem({ hash, subjectId: state.subjectId, markType: state.markType, easyLang: state.easyLang, question: rawQ, answer: cached.answer, source: 'cache', ts: Date.now() });
        toast(`⚡ Instant Cache Hit (${state.lastLatencyMs}ms • 0 Quota Used)`);
        render();
        return;
      }
    }

    // 2. Enforce Per-Student Daily Limit (15 fresh doubts / day in IST)
    await refreshDailyQuota();
    if (state.usedToday >= DAILY_LIMIT) {
      state.errorMsg = `⏳ Daily limit reached (${DAILY_LIMIT}/${DAILY_LIMIT} fresh doubts used today in IST). Previously cached questions remain instant & free! Resets at 12:00 AM IST.`;
      render();
      return;
    }

    // 3. Real-time streaming via Official Firebase AI Logic Client SDK (gemini-2.5-flash)
    state.streaming = true;
    state.streamText = '';
    state.lastSource = 'live';
    state.lastLatencyMs = 0;
    render();

    const dateKey = getIstDateKey();
    let fullText = '';
    let firstTokenMs = 0;
    let handles = null;
    let session = null;
    try {
      handles = await ensureFirebaseAiSdk().catch(() => null);
      session = await resolveAuthSession(handles, false);
      if (!session) {
        throw new Error('AUTH_REQUIRED');
      }
      const mm = MARK_MODES[state.markType] || MARK_MODES['4m'];
      const sysInst = buildSystemInstruction(state.subjectId, state.markType, state.easyLang);
      const grounding = getSelectedChapterContext();
      const prompt = `Syllabus Context:\n${grounding}\n\nStudent Doubt (${mm.label}): ${effectiveQ}`;
      const ansEl = document.getElementById('gtuAiAnswerBody');
      const appendChunk = (txt) => {
        if (!txt) return;
        if (!firstTokenMs) firstTokenMs = Math.round(performance.now() - t0);
        fullText += txt;
        state.streamText = fullText;
        if (ansEl) {
          ansEl.innerHTML = renderRichMarkdown(fullText) + '<span class="gtu-ai-cursor">▍</span>';
          const scroller = document.getElementById('gtuAiScroll');
          if (scroller) scroller.scrollTop = scroller.scrollHeight;
        }
      };

      if (session.mode === 'modular') {
        const model = handles.fns.getGenerativeModel(handles.ai, {
          model: 'gemini-2.5-flash',
          systemInstruction: sysInst,
          generationConfig: {
            maxOutputTokens: mm.maxTokens,
            temperature: 0.35
          }
        });
        const modInput = hasPhoto
          ? [
              prompt,
              {
                inlineData: {
                  mimeType: 'image/jpeg',
                  data: photoDataUrl.includes(',') ? photoDataUrl.split(',')[1] : photoDataUrl
                }
              }
            ]
          : prompt;
        const streamResult = await model.generateContentStream(modInput);
        for await (const chunk of streamResult.stream) {
          appendChunk(typeof chunk.text === 'function' ? chunk.text() : '');
        }
      } else {
        try {
          await streamViaFirebaseAiLogicRest(session, handles, {
            sysInst,
            prompt,
            maxTokens: mm.maxTokens,
            photoDataUrl,
            onTextChunk: appendChunk
          });
        } catch (streamErr) {
          const sMsg = String(streamErr && (streamErr.message || streamErr.code) || streamErr);
          const isAppCheckErr = /app[\s_-]*check|deactivated/i.test(sMsg);
          if (streamErr && streamErr.status === 401 && !isAppCheckErr) {
            const refreshed = await resolveAuthSession(handles, true);
            if (!refreshed) throw streamErr;
            session = refreshed;
            fullText = '';
            await streamViaFirebaseAiLogicRest(session, handles, {
              sysInst,
              prompt,
              maxTokens: mm.maxTokens,
              photoDataUrl,
              onTextChunk: appendChunk
            });
          } else {
            throw streamErr;
          }
        }
      }
      if (!fullText.trim()) throw new Error('Empty response received from Gemini.');

      state.lastLatencyMs = firstTokenMs || Math.round(performance.now() - t0);
      state.streaming = false;

      // 4. Save text-only answers to shared immutable cache + deduct 1 daily fresh quota
      const tasks = [incrementDailyUsage(session.uid, dateKey, session)];
      if (!hasPhoto) {
        tasks.push(writeSharedCache(hash, {
          question: effectiveQ.slice(0, MAX_QUESTION_LEN),
          answer: fullText.slice(0, MAX_ANSWER_LEN),
          subjectId: state.subjectId,
          markType: state.markType,
          easyLang: state.easyLang,
          createdAt: Date.now()
        }, session));
      }
      await Promise.all(tasks);
      if (!hasPhoto) {
        addHistoryItem({ hash, subjectId: state.subjectId, markType: state.markType, easyLang: state.easyLang, question: rawQ, answer: fullText, source: 'live', ts: Date.now() });
      }
      state.photoDataUrl = '';
      state.photoName = '';
      render();
    } catch (err) {
      const msg = String(err && (err.message || err.code) || err);
      const isAppCheckOrDeactivated = /app[\s_-]*check|deactivated/i.test(msg);

      // Secure authenticated Cloudflare Worker fallback (ONLY when Firebase AI Logic rejects App Check / is deactivated)
      let workerFallbackNote = '';
      if (isAppCheckOrDeactivated && session && session.idToken) {
        try {
          const wf = await callWorkerAiFallback(session, {
            rawQ: effectiveQ,
            subjectId: state.subjectId,
            markType: state.markType,
            easyLang: state.easyLang,
            photoDataUrl
          });
          if (wf.ok && wf.answer) {
            state.streamText = wf.answer;
            state.lastSource = wf.cached ? 'cache' : 'worker';
            state.lastLatencyMs = Math.max(1, Math.round(performance.now() - t0));
            state.streaming = false;
            state.errorMsg = '';
            const tasks = [incrementDailyUsage(session.uid, dateKey, session)];
            if (!hasPhoto) {
              tasks.push(writeSharedCache(hash, {
                question: effectiveQ.slice(0, MAX_QUESTION_LEN),
                answer: wf.answer.slice(0, MAX_ANSWER_LEN),
                subjectId: state.subjectId,
                markType: state.markType,
                easyLang: state.easyLang,
                createdAt: Date.now()
              }, session));
              addHistoryItem({ hash, subjectId: state.subjectId, markType: state.markType, easyLang: state.easyLang, question: rawQ, answer: wf.answer, source: wf.cached ? 'cache' : 'live', ts: Date.now() });
            }
            await Promise.all(tasks);
            state.photoDataUrl = '';
            state.photoName = '';
            render();
            return;
          }
          workerFallbackNote = ` [Worker fallback: HTTP ${wf.status}${wf.errorCode ? ' ' + wf.errorCode : ''}]`;
        } catch (wfErr) {
          workerFallbackNote = ` [Worker fallback unreachable: ${String(wfErr?.message || wfErr).slice(0, 80)}]`;
        }
      }

      state.streaming = false;
      if (!fullText) state.lastSource = '';
      if (isAppCheckOrDeactivated) {
        if (!state.lastAppCheckError && handles && handles.appCheck) {
          try { await getAppCheckHeaderToken(handles); } catch (_) {}
        }
        const acDetail = state.lastAppCheckError ? ' [Token error: ' + String(state.lastAppCheckError).slice(0, 180) + ']' : '';
        state.errorMsg = '🛡️ Firebase App Check / AI Logic rejected this request ("' + msg.slice(0, 360) + '")' + acDetail + workerFallbackNote + '. Admin fix: in Firebase Console → App Check → Firebase AI Logic, keep App Check ENFORCED with an active reCAPTCHA Enterprise key allowing egd360drawing.web.app, and/or deploy the updated Worker fallback (npx wrangler deploy inside worker/).';
      } else if (/api[\s_-]*key/i.test(msg)) {
        state.errorMsg = '🔑 Firebase API key rejected: ' + msg.slice(0, 220);
      } else if (msg.includes('AUTH_REQUIRED') || /id token|token expired|invalid jwt/i.test(msg) || (err?.status === 401 && !isAppCheckOrDeactivated)) {
        state.errorMsg = '🔒 Your login session expired. Please tap Log Out and sign in once to refresh your Firebase session.';
      } else if (msg.includes('AI Logic') || msg.includes('not been used') || msg.includes('403') || msg.includes('404')) {
        state.errorMsg = '⚠️ Enable "Firebase AI Logic → Gemini Developer API" in Firebase Console (free Spark tier) for project gen-lang-client-0312185195. Details: ' + msg.slice(0, 240);
      } else if (msg.includes('429') || msg.includes('quota') || msg.includes('RESOURCE_EXHAUSTED')) {
        state.errorMsg = '⏳ Gemini free-tier rate limit hit briefly. Please wait a few seconds and retry.';
      } else {
        state.errorMsg = '⚠️ Could not stream answer: ' + msg.slice(0, 300);
      }
      render();
    }
  }

  // ---- STYLES & UI ----
  function ensureStyles() {
    if (document.getElementById('gtuAiTutorStyles')) return;
    const st = document.createElement('style');
    st.id = 'gtuAiTutorStyles';
    st.textContent = `
      #gtuAiTutorOverlay {
        position: fixed; inset: 0; z-index: 2147483620; display: none;
        background: radial-gradient(circle at top right,#0f1d38 0%,#060b16 55%,#04070f 100%);
        color: #F8FAFC; font-family: system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;
        flex-direction: column;
      }
      #gtuAiTutorOverlay.open { display: flex; }
      .gtu-ai-hdr {
        display: flex; align-items: center; justify-content: space-between; gap: 8px;
        padding: 12px 14px; background: rgba(7,13,25,0.94); border-bottom: 1px solid rgba(56,189,248,0.22);
        flex-shrink: 0;
      }
      .gtu-ai-scroll { flex: 1; overflow-y: auto; overflow-x: hidden; padding: 12px 14px 16px; max-width: 960px; width: 100%; margin: 0 auto; box-sizing: border-box; }
      .gtu-ai-card {
        background: rgba(15,23,42,0.92); border: 1px solid rgba(148,163,184,0.22);
        border-radius: 16px; padding: 13px 14px; margin-bottom: 12px; box-sizing: border-box; min-width: 0; overflow-wrap: anywhere;
      }
      .gtu-ai-pills { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 4px; scrollbar-width: none; }
      .gtu-ai-pills::-webkit-scrollbar { display: none; }
      .gtu-ai-pill {
        white-space: nowrap; flex-shrink: 0; border-radius: 999px; padding: 6px 11px;
        font-size: 11.5px; font-weight: 800; cursor: pointer;
        border: 1px solid rgba(148,163,184,0.28); background: rgba(7,13,25,0.85); color: #CBD5E1;
      }
      .gtu-ai-pill.active { background: linear-gradient(135deg,#0284C7,#0EA5E9); border-color: #7DD3FC; color: #041221; }
      .gtu-ai-badge {
        display: inline-flex; align-items: center; gap: 4px; font-size: 10.5px; font-weight: 900;
        padding: 3px 9px; border-radius: 999px; border: 1px solid transparent;
      }
      .gtu-ai-badge.ok { background: rgba(16,185,129,0.18); color: #6EE7B7; border-color: rgba(16,185,129,0.45); }
      .gtu-ai-badge.warn { background: rgba(245,158,11,0.2); color: #FCD34D; border-color: rgba(245,158,11,0.45); }
      .gtu-ai-badge.err { background: rgba(239,68,68,0.2); color: #FCA5A5; border-color: rgba(239,68,68,0.45); }
      .gtu-ai-badge.cache { background: rgba(56,189,248,0.2); color: #7DD3FC; border-color: rgba(56,189,248,0.45); }
      .gtu-ai-select, .gtu-ai-textarea {
        width: 100%; box-sizing: border-box; border-radius: 11px; border: 1px solid rgba(148,163,184,0.28);
        background: #070D19; color: #F8FAFC; font-size: 13px; padding: 9px 11px; outline: none; font-family: inherit;
      }
      .gtu-ai-textarea:focus, .gtu-ai-select:focus { border-color: #38BDF8; box-shadow: 0 0 0 2px rgba(56,189,248,0.2); }
      .gtu-ai-footer {
        flex-shrink: 0; padding: 10px 14px calc(10px + env(safe-area-inset-bottom,0px));
        background: rgba(7,13,25,0.96); border-top: 1px solid rgba(148,163,184,0.2);
      }
      .gtu-ai-footer-inner { max-width: 960px; margin: 0 auto; display: flex; gap: 8px; align-items: flex-end; }
      .gtu-ai-send {
        background: linear-gradient(135deg,#0284C7,#2563EB); color: #fff; border: none; border-radius: 12px;
        padding: 11px 16px; font-size: 13px; font-weight: 900; cursor: pointer; white-space: nowrap; flex-shrink: 0;
      }
      .gtu-ai-send:disabled { opacity: 0.55; cursor: not-allowed; }
      .gtu-ai-btn {
        border: 1px solid rgba(148,163,184,0.28); background: rgba(30,41,59,0.88); color: #E2E8F0;
        border-radius: 9px; padding: 6px 9px; font-size: 11px; font-weight: 800; cursor: pointer;
        white-space: nowrap; flex-shrink: 0;
      }
      .gtu-ai-btn.danger { border-color: rgba(239,68,68,0.45); color: #FCA5A5; }
      .gtu-ai-ans { font-size: 13.5px; line-height: 1.62; color: #E2E8F0; word-break: break-word; }
      .gtu-ai-h3 { font-size: 15px; font-weight: 900; color: #7DD3FC; margin: 10px 0 4px; }
      .gtu-ai-h4 { font-size: 13.5px; font-weight: 900; color: #FCD34D; margin: 12px 0 4px; border-top: 1px solid rgba(148,163,184,0.18); padding-top: 8px; }
      .gtu-ai-li { margin: 3px 0; padding-left: 4px; }
      .gtu-ai-math-blk { overflow-x: auto; padding: 8px 10px; margin: 8px 0; border-radius: 10px; background: rgba(2,6,23,0.75); border: 1px solid rgba(56,189,248,0.2); text-align: center; }
      .gtu-ai-pre { overflow-x: auto; background: #020617; border: 1px solid rgba(148,163,184,0.24); border-radius: 11px; padding: 0 10px 8px; margin: 8px 0; font-family: ui-monospace,SFMono-Regular,Menlo,monospace; font-size: 11px; color: #E2E8F0; }
      .gtu-ai-code-hdr { font-size: 9.5px; font-weight: 900; color: #38BDF8; padding: 5px 0; border-bottom: 1px solid rgba(148,163,184,0.16); margin-bottom: 6px; letter-spacing: 0.6px; }
      .gtu-ai-ic { background: rgba(30,41,59,0.9); color: #7DD3FC; padding: 1px 5px; border-radius: 5px; font-size: 12px; }
      .gtu-tok-kw { color: #38BDF8; font-weight: 700; }
      .gtu-tok-num { color: #FCD34D; }
      .gtu-tok-cmt { color: #64748B; font-style: italic; }
      .gtu-ai-cursor { color: #38BDF8; font-weight: 900; animation: gtuBlink 0.9s steps(2, start) infinite; }
      @keyframes gtuBlink { to { visibility: hidden; } }
    `;
    document.head.appendChild(st);
  }

  function ensureOverlay() {
    ensureStyles();
    let ov = document.getElementById('gtuAiTutorOverlay');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'gtuAiTutorOverlay';
      ov.setAttribute('role', 'dialog');
      ov.setAttribute('aria-modal', 'true');
      ov.setAttribute('aria-label', 'Engineering AI Doubt Solver & Tutor');
      document.body.appendChild(ov);
    }
    return ov;
  }

  function updateQuotaBadgeDom() {
    const el = document.getElementById('gtuAiQuotaBadge');
    if (!el) return;
    el.textContent = `${state.remainingToday}/${DAILY_LIMIT} Doubts Left Today`;
    el.className = `gtu-ai-badge ${state.remainingToday <= 0 ? 'err' : (state.remainingToday <= 3 ? 'warn' : 'ok')}`;
  }

  function getChaptersForSubject(subId) {
    const hub = window.GTU_SUBJECTS_HUB;
    const all = hub && hub.getState ? (hub.getState().chapters || []) : [];
    return all.filter((c) => String(c.subjectId || '').toLowerCase() === String(subId || '').toLowerCase());
  }

  function render() {
    const ov = ensureOverlay();
    ov.classList.toggle('open', state.isOpen);
    if (!state.isOpen) return;

    const u = getCurrentCompatUser();
    const chapters = getChaptersForSubject(state.subjectId);
    const quotaCls = state.remainingToday <= 0 ? 'err' : (state.remainingToday <= 3 ? 'warn' : 'ok');
    const sourceBadge = state.lastSource === 'cache'
      ? `<span class="gtu-ai-badge cache">⚡ Instant Cache Hit (${state.lastLatencyMs}ms • 0 Quota)</span>`
      : (state.lastSource === 'worker'
          ? `<span class="gtu-ai-badge ok">● Secure Backend (${state.lastLatencyMs}ms)</span>`
          : (state.lastSource === 'live'
              ? (state.streaming
                  ? `<span class="gtu-ai-badge warn">● Streaming gemini-2.5-flash...</span>`
                  : (state.lastLatencyMs > 0
                      ? `<span class="gtu-ai-badge ok">● First Token ${state.lastLatencyMs}ms</span>`
                      : ''))
              : ''));

    const histHtml = state.showHistory ? `
      <div class="gtu-ai-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
          <strong style="font-size:13px;color:#F8FAFC;">Saved Doubts (${state.history.length})</strong>
          ${state.history.length ? `<button type="button" class="gtu-ai-btn danger" id="gtuAiClearHistBtn">🗑️ Delete All</button>` : ''}
        </div>
        ${state.history.map((h) => `
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;padding:8px 10px;border-radius:10px;background:rgba(7,13,25,0.75);border:1px solid rgba(148,163,184,0.16);margin-bottom:6px;">
            <div style="min-width:0;flex:1;cursor:pointer;" data-ai-load-h="${esc(h.hash)}">
              <div style="font-size:10px;font-weight:800;color:#7DD3FC;">${esc(h.subjectId.toUpperCase())} • ${esc((MARK_MODES[h.markType]?.label) || h.markType)} • ${h.source === 'cache' ? '⚡ Cached' : 'Live'}</div>
              <div style="font-size:12.5px;font-weight:700;color:#E2E8F0;margin-top:2px;">${esc(h.question)}</div>
            </div>
            <button type="button" class="gtu-ai-btn danger" style="padding:4px 8px;" title="Delete doubt" data-ai-del-h="${esc(h.hash)}">🗑️</button>
          </div>
        `).join('') || `<div style="font-size:12px;color:#94A3B8;">No saved doubts yet.</div>`}
      </div>
    ` : '';

    ov.innerHTML = `
      <div class="gtu-ai-hdr">
        <div style="display:flex;align-items:center;gap:8px;min-width:0;">
          <button type="button" class="gtu-ai-btn" id="gtuAiCloseBtn">← Back</button>
          <div style="min-width:0;">
            <div style="font-size:14.5px;font-weight:900;color:#F8FAFC;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">🤖 AI Doubt Solver &amp; Tutor</div>
            <div style="font-size:10px;color:#7DD3FC;font-weight:700;">Firebase AI Logic • gemini-2.5-flash • reCAPTCHA Enterprise</div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:5px;flex-shrink:0;">
          <button type="button" class="gtu-ai-btn" id="gtuAiHistToggleBtn">${state.showHistory ? 'Hide' : `History (${state.history.length})`}</button>
          ${u ? `<button type="button" class="gtu-ai-btn danger" id="gtuAiLogoutBtn" title="Log Out">Log Out</button>` : ''}
        </div>
      </div>

      <div class="gtu-ai-scroll" id="gtuAiScroll">
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:10px;">
          <span id="gtuAiQuotaBadge" class="gtu-ai-badge ${quotaCls}">${state.remainingToday}/${DAILY_LIMIT} Doubts Left Today</span>
          <span class="gtu-ai-badge cache">🛡️ Fraud Defense</span>
          ${sourceBadge}
        </div>

        <div class="gtu-ai-card">
          <div class="gtu-ai-pills" style="margin-bottom:8px;">
            ${SUBJECTS.map((s) => `<button type="button" class="gtu-ai-pill ${state.subjectId === s.id ? 'active' : ''}" data-ai-sub="${s.id}">${esc(s.name)}</button>`).join('')}
          </div>
          <div style="display:grid;grid-template-columns:1fr;gap:8px;margin-bottom:9px;">
            <select id="gtuAiChapterSel" class="gtu-ai-select" aria-label="Select Chapter for Syllabus Grounding">
              <option value="">All Chapters (Full Syllabus Grounding)</option>
              ${chapters.map((c) => `<option value="${esc(c.chapterId)}" ${state.chapterId === c.chapterId ? 'selected' : ''}>${esc(c.title)}</option>`).join('')}
            </select>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <div class="gtu-ai-pills" style="padding-bottom:0;">
              ${Object.values(MARK_MODES).map((m) => `<button type="button" class="gtu-ai-pill ${state.markType === m.id ? 'active' : ''}" data-ai-mark="${m.id}">${esc(m.label)}</button>`).join('')}
            </div>
            <label style="display:inline-flex;align-items:center;gap:6px;font-size:11.5px;font-weight:800;color:#6EE7B7;cursor:pointer;white-space:nowrap;">
              <input type="checkbox" id="gtuAiEasyLangChk" ${state.easyLang ? 'checked' : ''} style="accent-color:#10B981;" />
              Easy Gujarati / Hinglish
            </label>
          </div>
        </div>

        ${histHtml}

        ${state.errorMsg ? `
          <div class="gtu-ai-card" style="border-color:rgba(239,68,68,0.55);background:rgba(127,29,29,0.28);color:#FECACA;font-size:12.5px;font-weight:700;line-height:1.5;">
            ${esc(state.errorMsg)}
          </div>
        ` : ''}

        <div class="gtu-ai-card" id="gtuAiAnswerCard">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
            <span style="font-size:11.5px;font-weight:900;color:#94A3B8;text-transform:uppercase;letter-spacing:0.4px;">Exam-Ready Answer</span>
            <div style="display:flex;gap:6px;">
              ${state.streamText ? `<button type="button" class="gtu-ai-btn" id="gtuAiCopyBtn">📋 Copy</button><button type="button" class="gtu-ai-btn danger" id="gtuAiClearAnsBtn">🗑️ Clear</button>` : ''}
            </div>
          </div>
          <div id="gtuAiAnswerBody" class="gtu-ai-ans">
            ${state.streamText
              ? renderRichMarkdown(state.streamText) + (state.streaming ? '<span class="gtu-ai-cursor">▍</span>' : '')
              : `<div style="color:#94A3B8;font-size:12.8px;line-height:1.55;">Ask any GTU Sem-1 doubt (${esc(SUBJECTS.find((s) => s.id === state.subjectId)?.full || 'Engineering')}). Answers stream live in <strong style="color:#7DD3FC;">exam-ready KaTeX / ANSI C format</strong> — repeated questions load instantly from shared cache using <strong style="color:#6EE7B7;">0 quota</strong>.</div>`}
          </div>
        </div>
      </div>

      <div class="gtu-ai-footer">
        ${state.photoDataUrl ? `
          <div style="max-width:960px;margin:0 auto 6px;display:flex;align-items:center;gap:8px;font-size:11px;color:#7DD3FC;">
            <img src="${esc(state.photoDataUrl)}" alt="Attached" style="width:28px;height:28px;object-fit:cover;border-radius:6px;border:1px solid rgba(56,189,248,0.45);" />
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;">${esc(state.photoName || 'Attached question photo')}</span>
            <button type="button" class="gtu-ai-btn danger" id="gtuAiRemovePhotoBtn" style="padding:2px 7px;">✕</button>
          </div>
        ` : ''}
        <div class="gtu-ai-footer-inner">
          <label class="gtu-ai-btn" title="Attach or capture question photo" style="padding:10px 11px;font-size:15px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;">
            📷
            <input type="file" id="gtuAiPhotoInp" accept="image/*" style="display:none;" />
          </label>
          <textarea id="gtuAiQuestionInp" class="gtu-ai-textarea" rows="2" maxlength="${MAX_QUESTION_LEN}" placeholder="Ask a doubt (e.g., Derive Thevenin's theorem / State L'Hopital's rule / Explain Diagonal Scale)...">${esc(state.question)}</textarea>
          <button type="button" class="gtu-ai-send" id="gtuAiSendBtn" ${state.streaming ? 'disabled' : ''}>${state.streaming ? '...' : 'Ask AI →'}</button>
        </div>
      </div>
    `;

    ov.querySelector('#gtuAiCloseBtn').onclick = close;
    ov.querySelector('#gtuAiHistToggleBtn').onclick = () => { state.showHistory = !state.showHistory; render(); };
    ov.querySelector('#gtuAiLogoutBtn')?.addEventListener('click', () => {
      close();
      if (window.GTU_ADMIN_MONETIZATION && typeof window.GTU_ADMIN_MONETIZATION.handleAccountLogout === 'function') {
        window.GTU_ADMIN_MONETIZATION.handleAccountLogout();
      } else if (window.firebase && window.firebase.auth) {
        window.firebase.auth().signOut().catch(() => {});
      }
    });
    ov.querySelector('#gtuAiClearHistBtn')?.addEventListener('click', clearAllHistory);
    ov.querySelector('#gtuAiCopyBtn')?.addEventListener('click', () => {
      navigator.clipboard?.writeText(state.streamText).then(() => toast('📋 Answer copied!')).catch(() => toast('Copy unavailable.'));
    });
    ov.querySelector('#gtuAiClearAnsBtn')?.addEventListener('click', () => {
      state.streamText = '';
      state.lastSource = '';
      state.errorMsg = '';
      render();
    });
    ov.querySelectorAll('[data-ai-sub]').forEach((b) => {
      b.onclick = () => { state.subjectId = b.dataset.aiSub; state.chapterId = ''; render(); };
    });
    ov.querySelector('#gtuAiChapterSel').onchange = (e) => { state.chapterId = e.target.value; };
    ov.querySelectorAll('[data-ai-mark]').forEach((b) => {
      b.onclick = () => { state.markType = b.dataset.aiMark; render(); };
    });
    ov.querySelector('#gtuAiEasyLangChk').onchange = (e) => { state.easyLang = Boolean(e.target.checked); };
    ov.querySelectorAll('[data-ai-load-h]').forEach((el) => {
      el.onclick = () => {
        const hit = state.history.find((x) => x.hash === el.dataset.aiLoadH);
        if (!hit) return;
        state.subjectId = hit.subjectId;
        state.markType = hit.markType;
        state.easyLang = Boolean(hit.easyLang);
        state.question = hit.question;
        state.streamText = hit.answer;
        state.lastSource = 'cache';
        state.lastLatencyMs = 1;
        state.showHistory = false;
        render();
      };
    });
    ov.querySelectorAll('[data-ai-del-h]').forEach((b) => {
      b.onclick = (e) => { e.stopPropagation(); deleteHistoryItem(b.dataset.aiDelH); };
    });
    ov.querySelector('#gtuAiRemovePhotoBtn')?.addEventListener('click', () => {
      state.photoDataUrl = '';
      state.photoName = '';
      render();
    });
    ov.querySelector('#gtuAiPhotoInp')?.addEventListener('change', async (e) => {
      const f = e.target && e.target.files && e.target.files[0];
      if (!f) return;
      try {
        const dataUrl = await compressImageToJpegDataUrl(f, 800, 0.78);
        state.photoDataUrl = dataUrl;
        state.photoName = String(f.name || 'photo.jpg').slice(0, 60);
        render();
      } catch (imgErr) {
        toast(String(imgErr && imgErr.message || 'Could not load image.'));
      }
    });
    const inp = ov.querySelector('#gtuAiQuestionInp');
    inp.oninput = () => { state.question = inp.value; };
    inp.onkeydown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); askQuestion(); }
    };
    ov.querySelector('#gtuAiSendBtn').onclick = () => askQuestion();
  }

  function open(opts = {}) {
    if (opts && typeof opts === 'object') {
      if (opts.subjectId && SUBJECTS.some((s) => s.id === String(opts.subjectId).toLowerCase())) {
        state.subjectId = String(opts.subjectId).toLowerCase();
      } else if (window.GTU_SUBJECTS_HUB && window.GTU_SUBJECTS_HUB.getState) {
        const curSub = String(window.GTU_SUBJECTS_HUB.getState().selectedSubjectId || '').toLowerCase();
        if (SUBJECTS.some((s) => s.id === curSub)) state.subjectId = curSub;
      }
      if (opts.chapterId !== undefined) state.chapterId = String(opts.chapterId || '');
      if (opts.prefill) state.question = String(opts.prefill);
    }
    loadHistory();
    const curUser = getCurrentCompatUser();
    if (curUser && curUser.uid) {
      const localUsed = getLocalUsageCount(curUser.uid, getIstDateKey());
      state.usedToday = localUsed;
      state.remainingToday = Math.max(0, DAILY_LIMIT - localUsed);
    } else {
      state.usedToday = 0;
      state.remainingToday = DAILY_LIMIT;
    }
    state.isOpen = true;
    state.errorMsg = '';
    render();
    ensureFirebaseAiSdk().catch(() => {});
    refreshDailyQuota();
  }

  function close() {
    state.isOpen = false;
    document.getElementById('gtuAiTutorOverlay')?.classList.remove('open');
  }

  // Override legacy AI modal opener & floating AI Tutor pill cleanly
  window.openEgdAiModal = function (prefillText = '', opts = {}) {
    open({ ...(opts || {}), prefill: prefillText || opts?.prefill || '' });
  };
  document.addEventListener('click', (e) => {
    const fab = e.target && e.target.closest ? e.target.closest('#egdAiFab') : null;
    if (fab) {
      e.preventDefault();
      e.stopPropagation();
      open({});
    }
  }, true);

  window.GTU_AI_TUTOR = {
    open,
    close,
    ask: askQuestion,
    clearHistory: clearAllHistory,
    deleteHistoryItem,
    getIstDateKey,
    normalizeCacheKey,
    sha256Hex,
    renderRichMarkdown,
    getReCaptchaV3SiteKey,
    getState: () => state
  };
})();
