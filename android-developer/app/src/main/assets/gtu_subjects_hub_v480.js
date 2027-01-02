/* ============================================================================
 * GTU STUDY SEM 1 — 6-SUBJECT GTU ENGINEERING LEARNING PLATFORM (v4.8.0)
 * Shared across Website (https://egd360drawing.web.app), Student APK (com.egd.app)
 * & Developer APK (com.egd360.app)
 *
 * - Primary post-login landing screen: SubjectsHomeScreen (Sleek Dark UI)
 * - 6 Default Subject Folders: EGD, PPS, PHYSICS, IPDC, BEE, MATHS
 * - Clicking EGD launches the ENTIRE existing EGD Drafting Studio app untouched
 *   with a clean sticky "← All Subjects" header button to switch back anytime
 * - Pre-seeded deterministic GTU Sem-1 (NEP-2024) chapters for PPS/PHYSICS/IPDC/BEE/MATHS
 * - Official GTU Syllabus PDFs bundled locally (offline-ready, zero Storage quota)
 * - Zero-cost Cloudinary Unsigned Uploads (0-100% progress bar) + Direct URL option
 * - Legacy published content missing subjectId automatically defaults to "egd"
 * - Fast localStorage + in-memory cache (<0.1s subject/chapter switching, 0 index errors)
 * - Admin controls STRICTLY hidden on Student App (X-EGD-App-Channel: student)
 * ============================================================================ */
(function initGtuSubjectsHubV480() {
  if (window.__gtuSubjectsHubV480Loaded) return;
  window.__gtuSubjectsHubV480Loaded = true;

  const APP_NAME = 'GTU STUDY SEM 1';
  const EGD_WORKSPACE_NAME = 'EGD Drafting Studio';
  const SHARE_URL = 'https://egd360drawing.web.app';
  const WORKER_BASE = () => (window.EGD_FCM_WORKER_URL || 'https://egd-pro-fcm-backend.shivangmanvar337.workers.dev');
  const CATALOG_CACHE_KEY = 'gtu_sem1_catalog_cache_v2';
  const CONTENT_CACHE_KEY = 'gtu_sem1_content_cache_v1';
  const DEV_UID = 'wndMxxj8LmOGBYkJX7gklU9J9ty1';
  const RTDB_BASE = 'https://gen-lang-client-0312185195-default-rtdb.firebaseio.com';
  const LEGACY_PRO_EMAIL_HASHES = new Set([
    'a799f39458408260970da0948f3da10596a805afa60883f857d30b50dcd03323',
    '21dab05949b6ca702c32f019c3ed69ae693f1717755d407ad4090c43bded8cca',
    '7d13126830424fad58aba6366c42fb6c833f73c8c8517ff3d46d04dc9248230a',
    '460923401923f62270400247dd7ae102919d9532c82d20d2ff3400204c63590c'
  ]);

  const DEFAULT_SUBJECTS = [
    {
      subjectId: 'egd', code: 'BE01000061', altCodes: ['BE01R00061', 'BE02100061'], shortName: 'EGD',
      name: 'Engineering Graphics & Design',
      description: 'Full EGD Drafting Studio • 7 GTU Units, 3D/Orthographic Views, AutoCAD Pro & All Legacy Content.',
      accent: '#38BDF8', icon: '📐',
      syllabusPdfUrl: 'https://egd360drawing.web.app/syllabus/BE01000061.pdf',
      localSyllabusPath: 'syllabus/BE01000061.pdf',
      isFlagshipWorkspace: true, isCore: true, sortOrder: 1, isPublished: true, isLocked: false
    },
    {
      subjectId: 'pps', code: 'BE01R00121', altCodes: ['BE01000121'], shortName: 'PPS',
      name: 'Programming for Problem Solving',
      description: 'C programming fundamentals, branching, loops, arrays, strings, functions, pointers & files.',
      accent: '#10B981', icon: '💻',
      syllabusPdfUrl: 'https://egd360drawing.web.app/syllabus/BE01R00121.pdf',
      localSyllabusPath: 'syllabus/BE01R00121.pdf',
      isFlagshipWorkspace: false, isCore: false, sortOrder: 2, isPublished: true, isLocked: false
    },
    {
      subjectId: 'physics', code: 'BE01RR0021', altCodes: ['BE01R00021'], shortName: 'PHYSICS',
      name: 'Engineering Physics',
      description: 'Elasticity, waves & acoustics, ultrasonics/NDT, superconductivity, lasers, optics & quantum.',
      accent: '#8B5CF6', icon: '🔬',
      syllabusPdfUrl: 'https://egd360drawing.web.app/syllabus/BE01RR0021.pdf',
      localSyllabusPath: 'syllabus/BE01RR0021.pdf',
      isFlagshipWorkspace: false, isCore: false, sortOrder: 3, isPublished: true, isLocked: false
    },
    {
      subjectId: 'ipdc', code: 'BE01R00161', altCodes: [], shortName: 'IPDC',
      name: 'Integrated Personality Development Course',
      description: 'Thoughts & habits, resilience, financial wisdom, leadership, communication & social values.',
      accent: '#F59E0B', icon: '🌟',
      syllabusPdfUrl: 'https://egd360drawing.web.app/syllabus/BE01R00161.pdf',
      localSyllabusPath: 'syllabus/BE01R00161.pdf',
      isFlagshipWorkspace: false, isCore: false, sortOrder: 4, isPublished: true, isLocked: false
    },
    {
      subjectId: 'bee', code: 'BE01R00051', altCodes: [], shortName: 'BEE',
      name: 'Basic Electrical Engineering',
      description: 'DC/AC circuits, network theorems, transformers, DC & induction motors, earthing & safety.',
      accent: '#EF4444', icon: '⚡',
      syllabusPdfUrl: 'https://egd360drawing.web.app/syllabus/BE01R00051.pdf',
      localSyllabusPath: 'syllabus/BE01R00051.pdf',
      isFlagshipWorkspace: false, isCore: false, sortOrder: 5, isPublished: true, isLocked: false
    },
    {
      subjectId: 'maths', code: 'BE01R00041', altCodes: [], shortName: 'MATHS',
      name: 'Mathematics-I',
      description: 'Indeterminate forms, infinite series, Fourier series, partial diff, multiple integrals & matrices.',
      accent: '#EC4899', icon: '➗',
      syllabusPdfUrl: 'https://egd360drawing.web.app/syllabus/BE01R00041.pdf',
      localSyllabusPath: 'syllabus/BE01R00041.pdf',
      isFlagshipWorkspace: false, isCore: false, sortOrder: 6, isPublished: true, isLocked: false
    }
  ];

  const mkCh = (s, n, t) => ({ chapterId: `${s}_ch${n}`, subjectId: s, chapterNumber: n, title: t, sortOrder: n, isPublished: true, isLocked: false });
  const DEFAULT_CHAPTERS = [
    mkCh('egd', 1, 'Ch 1: Introduction & Engineering Scales'),
    mkCh('egd', 2, 'Ch 2: Engineering Curves'),
    mkCh('egd', 3, 'Ch 3: Projections of Points & Lines'),
    mkCh('egd', 4, 'Ch 4: Projections of Planes'),
    mkCh('egd', 5, 'Ch 5: Projections of Solids'),
    mkCh('egd', 6, 'Ch 6: Orthographic Projections'),
    mkCh('egd', 7, 'Ch 7: AutoCAD & Isometric Views'),

    mkCh('pps', 1, 'Ch 1: Introduction to Computer & Programming'),
    mkCh('pps', 2, 'Ch 2: Fundamentals of C (Operators, Data Types & I/O)'),
    mkCh('pps', 3, 'Ch 3: Decision Making & Branching (if-else, switch)'),
    mkCh('pps', 4, 'Ch 4: Looping & Control Structures (for, while, do-while)'),
    mkCh('pps', 5, 'Ch 5: Arrays & Strings (1D, 2D & String Functions)'),
    mkCh('pps', 6, 'Ch 6: User-Defined Functions & Recursion'),
    mkCh('pps', 7, 'Ch 7: Pointers, Structures & Unions'),
    mkCh('pps', 8, 'Ch 8: File Management & Dynamic Memory Allocation'),

    mkCh('physics', 1, 'Ch 1: Properties of Matter & Elasticity'),
    mkCh('physics', 2, 'Ch 2: Waves, Motion & Acoustics'),
    mkCh('physics', 3, 'Ch 3: Ultrasonic & Non-Destructive Testing (NDT)'),
    mkCh('physics', 4, 'Ch 4: Superconductivity & Electronic Materials'),
    mkCh('physics', 5, 'Ch 5: Lasers & Fiber Optics'),
    mkCh('physics', 6, 'Ch 6: Quantum Mechanics & Semiconductors'),

    mkCh('ipdc', 1, 'Ch 1: Remaking Yourself & Restructuring Thoughts'),
    mkCh('ipdc', 2, 'Ch 2: Power of Habits & Time Management'),
    mkCh('ipdc', 3, 'Ch 3: Learning from Legends & Facing Failures'),
    mkCh('ipdc', 4, 'Ch 4: Financial Wisdom & Career Planning'),
    mkCh('ipdc', 5, 'Ch 5: Teamwork, Leadership & Communication Skills'),
    mkCh('ipdc', 6, 'Ch 6: My India My Pride & Social Responsibility'),

    mkCh('bee', 1, 'Ch 1: DC Circuits & Network Theorems'),
    mkCh('bee', 2, 'Ch 2: AC Circuits (Single-Phase & Three-Phase)'),
    mkCh('bee', 3, 'Ch 3: Transformers (Construction, Working & Efficiency)'),
    mkCh('bee', 4, 'Ch 4: Electrical Machines (DC & Induction Motors)'),
    mkCh('bee', 5, 'Ch 5: Electrical Installations, Earthing & Safety'),

    mkCh('maths', 1, 'Module 1: Basic Calculus (Improper Integrals, Beta & Gamma, Volumes)'),
    mkCh('maths', 2, 'Module 2: Single-variable Calculus (Taylor, Maclaurin, Extrema, L\'Hôpital)'),
    mkCh('maths', 3, 'Module 3: Sequences and Series (Convergence Tests & Power Series)'),
    mkCh('maths', 4, 'Module 4: Multivariable Calculus — Differentiation (Partial Diff, Gradient, Lagrange)'),
    mkCh('maths', 5, 'Module 5: Multivariable Calculus — Integration (Double & Triple Integrals)')
  ];

  const BANNERS = [
    {
      badge: 'NEP-2024 • SEM 1',
      title: 'All 6 GTU Engineering Subjects',
      sub: 'EGD • PPS • Physics • IPDC • BEE • Maths with official syllabus PDFs & chapter-wise study material.',
      grad: 'linear-gradient(135deg,#0B3EA8 0%,#1E293B 55%,#0EA5E9 100%)',
      actionLabel: 'Browse Subjects',
      action: () => document.getElementById('gtuSubjectsGrid')?.scrollIntoView({ behavior: 'smooth' })
    },
    {
      badge: 'FLAGSHIP WORKSPACE',
      title: EGD_WORKSPACE_NAME + ' (BE01000061)',
      sub: 'Interactive Orthographic/3D views, AutoCAD Pro canvas, Sheet Builder & 100% of legacy published items.',
      grad: 'linear-gradient(135deg,#0F172A 0%,#0369A1 60%,#38BDF8 100%)',
      actionLabel: 'Open EGD Studio →',
      action: () => openEgdWorkspace()
    },
    {
      badge: 'ZERO-WAIT OFFLINE CACHE',
      title: 'Official GTU Syllabus PDFs Ready',
      sub: 'Open all 6 syllabus PDFs instantaneously without using storage quotas. Switch subjects in < 0.1s.',
      grad: 'linear-gradient(135deg,#312E81 0%,#5B21B6 55%,#EC4899 100%)',
      actionLabel: 'View EGD Syllabus',
      action: () => openSyllabusPdf(getSubject('egd'))
    }
  ];

  const state = {
    view: 'HIDDEN', // 'HIDDEN' | 'SUBJECTS' | 'CHAPTERS' | 'CONTENT' | 'QUIZ' | 'PROFILE' | 'DEVELOPER'
    subjects: loadJsonCache(CATALOG_CACHE_KEY)?.subjects || DEFAULT_SUBJECTS.map((s) => ({ ...s })),
    chapters: loadJsonCache(CATALOG_CACHE_KEY)?.chapters || DEFAULT_CHAPTERS.map((c) => ({ ...c })),
    archivedChapters: loadJsonCache(CATALOG_CACHE_KEY)?.archivedChapters || [],
    contentItems: loadJsonCache(CONTENT_CACHE_KEY) || [],
    archivedContent: [],
    expandedChapters: {}, // { [chapterId]: true }
    showArchivedTray: false,
    busyKeys: {}, // Prevent duplicate taps during async saves
    selectedSubjectId: null,
    selectedChapterId: null,
    activeSubjectItems: [],
    subjectSwitchSeq: 0,
    subjectLoading: false,
    contentTab: 'all', // 'all' | 'notes' | 'pyq' | 'lab' | 'videos'
    searchQuery: '',
    bannerIndex: 0,
    bannerTimer: null,
    autoOpenedOnce: false,
    userClosedToEgd: false,
    egdFilterPill: 'chapters', // 'chapters' | 'drawings' | 'favs' | 'progress'
    egdPyqUnit: 'ALL',
    egdPyqYear: 'ALL',
    egdPyqSearch: '',
    pyqSolCh: null,
    pyqSolExam: null,
    pyqSolSearch: '',
    egdDrawCh: 'ALL',
    egdDrawSearch: '',
    egdFavTab: 'ALL',
    egdFavSearch: '',
    egdChTab: 'all', // 'all' | 'sheet' | 'assignment' | 'pyq' | 'theory' | 'files'
    egdReturnCtx: null,
    egdSyncLoadedUid: ''
  };

  function loadJsonCache(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }
  function saveJsonCache(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
  }

  function esc(v) {
    return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function toast(msg) {
    if (typeof window.showToast === 'function') window.showToast(msg);
  }

  function isAndroidApp() {
    try {
      return Boolean(
        window.AndroidFileBridge || window.AndroidGoogleAuthBridge || window.AndroidNativeBridge ||
        /EGD360App|wv\)/i.test(navigator.userAgent || '') || (location && location.protocol === 'file:')
      );
    } catch (_) { return false; }
  }

  function isVerifiedDeveloper() {
    try {
      if (String(window.EGD_APP_CHANNEL || '').toLowerCase() === 'student') return false;
      const u = (window.STATE && window.STATE.user) || {};
      return Boolean(
        window.STATE && window.STATE.isAuthenticated &&
        u.uid === DEV_UID && u.backendAdminVerified === true && u.backendAdminUid === DEV_UID
      );
    } catch (_) { return false; }
  }

  function isLegacyProRecord(rec) {
    if (!rec) return false;
    const raw = Boolean(
      rec.isPro === true ||
      rec.isPremium === true ||
      rec.premium === true ||
      rec.proActive === true ||
      rec.pro_active === true ||
      rec.active === true ||
      String(rec.premiumStatus || '').toUpperCase() === 'ACTIVE' ||
      String(rec.subscriptionStatus || '').toUpperCase() === 'ACTIVE' ||
      String(rec.proStatus || '').toUpperCase() === 'ACTIVE' ||
      (String(rec.plan || '').toUpperCase().includes('PRO') && rec.isPro !== false && rec.isPremium !== false)
    );
    if (!raw) return false;
    const expMs = Number(
      rec.proExpiryMs ||
      (rec.proExpiry ? Date.parse(rec.proExpiry) : 0) ||
      (rec.premiumExpiryDate ? Date.parse(rec.premiumExpiryDate) : 0) ||
      0
    );
    return !expMs || expMs > Date.now();
  }

  function hasProAccess() {
    try {
      if (isVerifiedDeveloper()) return true;
      const u = (window.STATE && window.STATE.user) || {};
      if (isLegacyProRecord(u)) return true;
      if (window.EGD_PRO_STATE && window.EGD_PRO_STATE.isPro) return true;
      if (window.__egdStudentIsProActive) return true;
      if (u.uid) {
        const raw = localStorage.getItem('egd_pro_verified_' + u.uid);
        if (raw) {
          const c = JSON.parse(raw);
          if (c && c.isPro && (!c.proExpiry || Date.parse(c.proExpiry) > Date.now())) return true;
        }
      }
      return false;
    } catch (_) { return false; }
  }

  const FS_429_UNTIL_KEY = 'gtu_fs_429_until_ms_v1';
  const FS_API_KEY = 'AIzaSyDHcyWoN9dBwiYJZIwQPW-D87WqZDO5wQ4';
  function isFs429CoolingDown() {
    try { return Number(localStorage.getItem(FS_429_UNTIL_KEY) || '0') > Date.now(); } catch (_) { return false; }
  }
  function markFs429Cooldown(minutes = 30) {
    try { localStorage.setItem(FS_429_UNTIL_KEY, String(Date.now() + minutes * 60 * 1000)); } catch (_) {}
  }

  function decodeJwtExpMs(tok) {
    try {
      const p = String(tok || '').split('.');
      if (p.length !== 3) return 0;
      const b64 = p[1].replace(/-/g, '+').replace(/_/g, '/');
      const pad = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
      const j = JSON.parse(atob(pad));
      return Number(j && j.exp || 0) * 1000;
    } catch (_) { return 0; }
  }

  async function exchangeStoredRefreshToken() {
    try {
      const rt = (window.STATE && window.STATE.user && window.STATE.user.refreshToken) ||
        localStorage.getItem('egd_fb_refresh_token') || localStorage.getItem('egd_refresh_token') || '';
      if (!rt) return '';
      const r = await fetch(`https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(FS_API_KEY)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(rt)}`
      });
      if (!r.ok) return '';
      const d = await r.json().catch(() => ({}));
      const idTok = String(d.id_token || '').trim();
      const nextRt = String(d.refresh_token || rt).trim();
      if (idTok) {
        try {
          localStorage.setItem('egd_id_token', idTok);
          localStorage.setItem('egd_fb_id_token', idTok);
          if (nextRt) localStorage.setItem('egd_fb_refresh_token', nextRt);
          if (window.STATE && window.STATE.user) {
            window.STATE.user.idToken = idTok;
            if (nextRt) window.STATE.user.refreshToken = nextRt;
          }
        } catch (_) {}
      }
      return idTok;
    } catch (_) { return ''; }
  }

  async function getAuthToken(forceRefresh = false) {
    if (!forceRefresh) {
      try {
        if (window.firebase && firebase.auth && firebase.auth().currentUser) {
          const t = await firebase.auth().currentUser.getIdToken(false);
          if (t) return t;
        }
      } catch (_) {}
      const cached = (window.STATE && window.STATE.user && window.STATE.user.idToken) ||
        localStorage.getItem('egd_id_token') || localStorage.getItem('egd_fb_id_token') || '';
      if (cached && decodeJwtExpMs(cached) > Date.now() + 30000) return cached;
    }
    try {
      if (typeof window.refreshFirebaseIdTokenForFcm === 'function') {
        const t = await window.refreshFirebaseIdTokenForFcm(forceRefresh);
        if (t && (!forceRefresh || decodeJwtExpMs(t) > Date.now() + 10000)) return t;
      }
    } catch (_) {}
    try {
      if (window.firebase && firebase.auth && firebase.auth().currentUser) {
        const t = await firebase.auth().currentUser.getIdToken(true);
        if (t) return t;
      }
    } catch (_) {}
    const rtTok = await exchangeStoredRefreshToken();
    if (rtTok) return rtTok;
    return (window.STATE && window.STATE.user && window.STATE.user.idToken) ||
      localStorage.getItem('egd_id_token') || localStorage.getItem('egd_fb_id_token') || '';
  }

  const FS_REST_BASE = 'https://firestore.googleapis.com/v1/projects/gen-lang-client-0312185195/databases/ai-studio-android-egd360st-3c2027a5-3bd1-4a49-b5fa-4321c759f4f9/documents';

  function jsToFsFields(obj) {
    const out = {};
    for (const [k, v] of Object.entries(obj || {})) {
      if (v === undefined || v === null) continue;
      if (typeof v === 'boolean') out[k] = { booleanValue: v };
      else if (typeof v === 'number' && Number.isFinite(v)) out[k] = Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
      else if (Array.isArray(v)) out[k] = { arrayValue: { values: v.map((x) => ({ stringValue: String(x) })) } };
      else out[k] = { stringValue: String(v) };
    }
    return out;
  }

  async function directFsMerge(collectionName, docId, data) {
    if (isFs429CoolingDown()) return { ok: false, status: 429, error: 'Firestore free daily quota reached (429); using RTDB.' };
    const clean = { ...data, updatedAt: data.updatedAt || new Date().toISOString() };
    // Try compat Firestore SDK first (Website)
    try {
      if (window.__useCompatDefaultFirestore && window.firebase && typeof window.firebase.firestore === 'function' && window.firebase.auth && window.firebase.auth().currentUser) {
        await window.firebase.firestore().collection(collectionName).doc(docId).set(clean, { merge: true });
        return { ok: true, method: 'sdk' };
      }
    } catch (err) {
      if (String(err?.code || err?.message || '').includes('resource-exhausted')) markFs429Cooldown(30);
      console.warn('directFsMerge SDK failed:', err);
    }
    // Authenticated Firestore REST PATCH fallback (Android WebView)
    try {
      const token = await getAuthToken(false);
      if (!token) return { ok: false, status: 401, error: 'Missing admin auth token.' };
      const fieldKeys = Object.keys(clean);
      const mask = fieldKeys.map((k) => 'updateMask.fieldPaths=' + encodeURIComponent(k)).join('&');
      const r = await fetch(`${FS_REST_BASE}/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}?${mask}`, {
        method: 'PATCH',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: jsToFsFields(clean) })
      });
      if (r.ok) return { ok: true, method: 'rest' };
      if (r.status === 429) markFs429Cooldown(30);
      return { ok: false, status: r.status, error: r.status === 429 ? 'Firestore daily read/write limit (429).' : (r.status === 403 ? 'Permission denied. Deploy firestore.rules or Worker.' : `Firestore HTTP ${r.status}`) };
    } catch (err) {
      return { ok: false, error: String(err && err.message || err) };
    }
  }

  function mapCollectionToRtdbPath(collectionName, docId) {
    if (collectionName === 'subjects') return `public_chapter_folders/gtu_catalog_v1/subjects/${encodeURIComponent(docId)}`;
    if (collectionName === 'subject_chapters') return `public_chapter_folders/gtu_catalog_v1/chapters/${encodeURIComponent(docId)}`;
    if (collectionName === 'published_content') return `published_content/${encodeURIComponent(docId)}`;
    return '';
  }

  function sanitizeForRtdb(obj) {
    const out = {};
    for (const [k, v] of Object.entries(obj || {})) {
      if (v === undefined) continue;
      if (typeof v === 'number' && !Number.isFinite(v)) continue;
      out[k] = v;
    }
    return out;
  }

  async function rtdbGet(path) {
    let token = await getAuthToken(false);
    if (!token) return { ok: false, status: 0, data: null };
    try {
      let r = await fetch(`${RTDB_BASE}/${path}.json?auth=${encodeURIComponent(token)}`);
      if (r.status === 401) {
        const refreshed = await getAuthToken(true);
        if (refreshed && refreshed !== token) {
          token = refreshed;
          r = await fetch(`${RTDB_BASE}/${path}.json?auth=${encodeURIComponent(token)}`);
        }
      }
      if (!r.ok) return { ok: false, status: r.status, data: null };
      return { ok: true, status: r.status, data: await r.json().catch(() => null) };
    } catch (_) {
      return { ok: false, status: 0, data: null };
    }
  }

  async function rtdbPatch(collectionName, docId, data) {
    const rtPath = mapCollectionToRtdbPath(collectionName, docId);
    if (!rtPath) return { ok: false, status: 0, error: 'Unsupported RTDB mirror collection.' };
    let token = await getAuthToken(false);
    if (!token) return { ok: false, status: 401, error: 'Missing admin auth token. Please log out and sign in again.' };
    try {
      const clean = sanitizeForRtdb({ ...data, updatedAt: data.updatedAt || new Date().toISOString() });
      const bodyStr = JSON.stringify(clean);
      let r = await fetch(`${RTDB_BASE}/${rtPath}.json?auth=${encodeURIComponent(token)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: bodyStr
      });
      if (r.status === 401) {
        const refreshed = await getAuthToken(true);
        if (refreshed && refreshed !== token) {
          token = refreshed;
          r = await fetch(`${RTDB_BASE}/${rtPath}.json?auth=${encodeURIComponent(token)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: bodyStr
          });
        }
      }
      if (r.ok) return { ok: true, status: r.status, method: 'rtdb' };
      return { ok: false, status: r.status, error: r.status === 401 ? 'Session expired (RTDB 401). Please sign in again.' : (r.status === 403 ? 'RTDB permission denied (403). Deploy database.rules.json & verify Developer UID.' : `RTDB HTTP ${r.status}`) };
    } catch (err) {
      return { ok: false, status: 0, error: String(err && err.message || err) };
    }
  }

  async function rtdbDelete(collectionName, docId) {
    const rtPath = mapCollectionToRtdbPath(collectionName, docId);
    if (!rtPath) return { ok: false, error: 'Unsupported RTDB mirror collection.' };
    let token = await getAuthToken(false);
    if (!token) return { ok: false, status: 401, error: 'Missing admin auth token.' };
    try {
      let r = await fetch(`${RTDB_BASE}/${rtPath}.json?auth=${encodeURIComponent(token)}`, {
        method: 'DELETE'
      });
      if (r.status === 401) {
        const refreshed = await getAuthToken(true);
        if (refreshed && refreshed !== token) {
          r = await fetch(`${RTDB_BASE}/${rtPath}.json?auth=${encodeURIComponent(refreshed)}`, {
            method: 'DELETE'
          });
        }
      }
      return { ok: r.ok || r.status === 404, status: r.status, method: 'rtdb' };
    } catch (err) {
      return { ok: false, error: String(err && err.message || err) };
    }
  }

  async function mirrorAdminToRtdb(collectionName, docId, data) {
    const rtRes = await rtdbPatch(collectionName, docId, data);
    if (!rtRes.ok) {
      console.warn(`[GTU Sync] RTDB mirror write failed for ${collectionName}/${docId}:`, rtRes.error || rtRes.status);
    }
    return rtRes;
  }

  async function persistAdminUpsert(collectionName, docId, data) {
    const [rtRes, fsRes] = await Promise.all([
      mirrorAdminToRtdb(collectionName, docId, data),
      directFsMerge(collectionName, docId, data)
    ]);
    if (rtRes.ok || fsRes.ok) {
      return {
        ok: true,
        method: rtRes.ok ? (fsRes.ok ? 'both' : 'rtdb') : fsRes.method,
        fsOk: fsRes.ok,
        rtOk: rtRes.ok,
        rtStatus: rtRes.status,
        fsStatus: fsRes.status,
        rtError: rtRes.error || ''
      };
    }
    return { ok: false, rtOk: false, fsOk: false, rtStatus: rtRes.status, fsStatus: fsRes.status, error: rtRes.error || fsRes.error || 'Save failed.' };
  }

  async function persistAdminDelete(collectionName, docId) {
    const [rtRes, fsRes] = await Promise.all([
      rtdbDelete(collectionName, docId),
      directFsDelete(collectionName, docId)
    ]);
    if (rtRes.ok || fsRes.ok) return { ok: true, rtOk: rtRes.ok, fsOk: fsRes.ok };
    return { ok: false, error: rtRes.error || fsRes.error || 'Delete failed.' };
  }

  async function sha256Hex(str) {
    try {
      if (window.crypto && window.crypto.subtle) {
        const buf = new TextEncoder().encode(String(str || '').trim().toLowerCase());
        const digest = await window.crypto.subtle.digest('SHA-256', buf);
        return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
      }
    } catch (_) {}
    return '';
  }

  async function verifyLegacyProEmailAsync() {
    try {
      const u = (window.STATE && window.STATE.user) || {};
      const email = String(u.email || (window.firebase?.auth?.()?.currentUser?.email) || '').trim().toLowerCase();
      if (!email || !u.uid) return false;
      const h = await sha256Hex(email);
      if (h && LEGACY_PRO_EMAIL_HASHES.has(h)) {
        window.__egdStudentIsProActive = true;
        window.STATE.user.isPro = true;
        window.STATE.user.isPremium = true;
        try { localStorage.setItem('egd_pro_verified_' + u.uid, JSON.stringify({ isPro: true, source: 'legacy_paid_receipt' })); } catch (_) {}
        return true;
      }
    } catch (_) {}
    return false;
  }

  async function directFsDelete(collectionName, docId) {
    try {
      if (window.__useCompatDefaultFirestore && window.firebase && typeof window.firebase.firestore === 'function' && window.firebase.auth && window.firebase.auth().currentUser) {
        await window.firebase.firestore().collection(collectionName).doc(docId).delete();
        return { ok: true, method: 'sdk' };
      }
    } catch (_) {}
    try {
      const token = await getAuthToken();
      if (!token) return { ok: false, error: 'Missing admin auth token.' };
      const r = await fetch(`${FS_REST_BASE}/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}`, {
        method: 'DELETE',
        headers: { Authorization: 'Bearer ' + token }
      });
      return { ok: r.ok || r.status === 404, status: r.status };
    } catch (err) {
      return { ok: false, error: String(err && err.message || err) };
    }
  }

  async function workerReq(path, method = 'GET', body = null) {
    const token = await getAuthToken();
    const hdrs = {
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(window.EGD_APP_CHANNEL ? { 'X-EGD-App-Channel': String(window.EGD_APP_CHANNEL) } : {})
    };
    const r = await fetch(WORKER_BASE() + path, {
      method,
      headers: hdrs,
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    const data = await r.json().catch(() => ({}));
    return { ok: r.ok && data.ok !== false, status: r.status, data };
  }

  const RESERVED_SUBJECT_WILDCARDS = new Set(['all', 'all_subjects', 'allsubjects', 'any', 'global', 'general', 'none', 'null', 'undefined', 'uncategorized']);
  const LEGACY_EGD_CATEGORIES = new Set(['SHEET_QUESTION', 'ASSIGNMENT_QUESTION', 'PYQ', 'THEORY', 'PDF', 'IMAGE']);

  function normSubjectId(raw) {
    const c = String(raw || '').trim().toLowerCase();
    if (!c || RESERVED_SUBJECT_WILDCARDS.has(c)) return '';
    const compact = c.replace(/[^a-z0-9]/g, '');
    if (!compact || RESERVED_SUBJECT_WILDCARDS.has(compact)) return '';
    if (compact === 'egd' || compact === 'be01000061' || compact === 'be01r00061' || compact === 'be02100061' || compact.includes('engineeringgraphics')) return 'egd';
    if (compact === 'pps' || compact === 'be01r00121' || compact === 'be01000121' || compact.includes('programmingforproblem')) return 'pps';
    if (compact === 'physics' || compact === 'phy' || compact === 'be01rr0021' || compact === 'be01r00021' || compact.includes('engineeringphysics')) return 'physics';
    if (compact === 'ipdc' || compact === 'be01r00161' || compact.includes('personalitydevelopment')) return 'ipdc';
    if (compact === 'bee' || compact === 'be01r00051' || compact.includes('basicelectrical')) return 'bee';
    if (compact === 'maths' || compact === 'math' || compact === 'maths1' || compact === 'be01r00041' || compact.includes('mathematics')) return 'maths';
    const slug = c.replace(/[^a-z0-9_-]/g, '');
    return (!slug || RESERVED_SUBJECT_WILDCARDS.has(slug)) ? '' : slug;
  }

  function resolveItemSubjectId(raw) {
    if (!raw || typeof raw !== 'object') return 'uncategorized';
    const cleanRaw = String(raw.subjectId || '').trim().toLowerCase();
    if (cleanRaw) {
      if (RESERVED_SUBJECT_WILDCARDS.has(cleanRaw) || RESERVED_SUBJECT_WILDCARDS.has(cleanRaw.replace(/[^a-z0-9]/g, ''))) {
        return 'uncategorized';
      }
      return normSubjectId(cleanRaw) || 'uncategorized';
    }
    const byName = normSubjectId(raw.subjectName);
    if (byName) return byName;

    const sc = String(raw.subjectChapterId || '').trim().toLowerCase();
    if (sc.includes('_')) {
      const prefix = normSubjectId(sc.split('_')[0]);
      return prefix === 'egd' ? 'egd' : 'uncategorized';
    }
    // Preserve unambiguous legacy pre-6-subject EGD records ONLY inside EGD
    const cat = String(raw.category || '').trim().toUpperCase();
    const chNum = String(raw.chapterId || '').trim();
    const sp = String(raw.storagePath || '').trim().toLowerCase();
    const fid = String(raw.folderId || '').trim().toUpperCase();
    const hasLegacyMarker = sp.startsWith('chapters/') || fid.startsWith('CONTENT_') || fid.startsWith('LEGACY_') || cat === 'SHEET_QUESTION' || cat === 'ASSIGNMENT_QUESTION';
    if (LEGACY_EGD_CATEGORIES.has(cat) && /^[1-8]$/.test(chNum) && (hasLegacyMarker || (!sc && !raw.subjectName))) {
      return 'egd';
    }
    return 'uncategorized';
  }

  function getSubjectNameById(subjectId) {
    const sid = normSubjectId(subjectId);
    if (!sid) return '';
    const sub = state.subjects.find((s) => s.subjectId === sid) || DEFAULT_SUBJECTS.find((s) => s.subjectId === sid);
    return sub ? sub.name : sid.toUpperCase();
  }

  function extractChapterNum(raw) {
    const s = String(raw ?? '').trim().toLowerCase();
    if (!s) return '';
    if (/^\d+$/.test(s)) return String(parseInt(s, 10));
    const m = s.match(/(?:^|[_:\s-])(?:ch|chapter|unit|mod|module)?\s*0*(\d+)\b/);
    return m ? String(parseInt(m[1], 10)) : '';
  }

  function inferTab(item) {
    const t = String(item.contentTab || '').toLowerCase();
    if (t === 'notes' || t === 'pyq' || t === 'lab' || t === 'videos') return t;
    const cat = String(item.category || '').toUpperCase();
    const u = String(item.fileUrl || item.attachmentUrl || '').toLowerCase();
    if (cat === 'VIDEO' || u.includes('youtube.com') || u.includes('youtu.be') || u.includes('youtube-nocookie.com')) return 'videos';
    if (cat === 'PYQ') return 'pyq';
    if (cat === 'LAB' || cat === 'ASSIGNMENT_QUESTION' || cat === 'SHEET_QUESTION') return 'lab';
    return 'notes';
  }

  function getYouTubeEmbedId(url) {
    const s = String(url || '').trim();
    const m = s.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i);
    return m ? m[1] : '';
  }

  function getSubject(subjectId) {
    const id = normSubjectId(subjectId);
    if (!id) return null;
    return state.subjects.find((s) => s.subjectId === id) || DEFAULT_SUBJECTS.find((s) => s.subjectId === id) || null;
  }

  function isItemDeleted(it) {
    if (!it || typeof it !== 'object') return true;
    const st = String(it.status || '').trim().toLowerCase();
    return Boolean(it.__deleted || it.isDeleted === true || it.isArchived === true || st === 'deleted' || st === 'archived');
  }

  function isItemLocked(it) {
    if (!it || typeof it !== 'object') return false;
    return Boolean(it.isLocked === true || it.premiumOnly === true || it.requiresPremium === true || it.isPro === true);
  }

  function getVisibleSubjects() {
    const isDev = isVerifiedDeveloper();
    return [...state.subjects]
      .filter((s) => !isItemDeleted(s) && (isDev || s.isPublished !== false))
      .sort((a, b) => (Number(a.sortOrder || 99) - Number(b.sortOrder || 99)) || String(a.name).localeCompare(String(b.name)));
  }

  function getSubjectChapters(subjectId) {
    const sid = normSubjectId(subjectId);
    if (!sid) return [];
    const isDev = isVerifiedDeveloper();
    return [...state.chapters]
      .filter((c) => !isItemDeleted(c) && normSubjectId(c.subjectId) === sid && (isDev || c.isPublished !== false))
      .sort((a, b) => (Number(a.sortOrder || a.chapterNumber || 99) - Number(b.sortOrder || b.chapterNumber || 99)) || (Number(a.chapterNumber || 99) - Number(b.chapterNumber || 99)));
  }

  function isItemPublished(it) {
    if (isItemDeleted(it)) return false;
    const st = String(it.status || '').trim().toLowerCase();
    const pubFlag = it.isPublished === true || it.isPublished === 'true' || it.isPublished === 1 || it.published === true || it.published === 'true' || it.published === 1;
    const unpubFlag = it.isPublished === false || it.isPublished === 'false' || it.isPublished === 0 || it.published === false || it.published === 'false' || it.published === 0;
    if (unpubFlag) return false;
    if (st === 'draft' || st === 'unpublished' || st === 'hidden' || st === 'archived' || st === 'deleted') return false;
    if (pubFlag || st === 'published') return true;
    // Legacy documents stored directly in published_content without explicit flag remain visible
    return it.isPublished === undefined && it.published === undefined && !st;
  }

  function parseAnyTimeMs(raw) {
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
    if (raw && typeof raw === 'object' && Number.isFinite(Number(raw.seconds))) return Number(raw.seconds) * 1000;
    const parsed = Date.parse(String(raw || ''));
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function getItemSortTime(it) {
    if (!it) return 0;
    return parseAnyTimeMs(it.publishedAt || it.createdAt || it.updatedAt || it.deletedAt || 0);
  }

  function getItemFreshnessTime(it) {
    if (!it) return 0;
    return Math.max(
      parseAnyTimeMs(it.updatedAt),
      parseAnyTimeMs(it.deletedAt),
      parseAnyTimeMs(it.publishedAt),
      parseAnyTimeMs(it.createdAt)
    );
  }

  function getItemsForSubject(subjectId, opts) {
    const sid = normSubjectId(subjectId);
    if (!sid) return [];
    const isDev = isVerifiedDeveloper();
    const publishedOnly = Boolean(opts && opts.publishedOnly);
    // Strict subject-wise isolation: exact match only (zero all_subjects or uncategorized leakage)
    return state.contentItems
      .filter((it) => {
        if (isItemDeleted(it)) return false;
        const itSub = resolveItemSubjectId(it);
        if (itSub !== sid) return false;
        if (publishedOnly || !isDev) return isItemPublished(it);
        return true;
      })
      .sort((a, b) => getItemSortTime(b) - getItemSortTime(a));
  }

  function getItemsForChapter(subjectId, chapter, opts) {
    const sid = normSubjectId(subjectId);
    if (!sid) return [];
    if (chapter && (chapter.chapterId === '__all_material__' || chapter.isVirtualAll)) {
      return getItemsForSubject(sid, opts);
    }
    if (chapter && (chapter.chapterId === '__unmatched_material__' || chapter.isVirtualUnmatched)) {
      return getUnmatchedItemsForSubject(sid, getSubjectChapters(sid), opts);
    }
    const chId = String(chapter.chapterId || '').trim().toLowerCase();
    const chNum = extractChapterNum(chapter.chapterNumber || chId);
    return getItemsForSubject(sid, opts).filter((it) => {
      const itSub = resolveItemSubjectId(it);
      if (itSub !== sid) return false;
      const itCh = String(it.subjectChapterId || '').trim().toLowerCase();
      const rawCh = String(it.chapterId || '').trim().toLowerCase();
      if (itCh && itCh === chId) return true;
      if (rawCh && rawCh === chId) return true;
      const rawNum = extractChapterNum(rawCh);
      const itChNum = extractChapterNum(itCh);
      if (chNum && (itChNum === chNum || rawNum === chNum)) return true;
      if (!itCh && !rawCh && chNum === '1') return true;
      return false;
    });
  }

  function getUnmatchedItemsForSubject(subjectId, chapters, opts) {
    const sid = normSubjectId(subjectId);
    if (!sid) return [];
    const all = getItemsForSubject(sid, opts);
    if (!all.length) return [];
    const matchedIds = new Set();
    for (const ch of (chapters || [])) {
      for (const it of getItemsForChapter(sid, ch, opts)) {
        if (it && it.contentId) matchedIds.add(it.contentId);
      }
    }
    return all.filter((it) => it && !matchedIds.has(it.contentId));
  }

  // ============================================================================
  // UNIVERSAL IN-APP PDF & MEDIA VIEWER (Website + WebView Fallback — Zero White Screen)
  // ============================================================================
  let _pdfJsLoadPromise = null;
  const PDFJS_CDN_SCRIPT = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
  const PDFJS_CDN_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

  function loadScriptTag(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = () => resolve(true);
      s.onerror = () => { s.remove(); reject(new Error('Failed to load ' + src)); };
      document.head.appendChild(s);
    });
  }

  function ensurePdfJsLoaded() {
    if (window.pdfjsLib && typeof window.pdfjsLib.getDocument === 'function') {
      return Promise.resolve(window.pdfjsLib);
    }
    if (_pdfJsLoadPromise) return _pdfJsLoadPromise;
    _pdfJsLoadPromise = (async () => {
      const localPrimary = './vendor/pdfjs/pdf.min.js';
      const localWorker = './vendor/pdfjs/pdf.worker.min.js';
      const preferLocal = !isAndroidApp() && /^https?:/i.test(window.location.protocol);
      if (preferLocal) {
        try {
          await loadScriptTag(localPrimary);
          if (window.pdfjsLib) {
            window.pdfjsLib.GlobalWorkerOptions.workerSrc = localWorker;
            return window.pdfjsLib;
          }
        } catch (_) {}
      }
      await loadScriptTag(PDFJS_CDN_SCRIPT);
      if (!window.pdfjsLib) throw new Error('PDF.js failed to initialize.');
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_CDN_WORKER;
      return window.pdfjsLib;
    })().catch((err) => {
      _pdfJsLoadPromise = null;
      throw err;
    });
    return _pdfJsLoadPromise;
  }

  function extractDriveFileId(url) {
    const clean = String(url || '').trim();
    const m1 = clean.match(/\/file\/d\/([A-Za-z0-9_-]{10,})/);
    if (m1) return m1[1];
    const m2 = clean.match(/[?&]id=([A-Za-z0-9_-]{10,})/);
    if (m2) return m2[1];
    const m3 = clean.match(/\/d\/([A-Za-z0-9_-]{10,})/);
    if (m3) return m3[1];
    return '';
  }

  function hasPdfMagicBytes(u8) {
    if (!u8 || u8.length < 5) return -1;
    const lim = Math.min(u8.length - 5, 1024);
    for (let i = 0; i <= lim; i++) {
      if (u8[i] === 0x25 && u8[i + 1] === 0x50 && u8[i + 2] === 0x44 && u8[i + 3] === 0x46 && u8[i + 4] === 0x2d) {
        return i;
      }
    }
    return -1;
  }

  function isImageMagicBytes(u8) {
    if (!u8 || u8.length < 12) return false;
    if (u8[0] === 0x89 && u8[1] === 0x50 && u8[2] === 0x4e && u8[3] === 0x47) return true; // PNG
    if (u8[0] === 0xff && u8[1] === 0xd8 && u8[2] === 0xff) return true; // JPEG
    if (u8[0] === 0x47 && u8[1] === 0x49 && u8[2] === 0x46 && u8[3] === 0x38) return true; // GIF
    if (u8[0] === 0x52 && u8[1] === 0x49 && u8[2] === 0x46 && u8[3] === 0x46 && u8[8] === 0x57 && u8[9] === 0x45 && u8[10] === 0x42 && u8[11] === 0x50) return true; // WEBP
    return false;
  }

  function buildWebPdfCandidates(rawUrl) {
    const clean = String(rawUrl || '').trim();
    const out = [clean];
    const lower = clean.toLowerCase();
    if (lower.includes('res.cloudinary.com')) {
      if (clean.includes('/image/upload/')) {
        if (!clean.includes('/fl_inline')) out.push(clean.replace('/image/upload/', '/image/upload/fl_inline/'));
        if (!clean.includes('/fl_attachment')) out.push(clean.replace('/image/upload/', '/image/upload/fl_attachment/'));
        out.push(clean.replace('/image/upload/', '/raw/upload/'));
      } else if (clean.includes('/raw/upload/')) {
        out.push(clean.replace('/raw/upload/', '/image/upload/'));
      }
    }
    return [...new Set(out)];
  }

  function buildCloudinaryRasterPage(pdfUrl, pageNum) {
    const clean = String(pdfUrl || '').trim();
    if (!/res\.cloudinary\.com/i.test(clean) || !clean.includes('/image/upload/')) return '';
    return clean
      .replace(/\.pdf(\?.*)?$/i, '.jpg$1')
      .replace('/image/upload/', `/image/upload/pg_${pageNum},w_1200,q_80/`);
  }

  function classifyViewerTarget(url, hint = '') {
    const clean = String(url || '').trim();
    const lower = clean.toLowerCase();
    const hLower = String(hint || '').toLowerCase();
    if (!clean) return 'none';
    if (lower.includes('youtube.com') || lower.includes('youtu.be') || lower.includes('youtube-nocookie.com')) return 'youtube';
    if (lower.startsWith('data:application/pdf')) return 'pdf';
    if (lower.startsWith('data:image/')) return 'image';
    if (lower.includes('drive.google.com') || lower.includes('docs.google.com')) return 'drive';
    if (/\.pdf(?:[?#]|$)/i.test(lower) || /%2f[^?&]*\.pdf(?:[?&]|$)/i.test(lower) ||
        (lower.includes('res.cloudinary.com') && (lower.includes('/raw/upload/') || lower.includes('format=pdf') || lower.includes('fl_attachment'))) ||
        lower.includes('firebasestorage.googleapis.com') || lower.includes('storage.googleapis.com') ||
        hLower.includes('syllabus') || hLower === 'pdf') {
      if (/\.(png|jpe?g|webp|gif)(?:[?#]|$)/i.test(lower)) return 'image';
      return 'pdf';
    }
    if (/\.(png|jpe?g|webp|gif|svg)(?:[?#]|$)/i.test(lower) || (lower.includes('res.cloudinary.com') && lower.includes('/image/upload/'))) return 'image';
    return 'pdf';
  }

  function dataUrlToUint8(dataUrl) {
    const raw = String(dataUrl || '');
    const comma = raw.indexOf(',');
    const b64 = comma >= 0 ? raw.slice(comma + 1) : raw;
    const bin = atob(b64.replace(/\s+/g, ''));
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8;
  }

  function closeGtuPdfViewer() {
    const ov = document.getElementById('gtuPdfViewerOverlay');
    if (ov) {
      if (ov._pdfCleanup) {
        try { ov._pdfCleanup(); } catch (_) {}
      }
      ov.remove();
    }
  }

  async function triggerSmartDownload(url, title) {
    const clean = String(url || '').trim();
    if (!clean) return;
    const safeName = (String(title || 'document').replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '') || 'document');
    const finalName = /\.(pdf|png|jpe?g|webp|gif)$/i.test(safeName) ? safeName : `${safeName}.pdf`;
    try {
      if (window.AndroidFileBridge && typeof window.AndroidFileBridge.openDocumentWithTitle === 'function') {
        window.AndroidFileBridge.openDocumentWithTitle(clean, title || finalName);
        return;
      }
      if (clean.startsWith('data:')) {
        const a = document.createElement('a');
        a.href = clean;
        a.download = finalName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        return;
      }
      const resp = await fetch(clean, { mode: 'cors' });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const blob = await resp.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = finalName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(objUrl), 4000);
      toast(`⬇ Downloading ${finalName}`);
    } catch (_) {
      try {
        const a = document.createElement('a');
        a.href = clean;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.download = finalName;
        document.body.appendChild(a);
        a.click();
        a.remove();
      } catch (__) {
        window.open(clean, '_blank', 'noopener,noreferrer');
      }
    }
  }

  function openInAppPdfOrMediaModal(rawUrl, title = 'Document Viewer', opts = {}) {
    const url = String(rawUrl || '').trim();
    if (!url) { toast('No file link available.'); return; }
    closeGtuPdfViewer();
    const kind = classifyViewerTarget(url, opts.kindHint || title);
    const isHttps = /^https?:\/\//i.test(url);

    const ov = document.createElement('div');
    ov.id = 'gtuPdfViewerOverlay';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.style.cssText = 'position:fixed;inset:0;z-index:2147483640;display:flex;flex-direction:column;background:#050C1B;color:#F8FAFC;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;';

    let pdfDoc = null;
    let zoom = 1.0;
    let destroyed = false;
    let activeMode = 'pdfjs';
    const isDrive = kind === 'drive';
    const driveId = isDrive ? extractDriveFileId(url) : '';
    ov._pdfCleanup = () => {
      destroyed = true;
      if (pdfDoc && typeof pdfDoc.destroy === 'function') {
        try { pdfDoc.destroy(); } catch (_) {}
      }
      pdfDoc = null;
    };

    ov.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;padding:10px 12px;background:#0B1528;border-bottom:1px solid rgba(56,189,248,0.28);flex-shrink:0;flex-wrap:wrap;">
        <button type="button" id="gtuPdfBackBtn" style="border:1px solid rgba(148,163,184,0.32);background:#1E293B;color:#F8FAFC;border-radius:9px;padding:6px 11px;font-size:12.5px;font-weight:800;cursor:pointer;">← Back</button>
        <div style="min-width:0;flex:1;">
          <div id="gtuPdfTitle" style="font-size:13.5px;font-weight:900;color:#F8FAFC;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(title || 'Document Viewer')}</div>
          <div id="gtuPdfStatus" style="font-size:11px;color:#38BDF8;font-weight:700;">Loading…</div>
        </div>
        ${kind === 'pdf' && isHttps ? `<button type="button" id="gtuPdfModeBtn" style="border:1px solid rgba(139,92,246,0.45);background:rgba(139,92,246,0.18);color:#DDD6FE;border-radius:8px;padding:6px 9px;font-size:11px;font-weight:800;cursor:pointer;">Google View</button>` : ''}
        <button type="button" id="gtuPdfDlBtn" style="border:0;background:#34D399;color:#052E16;border-radius:8px;padding:6px 10px;font-size:11.5px;font-weight:900;cursor:pointer;">⬇ Download</button>
        ${isHttps ? `<button type="button" id="gtuPdfExtBtn" style="border:1px solid rgba(56,189,248,0.45);background:#0F294A;color:#BAE6FD;border-radius:8px;padding:6px 9px;font-size:11.5px;font-weight:800;cursor:pointer;">↗ Open</button>` : ''}
      </div>
      <div id="gtuPdfStage" style="position:relative;flex:1;overflow:auto;-webkit-overflow-scrolling:touch;background:#050C1B;padding:12px 10px 64px;">
        <div id="gtuPdfLoading" style="max-width:340px;margin:48px auto;padding:22px;border-radius:16px;background:#0B1528;border:1px solid rgba(56,189,248,0.3);text-align:center;">
          <div style="font-size:26px;margin-bottom:8px;">📄</div>
          <div id="gtuPdfLoadTxt" style="font-size:13px;font-weight:800;color:#E2E8F0;">Opening document…</div>
          <div style="font-size:11px;color:#94A3B8;margin-top:4px;">Rendering crisply inside GTU STUDY viewer</div>
        </div>
        <div id="gtuPdfCanvasHost" style="display:flex;flex-direction:column;align-items:center;gap:14px;"></div>
      </div>
      <div id="gtuPdfBottomBar" style="display:none;align-items:center;justify-content:space-between;gap:10px;padding:8px 14px;background:#0B1528;border-top:1px solid rgba(148,163,184,0.2);flex-shrink:0;">
        <span id="gtuPdfPageBadge" style="font-size:12px;font-weight:800;color:#CBD5E1;">Page 1 / 1</span>
        <div style="display:flex;align-items:center;gap:8px;">
          <button type="button" id="gtuPdfZoomOut" style="border:0;background:#1E293B;color:#fff;border-radius:8px;padding:5px 12px;font-size:14px;font-weight:900;cursor:pointer;">−</button>
          <span id="gtuPdfZoomTxt" style="font-size:12px;font-weight:800;color:#38BDF8;min-width:42px;text-align:center;">100%</span>
          <button type="button" id="gtuPdfZoomIn" style="border:0;background:#1E293B;color:#fff;border-radius:8px;padding:5px 12px;font-size:14px;font-weight:900;cursor:pointer;">+</button>
        </div>
      </div>
    `;
    document.body.appendChild(ov);

    const statusEl = ov.querySelector('#gtuPdfStatus');
    const loadingEl = ov.querySelector('#gtuPdfLoading');
    const loadTxtEl = ov.querySelector('#gtuPdfLoadTxt');
    const hostEl = ov.querySelector('#gtuPdfCanvasHost');
    const bottomBar = ov.querySelector('#gtuPdfBottomBar');
    const pageBadge = ov.querySelector('#gtuPdfPageBadge');
    const zoomTxt = ov.querySelector('#gtuPdfZoomTxt');
    const modeBtn = ov.querySelector('#gtuPdfModeBtn');
    const stageEl = ov.querySelector('#gtuPdfStage');

    ov.querySelector('#gtuPdfBackBtn').onclick = closeGtuPdfViewer;
    ov.querySelector('#gtuPdfDlBtn').onclick = () => triggerSmartDownload(url, title);
    ov.querySelector('#gtuPdfExtBtn')?.addEventListener('click', () => window.open(url, '_blank', 'noopener,noreferrer'));

    function showErrorCard(heading, detail) {
      if (destroyed) return;
      loadingEl.style.display = 'none';
      bottomBar.style.display = 'none';
      statusEl.textContent = 'Unavailable';
      hostEl.innerHTML = `
        <div style="max-width:440px;width:100%;margin:28px auto;padding:20px;border-radius:16px;background:#0F1D36;border:1px solid rgba(239,68,68,0.55);text-align:center;">
          <div style="font-size:28px;margin-bottom:6px;">⚠️</div>
          <div style="font-size:15px;font-weight:900;color:#FCA5A5;margin-bottom:8px;">${esc(heading)}</div>
          <div style="font-size:12.3px;color:#CBD5E1;line-height:1.5;white-space:pre-line;margin-bottom:14px;">${esc(detail)}</div>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
            <button type="button" id="gtuPdfErrRetry" style="border:0;background:#38BDF8;color:#041221;border-radius:9px;padding:8px 14px;font-size:12px;font-weight:900;cursor:pointer;">↻ Retry</button>
            ${isHttps ? `<button type="button" id="gtuPdfErrGview" style="border:1px solid rgba(139,92,246,0.55);background:rgba(139,92,246,0.2);color:#DDD6FE;border-radius:9px;padding:8px 12px;font-size:12px;font-weight:800;cursor:pointer;">Google View</button>` : ''}
            ${isHttps ? `<button type="button" id="gtuPdfErrOpen" style="border:1px solid rgba(148,163,184,0.35);background:#1E293B;color:#F8FAFC;border-radius:9px;padding:8px 12px;font-size:12px;font-weight:800;cursor:pointer;">↗ Open Tab</button>` : ''}
          </div>
        </div>
      `;
      hostEl.querySelector('#gtuPdfErrRetry')?.addEventListener('click', () => startViewer('pdfjs'));
      hostEl.querySelector('#gtuPdfErrGview')?.addEventListener('click', () => showGoogleEmbedViewer());
      hostEl.querySelector('#gtuPdfErrOpen')?.addEventListener('click', () => window.open(url, '_blank', 'noopener,noreferrer'));
    }

    function showImagePreview(srcUrl) {
      if (destroyed) return;
      loadingEl.style.display = 'none';
      bottomBar.style.display = 'flex';
      pageBadge.textContent = 'Image Preview';
      statusEl.textContent = 'Image';
      hostEl.innerHTML = `<img id="gtuPdfImgNode" src="${esc(srcUrl)}" alt="${esc(title)}" style="max-width:100%;height:auto;border-radius:10px;background:#020617;box-shadow:0 12px 32px rgba(0,0,0,0.45);" />`;
      const img = hostEl.querySelector('#gtuPdfImgNode');
      img.onerror = () => showErrorCard('Unable to load image', 'The image link could not be loaded. Tap "Open Tab" to inspect it directly.');
      const applyImgZoom = () => {
        zoomTxt.textContent = `${Math.round(zoom * 100)}%`;
        img.style.width = zoom <= 1.01 ? '' : `${Math.round(stageEl.clientWidth * zoom)}px`;
        img.style.maxWidth = zoom <= 1.01 ? '100%' : 'none';
      };
      ov.querySelector('#gtuPdfZoomIn').onclick = () => { zoom = Math.min(2.5, zoom + 0.35); applyImgZoom(); };
      ov.querySelector('#gtuPdfZoomOut').onclick = () => { zoom = Math.max(1.0, zoom - 0.35); applyImgZoom(); };
    }

    function showGoogleEmbedViewer() {
      if (destroyed) return;
      activeMode = 'gview';
      if (modeBtn) modeBtn.textContent = 'PDF.js View';
      loadingEl.style.display = 'none';
      bottomBar.style.display = 'none';
      const embedSrc = driveId
        ? `https://drive.google.com/file/d/${encodeURIComponent(driveId)}/preview`
        : `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(url)}`;
      statusEl.textContent = driveId ? 'Google Drive Preview' : 'Google PDF Viewer';
      hostEl.innerHTML = `
        <div style="width:100%;max-width:960px;height:calc(100vh - 115px);border-radius:12px;overflow:hidden;border:1px solid rgba(56,189,248,0.28);background:#0B1528;">
          <iframe src="${esc(embedSrc)}" style="width:100%;height:100%;border:0;background:#fff;" allow="autoplay" allowfullscreen></iframe>
        </div>
        <div style="font-size:11px;color:#94A3B8;text-align:center;">If the preview stays blank, tap <strong>Download</strong> or <strong>↗ Open</strong> above.</div>
      `;
    }

    async function renderPdfPagesWithPdfJs(uint8Bytes) {
      if (destroyed) return;
      loadTxtEl.textContent = 'Loading PDF engine…';
      const pdfjs = await ensurePdfJsLoaded();
      if (destroyed) return;
      const loadingTask = pdfjs.getDocument({ data: uint8Bytes });
      pdfDoc = await loadingTask.promise;
      if (destroyed) { try { pdfDoc.destroy(); } catch (_) {} return; }

      const numPages = pdfDoc.numPages || 0;
      if (!numPages) throw new Error('PDF contains 0 pages.');

      statusEl.textContent = `${numPages} page${numPages === 1 ? '' : 's'} • Ready`;
      pageBadge.textContent = `Page 1 / ${numPages}`;
      loadingEl.style.display = 'none';
      bottomBar.style.display = 'flex';
      hostEl.innerHTML = '';

      const renderAll = async () => {
        if (destroyed || !pdfDoc) return;
        const containerW = Math.max(300, Math.min(stageEl.clientWidth - 24, 920));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        zoomTxt.textContent = `${Math.round(zoom * 100)}%`;
        hostEl.innerHTML = '';
        for (let pNum = 1; pNum <= numPages; pNum++) {
          if (destroyed || !pdfDoc) return;
          const page = await pdfDoc.getPage(pNum);
          const vp1 = page.getViewport({ scale: 1 });
          const cssScale = (containerW * zoom) / Math.max(1, vp1.width);
          const vp = page.getViewport({ scale: cssScale });
          const card = document.createElement('div');
          card.dataset.pdfPage = String(pNum);
          card.style.cssText = 'background:#FFFFFF;border-radius:10px;overflow:hidden;border:1px solid rgba(148,163,184,0.3);box-shadow:0 10px 28px rgba(0,0,0,0.45);flex-shrink:0;';
          const hdr = document.createElement('div');
          hdr.textContent = `Page ${pNum} / ${numPages}`;
          hdr.style.cssText = 'background:#0B1528;color:#38BDF8;font-size:10.5px;font-weight:800;padding:4px 10px;';
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.floor(vp.width * dpr));
          canvas.height = Math.max(1, Math.floor(vp.height * dpr));
          canvas.style.width = `${Math.floor(vp.width)}px`;
          canvas.style.height = `${Math.floor(vp.height)}px`;
          canvas.style.display = 'block';
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          card.appendChild(hdr);
          card.appendChild(canvas);
          hostEl.appendChild(card);
          await page.render({ canvasContext: ctx, viewport: page.getViewport({ scale: cssScale * dpr }) }).promise;
        }
      };

      stageEl.onscroll = () => {
        const cards = hostEl.querySelectorAll('[data-pdf-page]');
        const sy = stageEl.scrollTop + 80;
        let cur = 1;
        cards.forEach((c) => { if (c.offsetTop <= sy) cur = Number(c.dataset.pdfPage || 1); });
        pageBadge.textContent = `Page ${cur} / ${numPages}`;
      };
      ov.querySelector('#gtuPdfZoomIn').onclick = () => { zoom = Math.min(2.2, zoom + 0.25); renderAll().catch(() => {}); };
      ov.querySelector('#gtuPdfZoomOut').onclick = () => { zoom = Math.max(0.75, zoom - 0.25); renderAll().catch(() => {}); };

      await renderAll();
    }

    async function tryCloudinaryRasterFallback() {
      const p1 = buildCloudinaryRasterPage(url, 1);
      if (!p1) return false;
      try {
        const r1 = await fetch(p1);
        if (!r1.ok) return false;
        const b1 = new Uint8Array(await r1.arrayBuffer());
        if (!isImageMagicBytes(b1)) return false;
        loadingEl.style.display = 'none';
        hostEl.innerHTML = '';
        statusEl.textContent = 'Preview mode';
        for (let pn = 1; pn <= 60; pn++) {
          if (destroyed) return true;
          const pu = buildCloudinaryRasterPage(url, pn);
          const rp = pn === 1 ? r1 : await fetch(pu);
          if (!rp.ok) break;
          const blob = pn === 1 ? new Blob([b1], { type: 'image/jpeg' }) : await rp.blob();
          const objUrl = URL.createObjectURL(blob);
          const img = document.createElement('img');
          img.src = objUrl;
          img.alt = `Page ${pn}`;
          img.style.cssText = 'max-width:100%;width:min(100%,860px);border-radius:10px;background:#fff;box-shadow:0 10px 26px rgba(0,0,0,0.45);';
          hostEl.appendChild(img);
          statusEl.textContent = `${pn} page${pn === 1 ? '' : 's'} • Preview`;
        }
        return true;
      } catch (_) {
        return false;
      }
    }

    async function startViewer(mode = 'pdfjs') {
      activeMode = mode;
      if (modeBtn) modeBtn.textContent = mode === 'gview' ? 'PDF.js View' : 'Google View';
      if (kind === 'youtube') {
        const ytId = getYouTubeEmbedId(url);
        loadingEl.style.display = 'none';
        statusEl.textContent = 'YouTube Video';
        if (ytId) {
          hostEl.innerHTML = `<div style="width:100%;max-width:860px;aspect-ratio:16/9;border-radius:12px;overflow:hidden;background:#020617;"><iframe src="https://www.youtube-nocookie.com/embed/${esc(ytId)}" style="width:100%;height:100%;border:0;" allowfullscreen></iframe></div>`;
        } else {
          window.open(url, '_blank', 'noopener,noreferrer');
          closeGtuPdfViewer();
        }
        return;
      }
      if (kind === 'image') {
        showImagePreview(url);
        return;
      }
      if (mode === 'gview' || isDrive) {
        showGoogleEmbedViewer();
        return;
      }

      loadingEl.style.display = 'block';
      hostEl.innerHTML = '';
      bottomBar.style.display = 'none';
      statusEl.textContent = 'Downloading PDF…';

      if (url.startsWith('data:')) {
        try {
          const bytes = dataUrlToUint8(url);
          const off = hasPdfMagicBytes(bytes);
          if (off >= 0) {
            await renderPdfPagesWithPdfJs(off > 0 ? bytes.slice(off) : bytes);
            return;
          }
          if (isImageMagicBytes(bytes)) { showImagePreview(url); return; }
          showErrorCard('Invalid embedded PDF', 'The embedded file data could not be decoded as a PDF.');
        } catch (err) {
          showErrorCard('Unable to render PDF', String(err?.message || err));
        }
        return;
      }

      const candidates = buildWebPdfCandidates(url);
      let lastStatus = 0;
      let lastErr = '';
      let cldBlocked = false;
      for (let i = 0; i < candidates.length; i++) {
        if (destroyed) return;
        const cand = candidates[i];
        try {
          if (i > 0) loadTxtEl.textContent = `Trying alternate link (${i + 1}/${candidates.length})…`;
          const resp = (window.EGD_CLOUDINARY && typeof window.EGD_CLOUDINARY.fetchMediaCached === 'function' && i === 0)
            ? await window.EGD_CLOUDINARY.fetchMediaCached(cand)
            : await fetch(cand);
          lastStatus = resp.status || 0;
          if (!resp.ok) {
            const cldH = resp.headers?.get?.('x-cld-error') || '';
            lastErr = cldH ? `HTTP ${lastStatus} (Cloudinary: ${cldH})` : `HTTP ${lastStatus}`;
            if ((lastStatus === 401 || lastStatus === 403) && /res\.cloudinary\.com/i.test(cand)) cldBlocked = true;
            continue;
          }
          const u8 = new Uint8Array(await resp.arrayBuffer());
          const pdfOff = hasPdfMagicBytes(u8);
          if (pdfOff >= 0) {
            await renderPdfPagesWithPdfJs(pdfOff > 0 ? u8.slice(pdfOff) : u8);
            return;
          }
          if (isImageMagicBytes(u8)) {
            const blobUrl = URL.createObjectURL(new Blob([u8]));
            showImagePreview(blobUrl);
            return;
          }
          lastErr = 'Response was not a valid PDF file.';
        } catch (err) {
          lastErr = String(err?.message || 'CORS or network restriction');
        }
      }

      if (await tryCloudinaryRasterFallback()) return;

      // CORS blocked without HTTP 401/403 -> automatically switch to Google Docs PDF Viewer instead of white screen!
      if (isHttps && !cldBlocked && lastStatus === 0) {
        showGoogleEmbedViewer();
        return;
      }

      let msg = lastErr || 'Could not display PDF inline.';
      if (cldBlocked) {
        msg += '\n\nCloudinary PDF Note: In Cloudinary Console → Settings → Security, enable "Allow delivery of PDF and ZIP files" so published PDFs display cleanly for all students.';
      }
      showErrorCard('Unable to display PDF', msg);
    }

    if (modeBtn) {
      modeBtn.onclick = () => {
        if (activeMode === 'gview') startViewer('pdfjs');
        else showGoogleEmbedViewer();
      };
    }
    startViewer(isDrive ? 'gview' : 'pdfjs');
  }

  function openExternalOrPdf(rawUrl, title = 'Document', opts = {}) {
    const url = String(rawUrl || '').trim();
    if (!url) { toast('No file link available.'); return; }
    const isHttp = /^https?:\/\//i.test(url);
    const isAsset = url.startsWith('file:///android_asset/') || url.startsWith('syllabus/') || url.startsWith('pyq/');
    const kind = classifyViewerTarget(url, opts.kindHint || title);
    try {
      if (window.AndroidFileBridge) {
        if (isHttp && typeof window.AndroidFileBridge.openDocumentWithTitle === 'function') {
          window.AndroidFileBridge.openDocumentWithTitle(url, String(title || 'Document'));
          return;
        }
        if (isAsset && typeof window.AndroidFileBridge.openDocumentWithTitle === 'function') {
          const fullAsset = url.startsWith('file:///') ? url : ('file:///android_asset/' + url);
          window.AndroidFileBridge.openDocumentWithTitle(fullAsset, String(title || 'Document'));
          return;
        }
        if (isHttp && typeof window.AndroidFileBridge.openExternalUrl === 'function') {
          window.AndroidFileBridge.openExternalUrl(url);
          return;
        }
        if (url.startsWith('data:application/pdf') && typeof window.AndroidFileBridge.saveAndOpenFile === 'function') {
          window.AndroidFileBridge.saveAndOpenFile(url, `${String(title || 'Document').replace(/[^a-zA-Z0-9._-]+/g, '_')}.pdf`, 'application/pdf', true);
          return;
        }
      }
    } catch (_) {}

    if (kind === 'youtube' && isAndroidApp()) {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    openInAppPdfOrMediaModal(url, title, opts);
  }

  function openSyllabusPdf(subject) {
    if (!subject) return;
    const isLocalBundle = isAndroidApp() && Boolean(subject.localSyllabusPath);
    const target = isLocalBundle
      ? ('file:///android_asset/' + subject.localSyllabusPath)
      : (subject.localSyllabusPath && !isAndroidApp() ? ('./' + subject.localSyllabusPath) : (subject.syllabusPdfUrl || subject.localSyllabusPath));
    if (!target) { toast('Syllabus PDF not attached yet for ' + subject.shortName); return; }
    if (isLocalBundle) {
      const hasNewBridge = Boolean(window.AndroidFileBridge && typeof window.AndroidFileBridge.openDocumentWithTitle === 'function');
      openExternalOrPdf(hasNewBridge ? target : (subject.syllabusPdfUrl || target), `${subject.shortName} Official GTU Syllabus`, { kindHint: 'syllabus' });
      return;
    }
    openExternalOrPdf(target, `${subject.shortName} Official GTU Syllabus`, { kindHint: 'syllabus' });
  }

  // Upgrade legacy EGD PDF modals/attachments so they never render a blank white <iframe src="data:application/pdf">
  window.GTU_OPEN_PDF = openExternalOrPdf;
  window.openUploadedContentItem = function (contentId) {
    const item = (window.PUBLISHED_CONTENTS || []).find((c) => c.contentId === contentId);
    if (!item) { toast('Loading content from cloud...'); return; }
    const url = item.fileUrl || item.attachmentUrl || item.fileDataUrl || '';
    if (url) {
      openExternalOrPdf(url, item.title || item.fileName || 'Document', { kindHint: item.fileType || item.category || '' });
      return;
    }
    toast(item.title || 'No file attached to this item.');
  };
  const _origOpenAttHub = window.openUploadedAttachment;
  window.openUploadedAttachment = function (itemId) {
    const item = (window.STATE?.publishedContent || []).find((x) => String(x.id || x.contentId) === String(itemId));
    const url = item && (item.fileUrl || item.attachmentUrl || item.attachmentDataUrl || '');
    if (url) {
      openExternalOrPdf(url, item.title || item.attachmentName || 'Document', { kindHint: item.category || '' });
      return;
    }
    if (typeof _origOpenAttHub === 'function') return _origOpenAttHub.call(this, itemId);
  };

  function shareApp() {
    const shareText = `Check out ${APP_NAME} — Complete 6-Subject GTU Engineering Learning Platform (EGD, PPS, PHYSICS, IPDC, BEE, MATHS) with official syllabi & ${EGD_WORKSPACE_NAME}! ${SHARE_URL}`;
    if (navigator.share) {
      navigator.share({ title: APP_NAME, text: shareText, url: SHARE_URL }).catch(() => {});
      return;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(shareText).then(() => toast('📋 Share link copied for ' + APP_NAME + '!')).catch(() => toast(shareText));
      return;
    }
    toast(APP_NAME + ': ' + SHARE_URL);
  }

  function promptUpgrade(label) {
    if (window.EGD_MASTER_V460 && typeof window.EGD_MASTER_V460.startRazorpayProCheckout === 'function') {
      window.EGD_MASTER_V460.startRazorpayProCheckout();
      return;
    }
    if (window.EGD_UPI_PAYMENT && typeof window.EGD_UPI_PAYMENT.openPaymentFlow === 'function') {
      window.EGD_UPI_PAYMENT.openPaymentFlow({
        productId: 'egd_pro_180d',
        productType: 'PRO_SUBSCRIPTION',
        productTitle: label || 'GTU STUDY SEM 1 PRO (₹20)',
        onUnlocked: () => {
          if (window.STATE && window.STATE.user) {
            window.STATE.user.isPro = true;
            window.STATE.user.isPremium = true;
          }
          window.__egdStudentIsProActive = true;
          if (state.view === 'SUBJECTS') renderSubjectsHome();
          else if (state.view === 'CHAPTERS') renderSubjectChapters();
          else if (state.view === 'CONTENT') renderChapterContent();
        }
      });
      return;
    }
    if (typeof window.openProUpgradeModal === 'function') {
      window.openProUpgradeModal();
      return;
    }
    toast('🔒 ' + (label || 'This item') + ' requires Pro access.');
  }

  function ensureStyles() {
    if (document.getElementById('gtuSubjectsHubStyles')) return;
    const st = document.createElement('style');
    st.id = 'gtuSubjectsHubStyles';
    st.textContent = `
      #gtuSubjectsOverlay {
        position: fixed; inset: 0; z-index: 99980;
        background: radial-gradient(circle at top right, #0f1d38 0%, #070d19 52%, #050912 100%);
        color: #F8FAFC; overflow-y: auto; -webkit-overflow-scrolling: touch;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        display: none;
      }
      #gtuSubjectsOverlay.gtu-open { display: block; }
      .gtu-shell { max-width: 980px; margin: 0 auto; padding: 0 14px 90px; }
      .gtu-topbar {
        position: sticky; top: 0; z-index: 20;
        display: flex; align-items: center; justify-content: space-between; gap: 10px;
        padding: 12px 14px; margin: 0 -14px 14px;
        background: rgba(7, 13, 25, 0.88); backdrop-filter: blur(14px);
        border-bottom: 1px solid rgba(148, 163, 184, 0.16);
      }
      .gtu-icon-btn {
        border: 1px solid rgba(148,163,184,0.25); background: rgba(30,41,59,0.75);
        color: #F1F5F9; border-radius: 11px; padding: 7px 10px; font-size: 13px;
        font-weight: 800; cursor: pointer; display: inline-flex; align-items: center; gap: 5px;
      }
      .gtu-icon-btn:hover { background: rgba(51,65,85,0.92); }
      .gtu-back-pill {
        border: 1px solid rgba(56,189,248,0.45); background: rgba(14,116,144,0.24);
        color: #BAE6FD; border-radius: 999px; padding: 7px 13px; font-size: 12.5px;
        font-weight: 800; cursor: pointer; display: inline-flex; align-items: center; gap: 6px;
      }
      .gtu-banner {
        border-radius: 18px; padding: 18px 18px 16px; margin-bottom: 14px;
        border: 1px solid rgba(255,255,255,0.14);
        box-shadow: 0 14px 36px rgba(2,6,23,0.55); position: relative; overflow: hidden;
      }
      .gtu-dots { display: flex; gap: 6px; margin-top: 12px; }
      .gtu-dot { width: 18px; height: 5px; border-radius: 99px; background: rgba(255,255,255,0.28); cursor: pointer; border: none; padding: 0; }
      .gtu-dot.active { background: #FACC15; width: 28px; }
      .gtu-search {
        width: 100%; box-sizing: border-box; padding: 12px 14px 12px 40px;
        border-radius: 14px; border: 1px solid rgba(148,163,184,0.26);
        background: rgba(15,23,42,0.88); color: #F8FAFC; font-size: 14px; outline: none;
      }
      .gtu-search:focus { border-color: #38BDF8; box-shadow: 0 0 0 3px rgba(56,189,248,0.18); }
      .gtu-grid {
        display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin-top: 14px;
      }
      @media (min-width: 720px) { .gtu-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; } }
      .gtu-card {
        background: linear-gradient(160deg, rgba(15,23,42,0.96) 0%, rgba(15,23,42,0.78) 100%);
        border: 1px solid rgba(148,163,184,0.2); border-radius: 18px;
        padding: 14px; display: flex; flex-direction: column; justify-content: space-between;
        gap: 10px; position: relative; overflow: hidden; cursor: pointer;
        transition: transform 0.14s ease, border-color 0.14s ease;
        box-shadow: 0 10px 26px rgba(2,6,23,0.4);
      }
      .gtu-card:hover { transform: translateY(-2px); border-color: var(--sub-accent, #38BDF8); }
      .gtu-card::before {
        content: ""; position: absolute; top: 0; left: 0; right: 0; height: 4px;
        background: var(--sub-accent, #38BDF8);
      }
      .gtu-badge {
        display: inline-flex; align-items: center; gap: 4px; font-size: 10px; font-weight: 900;
        padding: 3px 8px; border-radius: 999px; letter-spacing: 0.4px;
      }
      .gtu-free { background: rgba(16,185,129,0.18); color: #6EE7B7; border: 1px solid rgba(16,185,129,0.4); }
      .gtu-pro { background: rgba(245,158,11,0.2); color: #FCD34D; border: 1px solid rgba(245,158,11,0.45); }
      .gtu-draft { background: rgba(244,63,94,0.2); color: #FDA4AF; border: 1px solid rgba(244,63,94,0.45); }
      .gtu-code { background: rgba(148,163,184,0.14); color: #E2E8F0; border: 1px solid rgba(148,163,184,0.28); }
      .gtu-admin-row { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 4px; }
      .gtu-mini-btn {
        font-size: 10.5px; font-weight: 800; padding: 4px 8px; border-radius: 8px;
        border: 1px solid rgba(148,163,184,0.28); background: rgba(30,41,59,0.88);
        color: #E2E8F0; cursor: pointer;
      }
      .gtu-mini-btn.danger { border-color: rgba(239,68,68,0.45); color: #FCA5A5; }
      .gtu-mini-btn.primary { border-color: rgba(56,189,248,0.5); background: rgba(2,132,199,0.28); color: #BAE6FD; }
      .gtu-tabs { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 4px; margin: 10px 0 14px; }
      .gtu-tab {
        white-space: nowrap; padding: 8px 14px; border-radius: 999px; font-size: 12.5px; font-weight: 800;
        border: 1px solid rgba(148,163,184,0.26); background: rgba(15,23,42,0.85); color: #CBD5E1; cursor: pointer;
      }
      .gtu-tab.active { background: #0EA5E9; border-color: #38BDF8; color: #041221; }
      .gtu-ch-row {
        background: rgba(15,23,42,0.9); border: 1px solid rgba(148,163,184,0.2);
        border-radius: 15px; padding: 13px 14px; margin-bottom: 10px;
        display: flex; align-items: center; justify-content: space-between; gap: 10px; cursor: pointer;
      }
      .gtu-ch-row:hover { border-color: var(--sub-accent, #38BDF8); }
      .gtu-res-card {
        background: rgba(15,23,42,0.92); border: 1px solid rgba(148,163,184,0.22);
        border-radius: 15px; padding: 14px; margin-bottom: 11px;
      }
      #gtuEgdFloatingBack {
        position: fixed; bottom: 18px; left: 12px; z-index: 99940;
        display: none; border: 1.5px solid rgba(56,189,248,0.65);
        background: linear-gradient(135deg, #0B1933 0%, #0E3A6E 100%);
        color: #E0F2FE; border-radius: 999px; padding: 9px 14px;
        font-size: 12.5px; font-weight: 900; cursor: pointer;
        box-shadow: 0 10px 24px rgba(2,6,23,0.55);
      }
      #gtuEgdFloatingBack.visible { display: inline-flex; align-items: center; gap: 6px; }
      .gtu-modal-bg {
        position: fixed; inset: 0; z-index: 2147483640; background: rgba(2,6,23,0.78);
        display: flex; align-items: center; justify-content: center; padding: 12px;
      }
      .gtu-modal {
        width: 100%; max-width: 520px; max-height: 90vh; overflow-y: auto;
        background: #0F172A; color: #F8FAFC; border: 1px solid rgba(148,163,184,0.28);
        border-radius: 18px; padding: 18px; box-shadow: 0 24px 60px rgba(0,0,0,0.6);
      }
      .gtu-inp {
        width: 100%; box-sizing: border-box; padding: 10px 12px; border-radius: 10px;
        border: 1px solid rgba(148,163,184,0.3); background: #070D19; color: #F8FAFC; font-size: 13.5px;
      }
      .gtu-lbl { display: block; font-size: 11.5px; font-weight: 800; color: #94A3B8; margin: 10px 0 4px; }
      .gtu-prog { width: 100%; height: 10px; border-radius: 999px; background: #1E293B; overflow: hidden; margin-top: 8px; }
      .gtu-prog-bar { height: 100%; width: 0%; background: linear-gradient(90deg,#38BDF8,#10B981); transition: width 0.15s ease; }
      .gtu-egd-pills { display: flex; gap: 8px; overflow-x: auto; padding: 2px 0 6px; margin: 2px 0 12px; scrollbar-width: none; }
      .gtu-egd-pills::-webkit-scrollbar { display: none; }
      .gtu-egd-pill {
        white-space: nowrap; flex-shrink: 0; display: inline-flex; align-items: center; gap: 6px;
        padding: 8px 13px; border-radius: 999px; font-size: 12px; font-weight: 800; cursor: pointer;
        border: 1px solid rgba(148,163,184,0.28); background: rgba(15,23,42,0.88); color: #CBD5E1;
        transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
      }
      .gtu-egd-pill:hover { border-color: rgba(56,189,248,0.55); color: #F8FAFC; }
      .gtu-egd-pill.active { background: linear-gradient(135deg,#0284C7,#0EA5E9); border-color: #7DD3FC; color: #041221; }
      .gtu-egd-purple-btn {
        background: linear-gradient(135deg,#7C3AED,#9333EA); color: #FFFFFF; border: 1px solid rgba(196,181,253,0.45);
        border-radius: 12px; padding: 10px 15px; font-size: 12.5px; font-weight: 900; cursor: pointer;
        display: inline-flex; align-items: center; gap: 6px; box-shadow: 0 8px 20px rgba(124,58,237,0.35);
      }
      .gtu-egd-purple-btn:hover { filter: brightness(1.08); }
      .gtu-egd-ch-play {
        width: 34px; height: 34px; border-radius: 10px; border: 1px solid rgba(56,189,248,0.32);
        background: rgba(14,116,144,0.18); color: #7DD3FC; font-size: 13px; font-weight: 900;
        display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; cursor: pointer;
      }
      .gtu-egd-tools-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-top: 14px; }
      @media (min-width: 720px) { .gtu-egd-tools-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
      .gtu-egd-tool-card {
        background: linear-gradient(160deg, rgba(15,23,42,0.96), rgba(30,41,59,0.72));
        border: 1px solid rgba(148,163,184,0.22); border-radius: 14px; padding: 12px;
        text-align: left; color: #F8FAFC; cursor: pointer; display: flex; flex-direction: column; gap: 4px;
      }
      .gtu-egd-tool-card:hover { border-color: #38BDF8; }
      .gtu-egd-star-btn, .gtu-egd-solve-btn {
        border: 1px solid rgba(148,163,184,0.28); background: rgba(30,41,59,0.85); color: #CBD5E1;
        border-radius: 9px; padding: 5px 10px; font-size: 11.5px; font-weight: 800; cursor: pointer;
        display: inline-flex; align-items: center; gap: 4px;
      }
      .gtu-egd-star-btn.active { border-color: rgba(250,204,21,0.7); background: rgba(250,204,21,0.18); color: #FDE047; }
      .gtu-egd-solve-btn.active { border-color: rgba(16,185,129,0.65); background: rgba(16,185,129,0.2); color: #6EE7B7; }
      #gtuEgdToolBackBar {
        position: sticky; top: 0; z-index: 99950;
        background: linear-gradient(90deg,#070D19 0%,#0F172A 100%);
        border-bottom: 1px solid rgba(56,189,248,0.35);
        padding: 9px 12px; display: flex; align-items: center; justify-content: space-between; gap: 10px;
      }
      body.gtu-egd-tool-active #egdwSheetBackBar,
      body.gtu-egd-tool-active .egdw-topbar,
      body.gtu-egd-tool-active #gtuEgdFloatingBack { display: none !important; }
      body.gtu-egd-tool-active #gtuSubjectsOverlay { display: none !important; }
      body.gtu-egd-tool-active #appView { display: block !important; visibility: visible !important; opacity: 1 !important; }
      body.gtu-egd-tool-active #egds408-back { display: none !important; }
      /* Keep floating AI Tutor pill cleanly above the persistent 5-tab bottom bar on ALL viewports */
      #egdAiFab {
        bottom: 76px !important;
        right: 14px !important;
        z-index: 99991 !important;
      }
      body.gtu-subjects-open .mob-bottom-nav,
      body.gtu-subjects-open .egdw-topbar,
      body.gtu-subjects-open .egdw-shell-header { display: none !important; }
    `;
    document.head.appendChild(st);
  }

  function ensureShell() {
    ensureStyles();
    let ov = document.getElementById('gtuSubjectsOverlay');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'gtuSubjectsOverlay';
      document.body.appendChild(ov);
    }
    let backBtn = document.getElementById('gtuEgdFloatingBack');
    if (!backBtn) {
      backBtn = document.createElement('button');
      backBtn.id = 'gtuEgdFloatingBack';
      backBtn.type = 'button';
      backBtn.textContent = '← All Subjects';
      backBtn.onclick = () => openSubjectsHomeScreen();
      document.body.appendChild(backBtn);
    }
    return ov;
  }

  function updateEgdBackButtonVisibility() {
    const backBtn = document.getElementById('gtuEgdFloatingBack');
    if (!backBtn) return;
    const isAuth = Boolean(window.STATE && window.STATE.isAuthenticated);
    const inEgdWorkspace = state.view === 'HIDDEN' && isAuth && window.STATE.screen !== 'SPLASH' && window.STATE.screen !== 'AUTH';
    backBtn.classList.toggle('visible', inEgdWorkspace);
    // Also inject an inline back pill at the top of the EGD Home header (.mob-appbar, etc.) when present
    if (inEgdWorkspace) {
      const topBar = document.querySelector('.mob-appbar, .mob-home-top, .photo-home-header, header, .egd-topbar');
      if (topBar && !document.getElementById('gtuInlineHeaderBack')) {
        const inlineBtn = document.createElement('button');
        inlineBtn.id = 'gtuInlineHeaderBack';
        inlineBtn.type = 'button';
        inlineBtn.className = 'gtu-back-pill';
        inlineBtn.style.cssText = 'margin-right:6px;padding:5px 9px;font-size:11px;white-space:nowrap;flex-shrink:0;';
        inlineBtn.textContent = '← Subjects';
        inlineBtn.onclick = (e) => { e.stopPropagation(); openSubjectsHomeScreen(); };
        topBar.insertBefore(inlineBtn, topBar.firstChild);
      }
    }
  }

  function pauseBannerCarousel() {
    if (state.bannerTimer) {
      clearInterval(state.bannerTimer);
      state.bannerTimer = null;
    }
  }

  function startBannerCarousel() {
    pauseBannerCarousel();
    state.bannerTimer = setInterval(() => {
      if (state.view !== 'SUBJECTS') return;
      state.bannerIndex = (state.bannerIndex + 1) % BANNERS.length;
      renderSubjectsHome();
    }, 5500);
  }

  function parseFsRestValue(v) {
    if (!v || typeof v !== 'object') return undefined;
    if ('stringValue' in v) return String(v.stringValue || '');
    if ('booleanValue' in v) return Boolean(v.booleanValue);
    if ('integerValue' in v) return Number(v.integerValue);
    if ('doubleValue' in v) return Number(v.doubleValue);
    if ('timestampValue' in v) return String(v.timestampValue || '');
    if ('arrayValue' in v) return Array.isArray(v.arrayValue?.values) ? v.arrayValue.values.map(parseFsRestValue) : [];
    return undefined;
  }

  function parseFsRestDoc(doc) {
    if (!doc || !doc.fields || typeof doc.fields !== 'object') return null;
    const out = {};
    for (const [k, val] of Object.entries(doc.fields)) out[k] = parseFsRestValue(val);
    if (doc.name) {
      const id = String(doc.name).split('/').pop();
      if (!out.contentId && doc.name.includes('/published_content/')) out.contentId = id;
      if (!out.subjectId && doc.name.includes('/subjects/')) out.subjectId = id;
      if (!out.chapterId && doc.name.includes('/subject_chapters/')) out.chapterId = id;
    }
    return out;
  }

  async function fsRestListCollection(collectionName) {
    if (isFs429CoolingDown()) {
      return { ok: false, status: 429, items: [] };
    }
    try {
      const token = await getAuthToken(false);
      if (!token) return { ok: false, status: 0, items: [] };
      const r = await fetch(`${FS_REST_BASE}/${encodeURIComponent(collectionName)}?pageSize=300`, {
        headers: { Authorization: 'Bearer ' + token }
      });
      if (!r.ok) {
        if (r.status === 429) markFs429Cooldown(30);
        console.warn(`[GTU Sync] Firestore REST ${collectionName} read returned HTTP ${r.status}`);
        return { ok: false, status: r.status, items: [] };
      }
      const d = await r.json().catch(() => ({}));
      const items = (Array.isArray(d.documents) ? d.documents : []).map(parseFsRestDoc).filter(Boolean);
      return { ok: true, status: 200, items };
    } catch (err) {
      console.error(`[GTU Sync] Firestore REST ${collectionName} read error:`, err);
      return { ok: false, status: 0, items: [] };
    }
  }

  function pickNewerRecord(a, b) {
    if (!a) return b;
    if (!b) return a;
    if (b.__deleted || b.isDeleted === true || b.isArchived === true) {
      const tA = getItemFreshnessTime(a);
      const tB = getItemFreshnessTime(b);
      return tB >= tA ? { ...a, ...b } : a;
    }
    if (a.__deleted || a.isDeleted === true || a.isArchived === true) {
      const tA = getItemFreshnessTime(a);
      const tB = getItemFreshnessTime(b);
      return tB > tA ? { ...a, ...b } : a;
    }
    const tA = getItemFreshnessTime(a);
    const tB = getItemFreshnessTime(b);
    const pick = tB > tA ? { ...a, ...b } : (tA > tB ? { ...b, ...a } : { ...a, ...b });
    // Preserve explicit valid subjectId & chapter routing if an older Worker record omitted or lost it
    const aValidSub = normSubjectId(a.subjectId);
    const bValidSub = normSubjectId(b.subjectId);
    const aHasSpecificSub = Boolean(aValidSub && aValidSub !== 'egd');
    const bHasSpecificSub = Boolean(bValidSub && bValidSub !== 'egd');
    if (aHasSpecificSub && !bHasSpecificSub && !b.subjectChapterId) {
      pick.subjectId = aValidSub;
      if (a.subjectChapterId) pick.subjectChapterId = a.subjectChapterId;
    } else if (bHasSpecificSub && !aHasSpecificSub && !a.subjectChapterId) {
      pick.subjectId = bValidSub;
      if (b.subjectChapterId) pick.subjectChapterId = b.subjectChapterId;
    } else if (aValidSub && !bValidSub) {
      pick.subjectId = aValidSub;
    } else if (bValidSub && !aValidSub) {
      pick.subjectId = bValidSub;
    }
    if (!pick.subjectChapterId && (a.subjectChapterId || b.subjectChapterId)) {
      pick.subjectChapterId = b.subjectChapterId || a.subjectChapterId;
    }
    return pick;
  }

  let _contentSyncInFlight = false;
  let _liveContentPollHandle = null;
  let _rtdbListenersAttached = false;
  let _authSyncHooked = false;

  function applyRtdbContentSnapshot(val) {
    if (!val || typeof val !== 'object') return;
    const mergedItems = new Map();
    for (const it of state.contentItems) {
      if (it && it.contentId) mergedItems.set(it.contentId, it);
    }
    for (const it of (state.archivedContent || [])) {
      if (it && it.contentId) mergedItems.set(it.contentId, it);
    }
    for (const [k, raw] of Object.entries(val)) {
      if (!raw || typeof raw !== 'object') continue;
      const cid = String(raw.contentId || raw.id || k).trim();
      if (!cid) continue;
      const norm = { ...raw, contentId: cid, subjectId: resolveItemSubjectId(raw) };
      mergedItems.set(cid, pickNewerRecord(mergedItems.get(cid), norm));
    }
    const allCnt = Array.from(mergedItems.values());
    state.contentItems = allCnt
      .filter((it) => it && !isItemDeleted(it))
      .sort((a, b) => getItemSortTime(b) - getItemSortTime(a));
    state.archivedContent = allCnt
      .filter((it) => it && isItemDeleted(it))
      .sort((a, b) => String(b.deletedAt || b.updatedAt || '').localeCompare(String(a.deletedAt || a.updatedAt || '')));
    saveJsonCache(CONTENT_CACHE_KEY, state.contentItems);
    const ae = document.activeElement;
    const typing = ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT');
    if (!typing && (state.view === 'SUBJECTS' || state.view === 'CHAPTERS' || state.view === 'CONTENT')) {
      refreshActiveCatalogView();
    }
  }

  function applyRtdbCatalogSnapshot(val) {
    if (!val || typeof val !== 'object') return;
    const mergedSubs = new Map(DEFAULT_SUBJECTS.map((s) => [s.subjectId, { ...s }]));
    const mergedChs = new Map(DEFAULT_CHAPTERS.map((c) => [c.chapterId, { ...c }]));
    for (const s of state.subjects) if (s && s.subjectId) mergedSubs.set(s.subjectId, pickNewerRecord(mergedSubs.get(s.subjectId), s));
    for (const c of state.chapters) if (c && c.chapterId) mergedChs.set(c.chapterId, pickNewerRecord(mergedChs.get(c.chapterId), c));
    for (const c of (state.archivedChapters || [])) if (c && c.chapterId) mergedChs.set(c.chapterId, pickNewerRecord(mergedChs.get(c.chapterId), c));
    if (val.subjects && typeof val.subjects === 'object') {
      for (const [k, v] of Object.entries(val.subjects)) {
        if (v && typeof v === 'object') {
          const sid = normSubjectId(v.subjectId || k);
          if (!sid) continue;
          mergedSubs.set(sid, pickNewerRecord(mergedSubs.get(sid), { ...v, subjectId: sid }));
        }
      }
    }
    if (val.chapters && typeof val.chapters === 'object') {
      for (const [k, v] of Object.entries(val.chapters)) {
        if (v && typeof v === 'object') {
          const cid = String(v.chapterId || k).trim();
          const sid = normSubjectId(v.subjectId || (cid.includes('_') ? cid.split('_')[0] : ''));
          if (!sid) continue;
          mergedChs.set(cid, pickNewerRecord(mergedChs.get(cid), { ...v, chapterId: cid, subjectId: sid }));
        }
      }
    }
    const allSubs = Array.from(mergedSubs.values());
    const allChs = Array.from(mergedChs.values());
    state.subjects = allSubs.filter((s) => s && !isItemDeleted(s)).sort((a, b) => (Number(a.sortOrder || 99) - Number(b.sortOrder || 99)));
    state.chapters = allChs.filter((c) => c && !isItemDeleted(c)).sort((a, b) => (Number(a.sortOrder || a.chapterNumber || 99) - Number(b.sortOrder || b.chapterNumber || 99)));
    state.archivedChapters = allChs.filter((c) => c && isItemDeleted(c)).sort((a, b) => String(b.deletedAt || b.updatedAt || '').localeCompare(String(a.deletedAt || a.updatedAt || '')));
    saveJsonCache(CATALOG_CACHE_KEY, { subjects: state.subjects, chapters: state.chapters, archivedChapters: state.archivedChapters, ts: Date.now() });
    const ae2 = document.activeElement;
    const typing2 = ae2 && (ae2.tagName === 'INPUT' || ae2.tagName === 'TEXTAREA' || ae2.tagName === 'SELECT');
    if (!typing2 && (state.view === 'SUBJECTS' || state.view === 'CHAPTERS' || state.view === 'CONTENT')) {
      refreshActiveCatalogView();
    }
  }

  function attachRtdbRealtimeListeners() {
    if (_rtdbListenersAttached) return;
    try {
      if (typeof window.firebase === 'undefined' || typeof window.firebase.database !== 'function') return;
      if (!window.firebase.auth || !window.firebase.auth().currentUser) return;
      const db = window.firebase.database();
      _rtdbListenersAttached = true;
      db.ref('published_content').on('value', (snap) => {
        try {
          const val = snap && typeof snap.val === 'function' ? snap.val() : null;
          if (val) applyRtdbContentSnapshot(val);
        } catch (err) { console.error('[GTU Sync] RTDB live content parse error:', err); }
      }, (err) => {
        _rtdbListenersAttached = false;
        console.warn('[GTU Sync] RTDB live content listener error:', err && err.message || err);
      });
      db.ref('public_chapter_folders/gtu_catalog_v1').on('value', (snap) => {
        try {
          const val = snap && typeof snap.val === 'function' ? snap.val() : null;
          if (val) applyRtdbCatalogSnapshot(val);
        } catch (err) { console.error('[GTU Sync] RTDB live catalog parse error:', err); }
      }, (err) => {
        console.warn('[GTU Sync] RTDB live catalog listener error:', err && err.message || err);
      });
    } catch (err) {
      _rtdbListenersAttached = false;
      console.warn('[GTU Sync] Could not attach RTDB listeners:', err && err.message || err);
    }
  }

  function ensureAuthSyncHook() {
    if (_authSyncHooked) return;
    try {
      if (typeof window.firebase === 'undefined' || typeof window.firebase.auth !== 'function') return;
      _authSyncHooked = true;
      window.firebase.auth().onAuthStateChanged((user) => {
        if (user) {
          attachRtdbRealtimeListeners();
          if (state.view === 'SUBJECTS' || state.view === 'CHAPTERS' || state.view === 'CONTENT') {
            syncCatalogAndContent(false);
          }
        } else {
          _rtdbListenersAttached = false;
        }
      });
    } catch (_) {
      _authSyncHooked = false;
    }
  }

  let _didInitialFullSync = false;
  let _didAdminBackfill = false;

  function ensureLiveContentSyncLoop() {
    ensureAuthSyncHook();
    attachRtdbRealtimeListeners();
    if (_liveContentPollHandle) return;
    _liveContentPollHandle = setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      attachRtdbRealtimeListeners();
      if (state.view === 'SUBJECTS' || state.view === 'CHAPTERS' || state.view === 'CONTENT') {
        syncCatalogAndContent(false);
      }
    }, 15000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && (state.view === 'SUBJECTS' || state.view === 'CHAPTERS' || state.view === 'CONTENT')) {
        attachRtdbRealtimeListeners();
        syncCatalogAndContent(false);
      }
    });
  }

  async function syncCatalogAndContent(force = false) {
    if (_contentSyncInFlight && !force) return;
    _contentSyncInFlight = true;
    try {
      ensureAuthSyncHook();
      attachRtdbRealtimeListeners();
      verifyLegacyProEmailAsync().catch(() => {});

      const isDevSync = isVerifiedDeveloper();
      const shouldQueryBackend = force || !_didInitialFullSync;
      const [rtCat, rtCnt, catRes, cntRes] = await Promise.all([
        rtdbGet('public_chapter_folders/gtu_catalog_v1'),
        rtdbGet('published_content'),
        shouldQueryBackend ? workerReq('/api/subjects/catalog').catch((err) => { console.warn('[GTU Sync] Worker catalog error:', err); return { ok: false, status: 0 }; }) : Promise.resolve({ ok: false, status: 0, skipped: true }),
        shouldQueryBackend ? workerReq('/api/content/list').catch((err) => { console.warn('[GTU Sync] Worker content error:', err); return { ok: false, status: 0 }; }) : Promise.resolve({ ok: false, status: 0, skipped: true })
      ]);
      if (shouldQueryBackend) _didInitialFullSync = true;

      // UNION merge Subjects & Chapters: default + local cache + Worker + RTDB (primary) + Firestore (only initial/force when not 429)
      const mergedSubs = new Map(DEFAULT_SUBJECTS.map((s) => [s.subjectId, { ...s }]));
      const mergedChs = new Map(DEFAULT_CHAPTERS.map((c) => [c.chapterId, { ...c }]));
      for (const s of state.subjects) { const sid = normSubjectId(s?.subjectId); if (sid) mergedSubs.set(sid, pickNewerRecord(mergedSubs.get(sid), { ...s, subjectId: sid })); }
      for (const c of state.chapters) if (c && c.chapterId) mergedChs.set(c.chapterId, pickNewerRecord(mergedChs.get(c.chapterId), c));
      for (const c of (state.archivedChapters || [])) if (c && c.chapterId) mergedChs.set(c.chapterId, pickNewerRecord(mergedChs.get(c.chapterId), c));
      let gotCatalog = false;

      if (catRes.ok && Array.isArray(catRes.data?.subjects)) {
        gotCatalog = true;
        for (const s of catRes.data.subjects) {
          if (s && s.subjectId) {
            const sid = normSubjectId(s.subjectId);
            if (!sid) continue;
            mergedSubs.set(sid, pickNewerRecord(mergedSubs.get(sid), { ...s, subjectId: sid }));
          }
        }
        if (Array.isArray(catRes.data.chapters)) {
          for (const c of catRes.data.chapters) {
            if (c && c.chapterId) {
              const sid = normSubjectId(c.subjectId || (String(c.chapterId).includes('_') ? String(c.chapterId).split('_')[0] : ''));
              if (!sid) continue;
              mergedChs.set(c.chapterId, pickNewerRecord(mergedChs.get(c.chapterId), { ...c, subjectId: sid }));
            }
          }
        }
      }
      if (rtCat.ok && rtCat.data && typeof rtCat.data === 'object') {
        gotCatalog = true;
        if (rtCat.data.subjects && typeof rtCat.data.subjects === 'object') {
          for (const [k, v] of Object.entries(rtCat.data.subjects)) {
            if (v && typeof v === 'object') {
              const sid = normSubjectId(v.subjectId || k);
              if (!sid) continue;
              mergedSubs.set(sid, pickNewerRecord(mergedSubs.get(sid), { ...v, subjectId: sid }));
            }
          }
        }
        if (rtCat.data.chapters && typeof rtCat.data.chapters === 'object') {
          for (const [k, v] of Object.entries(rtCat.data.chapters)) {
            if (v && typeof v === 'object') {
              const cid = v.chapterId || k;
              const sid = normSubjectId(v.subjectId || (String(cid).includes('_') ? String(cid).split('_')[0] : ''));
              if (!sid) continue;
              mergedChs.set(cid, pickNewerRecord(mergedChs.get(cid), { ...v, chapterId: cid, subjectId: sid }));
            }
          }
        }
      } else if (!rtCat.ok && rtCat.status !== 404 && rtCat.status !== 0) {
        console.warn('[GTU Sync] RTDB catalog read returned HTTP', rtCat.status);
      }

      if (shouldQueryBackend && !isFs429CoolingDown() && (isDevSync || !gotCatalog || force)) {
        const [fsSubs, fsChs] = await Promise.all([
          fsRestListCollection('subjects'),
          fsRestListCollection('subject_chapters')
        ]);
        for (const s of fsSubs.items) {
          if (s && s.subjectId) {
            const sid = normSubjectId(s.subjectId);
            if (!sid) continue;
            mergedSubs.set(sid, pickNewerRecord(mergedSubs.get(sid), { ...s, subjectId: sid }));
          }
        }
        for (const c of fsChs.items) {
          if (c && c.chapterId) {
            const sid = normSubjectId(c.subjectId || (String(c.chapterId).includes('_') ? String(c.chapterId).split('_')[0] : ''));
            if (!sid) continue;
            mergedChs.set(c.chapterId, pickNewerRecord(mergedChs.get(c.chapterId), { ...c, subjectId: sid }));
          }
        }
      }

      const allSubs = Array.from(mergedSubs.values());
      const allChs = Array.from(mergedChs.values());
      state.subjects = allSubs
        .filter((s) => s && !isItemDeleted(s))
        .sort((a, b) => (Number(a.sortOrder || 99) - Number(b.sortOrder || 99)));
      state.chapters = allChs
        .filter((c) => c && !isItemDeleted(c))
        .sort((a, b) => (Number(a.sortOrder || a.chapterNumber || 99) - Number(b.sortOrder || b.chapterNumber || 99)));
      state.archivedChapters = allChs
        .filter((c) => c && isItemDeleted(c))
        .sort((a, b) => String(b.deletedAt || b.updatedAt || '').localeCompare(String(a.deletedAt || a.updatedAt || '')));
      saveJsonCache(CATALOG_CACHE_KEY, { subjects: state.subjects, chapters: state.chapters, archivedChapters: state.archivedChapters, ts: Date.now() });

      // UNION merge Content Items: local cache (Admin only preserves unsynced) + Worker + RTDB (primary) + Firestore (only initial/force when not 429)
      const mergedItems = new Map();
      if (isDevSync) {
        for (const it of state.contentItems) if (it && it.contentId) mergedItems.set(it.contentId, it);
        for (const it of (state.archivedContent || [])) if (it && it.contentId) mergedItems.set(it.contentId, it);
      }
      let gotContentSource = false;

      if (cntRes.ok && Array.isArray(cntRes.data?.items)) {
        gotContentSource = true;
        for (const raw of cntRes.data.items) {
          const cid = String(raw?.contentId || raw?.id || '').trim();
          if (!cid) continue;
          const norm = { ...raw, contentId: cid, subjectId: resolveItemSubjectId(raw) };
          mergedItems.set(cid, pickNewerRecord(mergedItems.get(cid), norm));
        }
      } else if (!cntRes.ok && !cntRes.skipped && cntRes.status !== 0) {
        console.warn('[GTU Sync] Worker /api/content/list returned HTTP', cntRes.status);
      }

      if (rtCnt.ok) {
        gotContentSource = true;
        if (rtCnt.data && typeof rtCnt.data === 'object') {
          for (const [k, raw] of Object.entries(rtCnt.data)) {
            if (!raw || typeof raw !== 'object') continue;
            const cid = String(raw.contentId || raw.id || k).trim();
            if (!cid) continue;
            const norm = { ...raw, contentId: cid, subjectId: resolveItemSubjectId(raw) };
            mergedItems.set(cid, pickNewerRecord(mergedItems.get(cid), norm));
          }
        }
      } else if (rtCnt.status !== 404 && rtCnt.status !== 0) {
        console.error('[GTU Sync] RTDB published_content read failed (HTTP ' + rtCnt.status + ')');
      }

      // Only query Firestore REST on initial load / manual sync when NOT in 429 cooldown
      if (shouldQueryBackend && !isFs429CoolingDown() && (isDevSync || !rtCnt.ok || !rtCnt.data || force)) {
        const fsCnt = await fsRestListCollection('published_content');
        if (fsCnt.ok) {
          gotContentSource = true;
          for (const raw of fsCnt.items) {
            const cid = String(raw.contentId || raw.id || '').trim();
            if (!cid) continue;
            mergedItems.set(cid, pickNewerRecord(mergedItems.get(cid), { ...raw, contentId: cid, subjectId: resolveItemSubjectId(raw) }));
          }
        }
      }

      if (gotContentSource || mergedItems.size > 0) {
        const allCnt = Array.from(mergedItems.values());
        state.contentItems = allCnt
          .filter((it) => it && !isItemDeleted(it))
          .sort((a, b) => getItemSortTime(b) - getItemSortTime(a));
        state.archivedContent = allCnt
          .filter((it) => it && isItemDeleted(it))
          .sort((a, b) => String(b.deletedAt || b.updatedAt || '').localeCompare(String(a.deletedAt || a.updatedAt || '')));
        saveJsonCache(CONTENT_CACHE_KEY, state.contentItems);
        if (state.selectedSubjectId) {
          state.activeSubjectItems = getItemsForSubject(state.selectedSubjectId);
        }
      }

      // Auto-backfill ALL Admin subjects/chapters/content into RTDB (primary student live feed — 0 Firestore reads!)
      let backfillOkCount = 0;
      let backfillFailErr = '';
      if (isDevSync && (force || !_didAdminBackfill)) {
        _didAdminBackfill = true;
        const rtChMap = (rtCat.ok && rtCat.data && typeof rtCat.data.chapters === 'object') ? rtCat.data.chapters : {};
        const rtCntMap = (rtCnt.ok && rtCnt.data && typeof rtCnt.data === 'object') ? rtCnt.data : {};
        const backfillJobs = [];
        for (const s of allSubs) {
          if (!s || !s.subjectId || s.subjectId === 'egd') continue;
          const rtSubMap = (rtCat.ok && rtCat.data && typeof rtCat.data.subjects === 'object') ? rtCat.data.subjects : {};
          if (!rtSubMap[s.subjectId] || force) {
            backfillJobs.push(mirrorAdminToRtdb('subjects', s.subjectId, s));
          }
        }
        for (const c of allChs) {
          if (!c || !c.chapterId) continue;
          const cur = rtChMap[c.chapterId];
          if (!cur || getItemFreshnessTime(c) > getItemFreshnessTime(cur) || force) {
            backfillJobs.push(mirrorAdminToRtdb('subject_chapters', c.chapterId, c));
          }
        }
        for (const it of state.contentItems) {
          if (!it || !it.contentId) continue;
          const strictSid = resolveItemSubjectId(it);
          if (!strictSid || strictSid === 'uncategorized') continue;
          const cur = rtCntMap[it.contentId];
          if (!cur || getItemFreshnessTime(it) > getItemFreshnessTime(cur) || resolveItemSubjectId(cur) !== strictSid || force) {
            backfillJobs.push(mirrorAdminToRtdb('published_content', it.contentId, {
              ...it,
              subjectId: strictSid,
              subjectName: it.subjectName || getSubjectNameById(strictSid),
              isPublished: isItemPublished(it)
            }));
          }
        }
        if (backfillJobs.length) {
          const settled = await Promise.all(backfillJobs.slice(0, 80));
          for (const r of settled) {
            if (r && r.ok) backfillOkCount++;
            else if (r && !backfillFailErr) backfillFailErr = r.error || `HTTP ${r.status}`;
          }
        }
      }

      // Strictly only re-render catalog views — NEVER overwrite active QUIZ, PROFILE, or DEVELOPER screens
      if (state.view === 'SUBJECTS') renderSubjectsHome();
      else if (state.view === 'CHAPTERS') renderSubjectChapters();
      else if (state.view === 'CONTENT') renderChapterContent();
      else if (state.view === 'PYQ_SOLUTION') renderPyqSolutionView();
      if (force) {
        if (isDevSync && backfillFailErr) {
          toast(`⚠️ Student live sync failed: ${backfillFailErr}`);
        } else if (!rtCnt.ok && rtCnt.status !== 404 && rtCnt.status !== 0) {
          toast(`⚠️ Could not load live feed (RTDB HTTP ${rtCnt.status}). Re-login & check rules.`);
        } else if (isDevSync && backfillOkCount > 0) {
          toast(`✅ Pushed ${backfillOkCount} record(s) live to ALL students!`);
        } else {
          toast(`✅ Synced (${state.contentItems.length} items${isFs429CoolingDown() ? ' • RTDB Live' : ''})`);
        }
      }
    } catch (err) {
      console.error('[GTU Sync] Catalog/Content sync exception:', err);
      if (force) toast('Using cached offline catalog.');
    } finally {
      _contentSyncInFlight = false;
    }
  }

  function openSubjectsHomeScreen() {
    if (window.GTU_MATHS1_QUIZ && typeof window.GTU_MATHS1_QUIZ.stopBackgroundTasks === 'function') {
      window.GTU_MATHS1_QUIZ.stopBackgroundTasks();
    }
    state.view = 'SUBJECTS';
    state.selectedSubjectId = null;
    state.selectedChapterId = null;
    state.userClosedToEgd = false;
    const ov = ensureShell();
    ov.style.display = '';
    ov.classList.add('gtu-open');
    document.body.classList.add('gtu-subjects-open');
    document.body.style.overflow = 'hidden';
    updateEgdBackButtonVisibility();
    renderSubjectsHome();
    startBannerCarousel();
    ensureLiveContentSyncLoop();
    syncCatalogAndContent(false);
  }

  // ============================================================================
  // UNIFIED EGD SUBJECT HUB (NEW DARK UI + 100% LEGACY EGD DATA & TOOLS)
  // ============================================================================
  function getEgdQuestions() {
    return Array.isArray(window.EGD_DATA?.questions) ? window.EGD_DATA.questions : [];
  }
  function getEgdDrawings(chFilter = 'ALL') {
    const all = getEgdQuestions().filter((q) => Array.isArray(q.steps) && q.steps.length > 0);
    if (chFilter === 'ALL' || chFilter === '' || chFilter == null) return all;
    return all.filter((q) => Number(q.chapterId) === Number(chFilter));
  }
  function getEgdPyqs(unitFilter = 'ALL') {
    const all = Array.isArray(window.GTU_PYQ_BANK_2018_2026) ? window.GTU_PYQ_BANK_2018_2026 : [];
    if (unitFilter === 'ALL' || unitFilter === '' || unitFilter == null) return all;
    return all.filter((p) => Number(p.unit) === Number(unitFilter));
  }
  const PYQ_OFFICIAL_PDF_PATH = 'pyq/BE01000061_Professional_Chapter_Wise_PYQ.pdf';
  const PYQ_SOLUTION_CHAPTERS = [
    { chapterId: 1, title: 'Introduction to Engineering Graphics, Scales & Basic Drawing' },
    { chapterId: 2, title: 'Engineering Curves' },
    { chapterId: 3, title: 'Projections of Points and Lines' },
    { chapterId: 4, title: 'Projections of Planes' },
    { chapterId: 5, title: 'Projections and Sections of Solids' },
    { chapterId: 6, title: 'Orthographic Projections and Sectional Views' },
    { chapterId: 7, title: 'Computer Aided Drawing (AutoCAD)' }
  ];
  const PYQ_SESSION_ORDER = ['Winter 2024', 'Summer 2025', 'Winter 2025', 'Summer 2026'];
  let _pyqSolCache = null;
  let _pyqPendingDrawCb = null;

  function normPyqSession(s) {
    return String(s || '').trim().replace(/\s+/g, ' ').toUpperCase();
  }

  function getPyqSessionSortIndex(s) {
    const up = normPyqSession(s);
    const idx = PYQ_SESSION_ORDER.findIndex((x) => normPyqSession(x) === up);
    return idx >= 0 ? idx : 99;
  }

  function openPyqSourcePdf(pageNum) {
    const base = isAndroidApp()
      ? ('file:///android_asset/' + PYQ_OFFICIAL_PDF_PATH)
      : ('./' + PYQ_OFFICIAL_PDF_PATH);
    const target = pageNum ? `${base}#page=${Number(pageNum)}` : base;
    openExternalOrPdf(target, 'GTU BE01000061 Chapter-Wise PYQ Source PDF', { kindHint: 'pdf' });
  }

  function getPyqSolutionBank() {
    const rawBank = window.EGD_PYQ_ONLY_V520;
    const rawQs = Array.isArray(rawBank?.questions) ? rawBank.questions : [];
    const legacyArr = getEgdPyqs('ALL');
    const eng = window.EGD_PYQ_STEP_ENGINE_V521;
    const cacheSig = `${rawQs.length}:${legacyArr.length}:${eng ? eng.version : '0'}`;
    if (_pyqSolCache && _pyqSolCache.sig === cacheSig) return _pyqSolCache.items;

    const legacyById = new Map();
    legacyArr.forEach((p) => { if (p && p.id) legacyById.set(String(p.id), p); });

    const items = rawQs.map((q) => {
      const legacy = legacyById.get(String(q.legacyQuestionId || '')) || null;
      const ans = (legacy && legacy.ans && typeof legacy.ans === 'object') ? legacy.ans : null;
      const hasLegacyAns = Boolean(ans && Array.isArray(ans.steps) && ans.steps.length > 0);
      let stepCount = 0;
      let dimPrimitives = 0;
      let modelStatus = 'NOT_APPLICABLE';
      let validationNote = '';
      if (q.requiresDrawing && eng && typeof eng.getModel === 'function') {
        const m = eng.getModel(q.questionId);
        if (m) {
          stepCount = Array.isArray(m.steps) ? m.steps.length : 0;
          dimPrimitives = Number(m.dimensionAudit?.existingDimensionPrimitiveCount || 0);
          modelStatus = String(m.validationStatus || 'PASSED');
          validationNote = String(m.validationNote || '');
        } else {
          modelStatus = 'MISSING_MODEL';
          validationNote = 'Interactive drawing model unavailable for this question.';
        }
      }
      let answerStatus = 'VERIFIED';
      let reviewReason = '';
      if (!hasLegacyAns) {
        answerStatus = 'FACULTY_REVIEW_REQUIRED';
        reviewReason = 'Written step-by-step solution requires faculty verification.';
      } else if (q.requiresDrawing && modelStatus !== 'PASSED') {
        answerStatus = 'FACULTY_REVIEW_REQUIRED';
        reviewReason = validationNote || 'Verify geometry and dimensions against the original GTU PDF figure.';
      }
      return {
        ...q,
        sessionKey: normPyqSession(q.sourcePaper),
        sessionLabel: String(q.sourcePaper || '').trim() || 'UNSPECIFIED',
        legacyAnswer: ans,
        hasLegacyAnswer: hasLegacyAns,
        stepCount,
        dimPrimitives,
        modelStatus,
        answerStatus,
        reviewReason
      };
    });
    _pyqSolCache = { sig: cacheSig, items };
    return items;
  }

  function getPyqSolutionChapters() {
    const bank = getPyqSolutionBank();
    return PYQ_SOLUTION_CHAPTERS.map((ch) => {
      const qs = bank.filter((q) => Number(q.chapterId) === ch.chapterId);
      const sessionMap = new Map();
      qs.forEach((q) => {
        if (!sessionMap.has(q.sessionKey)) sessionMap.set(q.sessionKey, q.sessionLabel);
      });
      const sessions = [...sessionMap.entries()]
        .map(([key, label]) => {
          const sqs = qs.filter((x) => x.sessionKey === key);
          return {
            key,
            label,
            count: sqs.length,
            drawingCount: sqs.filter((x) => x.requiresDrawing).length,
            theoryCount: sqs.filter((x) => !x.requiresDrawing).length
          };
        })
        .sort((a, b) => getPyqSessionSortIndex(a.label) - getPyqSessionSortIndex(b.label));
      return {
        ...ch,
        count: qs.length,
        drawingCount: qs.filter((x) => x.requiresDrawing).length,
        theoryCount: qs.filter((x) => !x.requiresDrawing).length,
        verifiedCount: qs.filter((x) => x.answerStatus === 'VERIFIED').length,
        reviewCount: qs.filter((x) => x.answerStatus === 'FACULTY_REVIEW_REQUIRED').length,
        sessions
      };
    });
  }

  function getPyqStatusBadgeHtml(status) {
    if (status === 'CORRECTED_AND_REVERIFIED') {
      return `<span class="gtu-badge" style="background:rgba(56,189,248,0.18);color:#7DD3FC;border:1px solid rgba(56,189,248,0.45);">↻ CORRECTED &amp; REVERIFIED</span>`;
    }
    if (status === 'FACULTY_REVIEW_REQUIRED') {
      return `<span class="gtu-badge" style="background:rgba(245,158,11,0.18);color:#FCD34D;border:1px solid rgba(245,158,11,0.45);">⚠ FACULTY REVIEW REQUIRED</span>`;
    }
    return `<span class="gtu-badge gtu-free">✓ VERIFIED</span>`;
  }

  function mountPyqSolutionDrawingAuthorized(questionId, title) {
    const eng = window.EGD_PYQ_STEP_ENGINE_V521;
    if (!eng || typeof eng.mountQuestion !== 'function') {
      toast('PYQ interactive drawing engine v5.2.1 is still loading. Please try again.');
      return;
    }
    const q = eng.getQuestion ? eng.getQuestion(questionId) : null;
    if (!q || !q.requiresDrawing) {
      toast('This theory question does not have an interactive drawing sheet.');
      return;
    }
    state.egdReturnCtx = {
      view: 'PYQ_SOLUTION',
      subjectId: 'egd',
      pyqSolCh: state.pyqSolCh,
      pyqSolExam: state.pyqSolExam
    };
    hideOverlayForEgdTool();
    document.body.classList.add('gtu-egd-tool-active');
    const appView = document.getElementById('appView');
    if (appView) {
      appView.style.display = 'block';
      appView.style.visibility = 'visible';
      appView.style.opacity = '1';
    }
    let res = null;
    try {
      res = eng.mountQuestion(questionId, 1);
    } catch (err) {
      console.error('[PYQ SOLUTION] mountQuestion failed:', err);
      res = { ok: false, code: String(err && err.message || 'MOUNT_ERROR') };
    }
    if (!res || !res.ok) {
      toast('Could not open interactive drawing: ' + String(res?.code || 'UNAVAILABLE'));
      returnFromEgdTool();
      return;
    }
    const label = title || `${q.sourcePaper} • ${q.sourceExamQuestion}`;
    mountEgdToolBackBar(label, questionId, '← PYQ SOLUTION');
  }

  function launchPyqSolutionDrawing(questionId, title = '') {
    const qid = String(questionId || '').trim();
    if (!qid) return;
    const item = getPyqSolutionBank().find((x) => x.questionId === qid);
    if (!item || !item.requiresDrawing) {
      toast('No interactive drawing sheet applies to this theory question.');
      return;
    }
    const isDevApp = Boolean(window.AndroidAdminProBridge && typeof window.AndroidAdminProBridge.openAdminProDashboard === 'function');
    if (isDevApp || isVerifiedDeveloper()) {
      mountPyqSolutionDrawingAuthorized(qid, title);
      return;
    }
    if (window.AndroidProBridge && typeof window.AndroidProBridge.verifyOrPromptPro === 'function') {
      if (_pyqPendingDrawCb) {
        try { window.removeEventListener('egd-pro-interactive-authorized', _pyqPendingDrawCb); } catch (_) {}
      }
      _pyqPendingDrawCb = () => {
        _pyqPendingDrawCb = null;
        mountPyqSolutionDrawingAuthorized(qid, title);
      };
      window.addEventListener('egd-pro-interactive-authorized', _pyqPendingDrawCb, { once: true });
      window.AndroidProBridge.verifyOrPromptPro('PYQ', qid);
      return;
    }
    if (!hasProAccess()) {
      promptUpgrade('PYQ Interactive Drawing Sheet');
      return;
    }
    mountPyqSolutionDrawingAuthorized(qid, title);
  }

  function openPyqSolutionFolder(chNum = null, examKey = null) {
    document.body.classList.remove('gtu-egd-tool-active');
    document.getElementById('gtuEgdToolBackBar')?.remove();
    pauseBannerCarousel();
    if (window.GTU_MATHS1_QUIZ && typeof window.GTU_MATHS1_QUIZ.stopBackgroundTasks === 'function') {
      window.GTU_MATHS1_QUIZ.stopBackgroundTasks();
    }
    state.selectedSubjectId = 'egd';
    state.view = 'PYQ_SOLUTION';
    state.pyqSolCh = chNum == null ? null : Number(chNum);
    state.pyqSolExam = examKey ? normPyqSession(examKey) : null;
    if (!state.pyqSolCh) state.pyqSolExam = null;
    const ov = ensureShell();
    ov.style.display = '';
    ov.classList.add('gtu-open');
    document.body.classList.add('gtu-subjects-open');
    document.body.style.overflow = 'hidden';
    updateEgdBackButtonVisibility();
    renderPyqSolutionView();
    try { ov.scrollTop = 0; } catch (_) {}
  }

  function renderPyqSolutionCard(q, favMap) {
    const isFav = Boolean(favMap[q.questionId]);
    const ans = q.legacyAnswer || {};
    const dims = Array.isArray(q.givenDimensions) && q.givenDimensions.length ? q.givenDimensions : [];
    const ansSteps = Array.isArray(ans.steps) ? ans.steps : [];
    return `
      <div class="gtu-res-card" data-pyq-sol-card="${esc(q.questionId)}">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:nowrap;margin-bottom:8px;">
          <div style="display:flex;gap:5px;flex-wrap:wrap;flex:1;min-width:0;">
            <span class="gtu-badge gtu-code">${esc(q.sourcePaper)} • ${esc(q.sourceExamQuestion)}</span>
            <span class="gtu-badge gtu-pro">${esc(q.marks || '—')} Marks</span>
            <span class="gtu-badge" style="background:${q.requiresDrawing ? 'rgba(56,189,248,0.16);color:#BAE6FD;border:1px solid rgba(56,189,248,0.4)' : 'rgba(139,92,246,0.18);color:#DDD6FE;border:1px solid rgba(139,92,246,0.42)'};">${q.requiresDrawing ? 'DRAWING' : 'THEORY'}</span>
            ${q.sourcePdfPage ? `<span class="gtu-badge gtu-code">PDF p.${esc(q.sourcePdfPage)}</span>` : ''}
            ${getPyqStatusBadgeHtml(q.answerStatus)}
          </div>
          <button type="button" class="gtu-egd-star-btn ${isFav ? 'active' : ''}" style="flex-shrink:0;" data-egd-fav="${esc(q.questionId)}" data-fav-kind="PYQS" data-fav-title="${esc(q.questionText)}">${isFav ? '★' : '☆'}</button>
        </div>

        <div style="font-size:13.6px;font-weight:800;color:#F8FAFC;line-height:1.5;margin-bottom:6px;">${esc(q.questionText)}</div>
        <div style="font-size:10.5px;color:#94A3B8;font-family:monospace;margin-bottom:10px;">ID: ${esc(q.questionId)} • Ref: ${esc(q.legacyQuestionId || '—')}${q.requiresDrawing && q.diagramId ? ` • Diagram: ${esc(q.diagramId)}` : ''}</div>

        ${(dims.length || ans.given) ? `
          <div style="background:rgba(245,158,11,0.08);border-left:3px solid #F59E0B;border-radius:0 9px 9px 0;padding:8px 10px;margin-bottom:9px;">
            <div style="font-size:10.5px;font-weight:900;color:#FCD34D;text-transform:uppercase;margin-bottom:3px;">Given Data / Parameters</div>
            ${ans.given ? `<div style="font-size:12px;color:#E2E8F0;line-height:1.45;">${esc(ans.given)}</div>` : ''}
            ${dims.length ? `<div style="font-size:11px;color:#FDE68A;margin-top:${ans.given ? '4px' : '0'};font-family:monospace;">Extracted Dimensions: ${esc(dims.join(' • '))}</div>` : ''}
          </div>
        ` : ''}

        ${ansSteps.length ? `
          <div style="margin-bottom:9px;">
            <div style="font-size:10.5px;font-weight:900;color:#7DD3FC;text-transform:uppercase;margin-bottom:5px;">${q.requiresDrawing ? 'Step-by-Step Solution Procedure' : 'Written Exam Answer'}</div>
            <div style="display:flex;flex-direction:column;gap:5px;">
              ${ansSteps.map((st, idx) => `<div style="background:rgba(2,6,23,0.62);border:1px solid rgba(148,163,184,0.16);border-left:3px solid #38BDF8;border-radius:0 8px 8px 0;padding:6px 9px;font-size:12px;color:#E2E8F0;line-height:1.45;">${/^\d+\./.test(String(st).trim()) ? '' : `<strong>${idx + 1}.</strong> `}${esc(st)}</div>`).join('')}
            </div>
          </div>
        ` : `<div style="font-size:12px;color:#FCD34D;margin-bottom:9px;">Written answer pending faculty verification.</div>`}

        ${ans.result ? `
          <div style="background:rgba(16,185,129,0.12);border:1px solid rgba(16,185,129,0.42);border-radius:10px;padding:8px 10px;font-size:12px;font-weight:800;color:#6EE7B7;margin-bottom:9px;">✅ Required Answer: ${esc(ans.result)}</div>
        ` : ''}

        ${q.answerStatus === 'FACULTY_REVIEW_REQUIRED' && q.reviewReason ? `
          <div style="background:rgba(245,158,11,0.1);border:1px solid rgba(245,158,11,0.38);border-radius:10px;padding:7px 10px;font-size:11.2px;color:#FDE68A;line-height:1.4;margin-bottom:9px;">⚠ ${esc(q.reviewReason)}</div>
        ` : ''}

        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${q.requiresDrawing ? `<button type="button" class="gtu-mini-btn primary" style="flex:1;padding:9px 12px;font-size:12.2px;" data-launch-pyq-sol="${esc(q.questionId)}" data-pyq-sol-title="${esc(q.sourcePaper + ' • ' + q.sourceExamQuestion)}">▶ Open Interactive Drawing Sheet (${esc(q.stepCount)} Steps)</button>` : ''}
          ${q.sourcePdfPage ? `<button type="button" class="gtu-mini-btn" style="padding:9px 12px;font-size:12px;border-color:rgba(148,163,184,0.4);" data-open-pyq-pdf-page="${esc(q.sourcePdfPage)}">📄 PDF p.${esc(q.sourcePdfPage)}</button>` : ''}
        </div>
      </div>
    `;
  }

  function renderPyqSolutionView() {
    const ov = ensureShell();
    const bank = getPyqSolutionBank();
    const chList = getPyqSolutionChapters();
    const favMap = getEgdFavMap();
    const curCh = state.pyqSolCh ? chList.find((c) => c.chapterId === Number(state.pyqSolCh)) : null;
    const curExam = (curCh && state.pyqSolExam) ? curCh.sessions.find((s) => s.key === normPyqSession(state.pyqSolExam)) : null;
    const kw = (state.pyqSolSearch || '').trim().toLowerCase();

    let backLabel = '← EGD';
    let topBadge = 'BE01000061';
    let headerHtml = '';
    let bodyHtml = '';

    if (!curCh) {
      const totalDraw = bank.filter((q) => q.requiresDrawing).length;
      const totalTheory = bank.filter((q) => !q.requiresDrawing).length;
      const totalVerified = bank.filter((q) => q.answerStatus === 'VERIFIED').length;
      const totalReview = bank.filter((q) => q.answerStatus === 'FACULTY_REVIEW_REQUIRED').length;
      headerHtml = `
        <div class="gtu-banner" style="background:linear-gradient(135deg,#0B1426 0%,#0E2A4F 62%,#0284C744 100%);border-color:rgba(56,189,248,0.45);">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <div style="min-width:0;flex:1;">
              <div class="gtu-badge gtu-code" style="margin-bottom:6px;background:rgba(56,189,248,0.16);border-color:rgba(56,189,248,0.42);color:#BAE6FD;">OFFICIAL GTU PYQ FOLDER • BE01000061</div>
              <div style="font-size:19.5px;font-weight:900;color:#F8FAFC;">📂 PYQ SOLUTION</div>
              <div style="font-size:12px;color:#CBD5E1;margin-top:4px;line-height:1.45;">7 Chapters • ${bank.length} Official PYQs (${totalDraw} Interactive Drawings, ${totalTheory} Theory) • Winter 2024 – Summer 2026</div>
            </div>
            <button type="button" class="gtu-egd-purple-btn" id="gtuOpenPyqSourcePdfBtn">📄 Source PYQ PDF</button>
          </div>
        </div>
        <div style="background:rgba(15,23,42,0.82);border:1px solid rgba(56,189,248,0.28);border-radius:12px;padding:10px 12px;font-size:11.5px;color:#CBD5E1;line-height:1.45;margin-bottom:12px;">
          <strong style="color:#7DD3FC;">Syllabus Code Verified:</strong> Official GTU syllabus PDF confirms <strong style="color:#F8FAFC;">BE01000061</strong> (w.e.f. 2024-25; legacy alias <code>BE01R00061</code> preserved for compatibility). Status: <strong style="color:#6EE7B7;">${totalVerified} Verified</strong> • <strong style="color:#FCD34D;">${totalReview} Faculty Review Required</strong>.
        </div>
        <div style="position:relative;margin-bottom:12px;">
          <span style="position:absolute;left:13px;top:12px;font-size:14px;">🔍</span>
          <input type="text" class="gtu-search" id="gtuPyqSolSearchInp" value="${esc(state.pyqSolSearch)}" placeholder="Search all 96 PYQs by topic, exam session, Q number..." />
        </div>
      `;
      if (kw) {
        const hits = bank.filter((q) => [q.questionText, q.sourcePaper, q.sourceExamQuestion, q.questionId, q.legacyQuestionId, q.chapterTitle].join(' ').toLowerCase().includes(kw));
        bodyHtml = `<div style="font-size:11.5px;color:#94A3B8;font-weight:700;margin-bottom:8px;">Showing ${hits.length} of ${bank.length} matching PYQs</div>`
          + (hits.map((q) => renderPyqSolutionCard(q, favMap)).join('') || `<div class="gtu-res-card" style="text-align:center;color:#94A3B8;padding:28px;">No PYQs matched "${esc(state.pyqSolSearch)}".</div>`);
      } else {
        bodyHtml = chList.map((ch) => `
          <div class="gtu-ch-row" style="--sub-accent:#38BDF8;" data-pyq-sol-ch="${ch.chapterId}">
            <div style="min-width:0;flex:1;">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px;">
                <span class="gtu-badge gtu-code">CHAPTER ${ch.chapterId}</span>
                <span class="gtu-badge gtu-free">${ch.count} PYQs</span>
                <span style="font-size:11px;color:#94A3B8;font-weight:700;">${ch.drawingCount} drawing • ${ch.theoryCount} theory</span>
              </div>
              <div style="font-size:14px;font-weight:800;color:#F8FAFC;line-height:1.35;">${esc(ch.title)}</div>
              <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:6px;">
                ${ch.sessions.map((s) => `<span class="gtu-badge" style="font-size:9.5px;background:rgba(14,165,233,0.14);color:#BAE6FD;border:1px solid rgba(56,189,248,0.28);">${esc(s.key)} (${s.count})</span>`).join('')}
              </div>
            </div>
            <span class="gtu-egd-ch-play" aria-hidden="true">▶</span>
          </div>
        `).join('');
      }
    } else if (!curExam) {
      backLabel = '← PYQ SOLUTION';
      topBadge = `CHAPTER ${curCh.chapterId}`;
      headerHtml = `
        <div class="gtu-banner" style="background:linear-gradient(135deg,#0B1426 0%,#0E2A4F 62%,#0284C744 100%);border-color:rgba(56,189,248,0.45);">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <div style="min-width:0;flex:1;">
              <div class="gtu-badge gtu-code" style="margin-bottom:6px;">PYQ SOLUTION • CHAPTER ${curCh.chapterId}</div>
              <div style="font-size:18px;font-weight:900;color:#F8FAFC;line-height:1.3;">${esc(curCh.title)}</div>
              <div style="font-size:12px;color:#CBD5E1;margin-top:4px;">${curCh.count} Official PYQs • ${curCh.drawingCount} Drawing • ${curCh.theoryCount} Theory • ${curCh.sessions.length} Exam Folder${curCh.sessions.length === 1 ? '' : 's'}</div>
            </div>
            <button type="button" class="gtu-egd-purple-btn" id="gtuOpenPyqSourcePdfBtn">📄 Source PDF</button>
          </div>
        </div>
        <div style="font-size:11.5px;font-weight:800;color:#7DD3FC;text-transform:uppercase;letter-spacing:0.4px;margin-bottom:8px;">Exam-Wise Folders (Non-Empty Only)</div>
      `;
      bodyHtml = curCh.sessions.map((s) => `
        <div class="gtu-ch-row" style="--sub-accent:#38BDF8;" data-pyq-sol-exam="${esc(s.key)}">
          <div style="min-width:0;flex:1;">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px;">
              <span class="gtu-badge gtu-pro">${esc(s.key)}</span>
              <span class="gtu-badge gtu-free">${s.count} Question${s.count === 1 ? '' : 's'}</span>
            </div>
            <div style="font-size:14px;font-weight:800;color:#F8FAFC;">${esc(s.label)} Examination</div>
            <div style="font-size:11.5px;color:#94A3B8;margin-top:2px;">${s.drawingCount} Interactive Drawing • ${s.theoryCount} Theory Written Answer</div>
          </div>
          <span class="gtu-egd-ch-play" aria-hidden="true">▶</span>
        </div>
      `).join('');
    } else {
      backLabel = `← CH ${curCh.chapterId}`;
      topBadge = curExam.key;
      const list = bank.filter((q) => Number(q.chapterId) === curCh.chapterId && q.sessionKey === curExam.key);
      const filtered = kw ? list.filter((q) => [q.questionText, q.sourceExamQuestion, q.questionId, q.legacyQuestionId].join(' ').toLowerCase().includes(kw)) : list;
      headerHtml = `
        <div class="gtu-banner" style="background:linear-gradient(135deg,#0B1426 0%,#0E2A4F 62%,#0284C744 100%);border-color:rgba(56,189,248,0.45);">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <div style="min-width:0;flex:1;">
              <div class="gtu-badge gtu-code" style="margin-bottom:6px;">PYQ SOLUTION • CH ${curCh.chapterId} • ${esc(curExam.key)}</div>
              <div style="font-size:17.5px;font-weight:900;color:#F8FAFC;line-height:1.3;">${esc(curExam.label)} — ${esc(curCh.title)}</div>
              <div style="font-size:12px;color:#CBD5E1;margin-top:4px;">${curExam.count} Official PYQ${curExam.count === 1 ? '' : 's'} • ${curExam.drawingCount} Drawing • ${curExam.theoryCount} Theory</div>
            </div>
            <button type="button" class="gtu-egd-purple-btn" id="gtuOpenPyqSourcePdfBtn">📄 Source PDF</button>
          </div>
        </div>
        <div style="position:relative;margin-bottom:12px;">
          <span style="position:absolute;left:13px;top:12px;font-size:14px;">🔍</span>
          <input type="text" class="gtu-search" id="gtuPyqSolSearchInp" value="${esc(state.pyqSolSearch)}" placeholder="Filter questions in ${esc(curExam.label)}..." />
        </div>
      `;
      bodyHtml = filtered.map((q) => renderPyqSolutionCard(q, favMap)).join('')
        || `<div class="gtu-res-card" style="text-align:center;color:#94A3B8;padding:28px;">No questions matched your filter.</div>`;
    }

    const bNav = window.GTU_ADMIN_MONETIZATION ? window.GTU_ADMIN_MONETIZATION.renderBottomNav('egd') : '';
    ov.innerHTML = `
      <div class="gtu-shell" style="padding-bottom:122px;">
        <div class="gtu-topbar">
          <button type="button" class="gtu-back-pill" id="gtuPyqSolBackBtn">${esc(backLabel)}</button>
          <span class="gtu-badge gtu-code">${esc(topBadge)}</span>
        </div>
        ${headerHtml}
        ${bodyHtml}
      </div>
      ${bNav}
    `;
    if (window.GTU_ADMIN_MONETIZATION) window.GTU_ADMIN_MONETIZATION.bindBottomNav(ov);

    ov.querySelector('#gtuPyqSolBackBtn').onclick = () => {
      state.pyqSolSearch = '';
      if (curExam) openPyqSolutionFolder(curCh.chapterId, null);
      else if (curCh) openPyqSolutionFolder(null, null);
      else openEgdWorkspace();
    };
    ov.querySelector('#gtuOpenPyqSourcePdfBtn')?.addEventListener('click', () => openPyqSourcePdf());
    ov.querySelectorAll('[data-pyq-sol-ch]').forEach((el) => {
      el.onclick = () => { state.pyqSolSearch = ''; openPyqSolutionFolder(Number(el.dataset.pyqSolCh), null); };
    });
    ov.querySelectorAll('[data-pyq-sol-exam]').forEach((el) => {
      el.onclick = () => { state.pyqSolSearch = ''; openPyqSolutionFolder(curCh.chapterId, el.dataset.pyqSolExam); };
    });
    ov.querySelectorAll('[data-launch-pyq-sol]').forEach((b) => {
      b.onclick = () => launchPyqSolutionDrawing(b.dataset.launchPyqSol, b.dataset.pyqSolTitle || '');
    });
    ov.querySelectorAll('[data-open-pyq-pdf-page]').forEach((b) => {
      b.onclick = () => openPyqSourcePdf(Number(b.dataset.openPyqPdfPage));
    });
    ov.querySelectorAll('[data-egd-fav]').forEach((b) => {
      b.onclick = (e) => { e.stopPropagation(); toggleEgdFav(b.dataset.egdFav, { kind: b.dataset.favKind, title: b.dataset.favTitle }); };
    });
    const inp = ov.querySelector('#gtuPyqSolSearchInp');
    if (inp) {
      inp.oninput = () => {
        const pos = inp.selectionStart;
        state.pyqSolSearch = inp.value;
        renderPyqSolutionView();
        const el = document.getElementById('gtuPyqSolSearchInp');
        if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (_) {} }
      };
    }
  }

  function getEgdChaptersData() {
    return Array.isArray(window.EGD_DATA?.chapters) ? window.EGD_DATA.chapters : [];
  }
  function getEgdAuthUid() {
    try {
      return String(window.STATE?.user?.uid || window.firebase?.auth?.()?.currentUser?.uid || '').trim();
    } catch (_) { return ''; }
  }
  function getEgdFirestore() {
    try {
      if (typeof window.firebase === 'undefined' || typeof window.firebase.firestore !== 'function') return null;
      return window.firebase.firestore();
    } catch (_) { return null; }
  }
  function safeFsDocId(id) {
    return String(id || '').trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || 'item';
  }
  function getEgdFavMap() {
    const out = {};
    try {
      const raw = JSON.parse(localStorage.getItem('egd_favorites') || '{}');
      if (Array.isArray(raw)) raw.forEach((k) => { if (k) out[String(k)] = true; });
      else if (raw && typeof raw === 'object') Object.keys(raw).forEach((k) => { if (raw[k]) out[k] = true; });
    } catch (_) {}
    const stFav = window.STATE?.favorites;
    if (Array.isArray(stFav)) stFav.forEach((k) => { if (k) out[String(k)] = true; });
    else if (stFav && typeof stFav === 'object') Object.keys(stFav).forEach((k) => { if (stFav[k]) out[k] = true; });
    return out;
  }
  function getEgdSolvedMap() {
    const out = {};
    try {
      const raw = JSON.parse(localStorage.getItem('egd_completed') || '{}');
      if (raw && typeof raw === 'object') Object.keys(raw).forEach((k) => { if (raw[k]) out[k] = true; });
    } catch (_) {}
    const stComp = window.STATE?.completed;
    if (stComp && typeof stComp === 'object') Object.keys(stComp).forEach((k) => { if (stComp[k]) out[k] = true; });
    return out;
  }
  function getEgdFavCount() {
    return Object.keys(getEgdFavMap()).length;
  }
  function getEgdSolvedCount() {
    const solved = getEgdSolvedMap();
    const qs = getEgdDrawings('ALL');
    if (qs.length === 0) return Object.keys(solved).length;
    return qs.filter((q) => solved[q.questionId]).length;
  }
  function persistEgdFavLocal(favMap) {
    try { localStorage.setItem('egd_favorites', JSON.stringify(favMap)); } catch (_) {}
    if (window.STATE) {
      if (Array.isArray(window.STATE.favorites)) {
        window.STATE.favorites = Object.keys(favMap).filter((k) => favMap[k]);
      } else {
        window.STATE.favorites = { ...favMap };
      }
    }
    try { if (typeof window.saveState === 'function') window.saveState(); } catch (_) {}
  }
  function persistEgdSolvedLocal(solvedMap) {
    try { localStorage.setItem('egd_completed', JSON.stringify(solvedMap)); } catch (_) {}
    if (window.STATE) window.STATE.completed = { ...solvedMap };
    try { if (typeof window.saveState === 'function') window.saveState(); } catch (_) {}
  }
  async function toggleEgdFav(itemId, meta = {}) {
    const id = String(itemId || '').trim();
    if (!id) return false;
    const favMap = getEgdFavMap();
    const next = !favMap[id];
    if (next) favMap[id] = true;
    else delete favMap[id];
    persistEgdFavLocal(favMap);
    toast(next ? '★ Saved to Favourites' : 'Removed from Favourites');
    const uid = getEgdAuthUid();
    const db = getEgdFirestore();
    if (uid && db) {
      try {
        const ref = db.collection('users').doc(uid).collection('egdFavourites').doc(safeFsDocId(id));
        if (next) await ref.set({ itemId: id, kind: String(meta.kind || 'DRAWINGS'), title: String(meta.title || '').slice(0, 160), updatedAt: Date.now() }, { merge: true });
        else await ref.delete();
      } catch (_) {}
    }
    refreshActiveCatalogView();
    return next;
  }
  async function toggleEgdSolved(itemId, meta = {}) {
    const id = String(itemId || '').trim();
    if (!id) return false;
    const solvedMap = getEgdSolvedMap();
    const next = !solvedMap[id];
    if (next) solvedMap[id] = true;
    else delete solvedMap[id];
    persistEgdSolvedLocal(solvedMap);
    toast(next ? '✅ Marked as Solved' : 'Marked as Unsolved');
    const uid = getEgdAuthUid();
    const db = getEgdFirestore();
    if (uid && db) {
      try {
        await db.collection('users').doc(uid).collection('egdProgress').doc(safeFsDocId(id)).set({
          itemId: id,
          chapterId: Number(meta.chapterId || 0) || 0,
          solved: next,
          updatedAt: Date.now()
        }, { merge: true });
      } catch (_) {}
    }
    refreshActiveCatalogView();
    return next;
  }
  async function syncEgdUserProgressFromFirestore() {
    const uid = getEgdAuthUid();
    if (!uid || state.egdSyncLoadedUid === uid) return;
    const db = getEgdFirestore();
    if (!db) return;
    state.egdSyncLoadedUid = uid;
    try {
      const [favSnap, progSnap, legacyProgSnap] = await Promise.all([
        db.collection('users').doc(uid).collection('egdFavourites').get().catch(() => null),
        db.collection('users').doc(uid).collection('egdProgress').get().catch(() => null),
        db.collection('users').doc(uid).collection('progress').get().catch(() => null)
      ]);
      const favMap = getEgdFavMap();
      let favChanged = false;
      if (favSnap && !favSnap.empty) {
        favSnap.forEach((doc) => {
          const d = doc.data() || {};
          const k = String(d.itemId || doc.id || '').trim();
          if (k && !favMap[k]) { favMap[k] = true; favChanged = true; }
        });
      }
      if (favChanged) persistEgdFavLocal(favMap);

      const solvedMap = getEgdSolvedMap();
      let progChanged = false;
      if (progSnap && !progSnap.empty) {
        progSnap.forEach((doc) => {
          const d = doc.data() || {};
          const k = String(d.itemId || doc.id || '').trim();
          if (k && d.solved === true && !solvedMap[k]) { solvedMap[k] = true; progChanged = true; }
        });
      }
      if (legacyProgSnap && !legacyProgSnap.empty) {
        legacyProgSnap.forEach((doc) => {
          const d = doc.data() || {};
          const k = String(d.activityId || doc.id || '').trim();
          if (k && (d.completed === true || d.solved === true) && !solvedMap[k]) { solvedMap[k] = true; progChanged = true; }
        });
      }
      if (progChanged) persistEgdSolvedLocal(solvedMap);
      if ((favChanged || progChanged) && state.selectedSubjectId === 'egd') refreshActiveCatalogView();
    } catch (_) {}
  }

  function getEgdYearRangeLabel(pyqs) {
    const yrs = [...new Set(pyqs.map((p) => Number(p.year)).filter((n) => n >= 2000 && n <= 2030))].sort((a, b) => a - b);
    if (!yrs.length) return '2024–2026';
    return yrs.length === 1 ? String(yrs[0]) : `${yrs[0]}–${yrs[yrs.length - 1]}`;
  }

  function hideOverlayForEgdTool() {
    state.view = 'HIDDEN';
    state.autoOpenedOnce = true;
    state.userClosedToEgd = true;
    pauseBannerCarousel();
    if (window.GTU_MATHS1_QUIZ && typeof window.GTU_MATHS1_QUIZ.stopBackgroundTasks === 'function') {
      window.GTU_MATHS1_QUIZ.stopBackgroundTasks();
    }
    ['gtuSubjectModal', 'gtuChapterModal', 'gtuContentModal', 'gtuOfficialReceiptModal', 'gtuPyqAnswerModal', 'gtuEgdSyllabusModal'].forEach(closeModal);
    const ov = document.getElementById('gtuSubjectsOverlay');
    if (ov) {
      ov.style.display = '';
      ov.classList.remove('gtu-open');
    }
    document.body.classList.remove('gtu-subjects-open');
    document.body.style.overflow = '';
    document.documentElement.style.overflow = '';
    const appView = document.getElementById('appView');
    if (appView) {
      appView.style.display = '';
      appView.style.visibility = 'visible';
      appView.style.opacity = '1';
    }
  }

  function returnFromEgdTool() {
    if (window.EGD_INTERACTIVE_SHEET_V408 && typeof window.EGD_INTERACTIVE_SHEET_V408.cleanupActiveSheet === 'function') {
      try { window.EGD_INTERACTIVE_SHEET_V408.cleanupActiveSheet(); } catch (_) {}
    }
    document.body.classList.remove('gtu-egd-tool-active');
    document.getElementById('gtuEgdToolBackBar')?.remove();
    document.getElementById('egdwSheetBackBar')?.remove();
    const ctx = state.egdReturnCtx;
    state.egdReturnCtx = null;
    if (ctx && ctx.view === 'PYQ_SOLUTION') {
      openPyqSolutionFolder(ctx.pyqSolCh ?? null, ctx.pyqSolExam ?? null);
      return;
    }
    if (ctx && ctx.view === 'CONTENT' && ctx.chapterId) {
      state.egdChTab = ctx.egdChTab || 'all';
      openChapter('egd', ctx.chapterId);
      return;
    }
    state.egdFilterPill = ctx?.egdFilterPill || 'chapters';
    openEgdWorkspace();
  }

  function mountEgdToolBackBar(title, id, backLabel) {
    setTimeout(() => {
      document.getElementById('gtuEgdToolBackBar')?.remove();
      document.getElementById('egdwSheetBackBar')?.remove();
      const bar = document.createElement('div');
      bar.id = 'gtuEgdToolBackBar';
      bar.innerHTML = `
        <button type="button" class="gtu-back-pill" id="gtuEgdToolReturnBtn">${esc(backLabel)}</button>
        <div style="font-size:12px;font-weight:800;color:#7DD3FC;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:58%;">${esc(title || id)}</div>
        <button type="button" class="gtu-egd-star-btn ${getEgdFavMap()[id] ? 'active' : ''}" id="gtuEgdToolFavBtn">${getEgdFavMap()[id] ? '★ Saved' : '☆ Save'}</button>
      `;
      document.body.insertBefore(bar, document.body.firstChild);
      bar.querySelector('#gtuEgdToolReturnBtn').onclick = returnFromEgdTool;
      bar.querySelector('#gtuEgdToolFavBtn').onclick = async () => {
        const saved = await toggleEgdFav(id, { kind: 'DRAWINGS', title: title || id });
        const fb = document.getElementById('gtuEgdToolFavBtn');
        if (fb) {
          fb.classList.toggle('active', saved);
          fb.textContent = saved ? '★ Saved' : '☆ Save';
        }
      };
      const sheetBack = document.getElementById('egds408-back');
      if (sheetBack) sheetBack.onclick = returnFromEgdTool;
      try { window.scrollTo(0, 0); } catch (_) {}
    }, 45);
  }

  const CANONICAL_SHEET_ID_RE = /^(CH[1-7]-(Q\d+|P\d+)|SHEET_CH[1-7]_Q\d{3}|BC-P[12]|SH1-Q[1-4])$/i;
  function isValidPdfResource(url, mimeType, category) {
    const u = String(url || '').trim();
    if (!u) return false;
    if (/youtu\.be|youtube\.com/i.test(u)) return false;
    const clean = u.split('?')[0].split('#')[0].toLowerCase();
    if (/\.(png|jpe?g|webp|gif|mp4|webm|mov|zip)$/i.test(clean)) return false;
    if (/^data:image\/|^data:video\//i.test(u)) return false;
    const mime = String(mimeType || '').trim().toLowerCase();
    if (mime === 'application/pdf' || /^data:application\/pdf/i.test(u)) return true;
    if (clean.endsWith('.pdf')) return true;
    if (u.includes('res.cloudinary.com') && u.includes('/raw/upload/')) return true;
    if (String(category || '').toUpperCase() === 'PDF') return true;
    return false;
  }
  function resolveVerifiedInteractiveSheetId(item) {
    if (!item || typeof item !== 'object') return '';
    const explicitIds = [item.interactiveSheetId, item.diagramId, item.cadId, item.sheetId, item.canonicalQuestionId, item.modelId];
    for (const raw of explicitIds) {
      const id = String(raw || '').trim().toUpperCase();
      if (!id || !CANONICAL_SHEET_ID_RE.test(id)) continue;
      if (hasVerifiedCadModel(id)) return id;
    }
    return '';
  }
  function hasValidInteractiveStepsData(item) {
    if (!item || typeof item !== 'object') return false;
    if (Array.isArray(item.interactiveSteps) && item.interactiveSteps.length > 0 && item.interactiveSteps.every((s) => s && typeof s === 'object')) return true;
    if (item.customStudioModel && Array.isArray(item.customStudioModel.steps) && item.customStudioModel.steps.length > 0) return true;
    return false;
  }
  function classifyContentItem(item) {
    item = item || {};
    const cat = String(item.category || '').toUpperCase();
    const rawUrl = String(item.pdfUrl || item.fileUrl || item.attachmentUrl || '').trim();
    const hasValidPdf = isValidPdfResource(rawUrl, item.mimeType, cat);
    const isYt = Boolean(rawUrl && /youtu\.be|youtube\.com/i.test(rawUrl));
    const isImg = Boolean(rawUrl && !isYt && !hasValidPdf && (/^data:image\//i.test(rawUrl) || /\.(png|jpe?g|webp|gif)(\?|$)/i.test(rawUrl) || (rawUrl.includes('res.cloudinary.com') && rawUrl.includes('/image/upload/')) || cat === 'IMAGE'));
    const validSheetId = resolveVerifiedInteractiveSheetId(item);
    const hasSteps = hasValidInteractiveStepsData(item);
    const hasValidInteractiveSheet = Boolean(validSheetId || hasSteps);
    let contentType = 'CONTENT';
    if (hasValidPdf && hasValidInteractiveSheet) contentType = 'PDF_AND_INTERACTIVE';
    else if (hasValidPdf) contentType = 'PDF';
    else if (hasValidInteractiveSheet) contentType = 'INTERACTIVE_SHEET';
    else if (isYt || cat === 'VIDEO') contentType = 'VIDEO';
    else if (isImg || cat === 'IMAGE') contentType = 'IMAGE';
    return {
      contentType,
      pdfUrl: hasValidPdf ? rawUrl : '',
      fileUrl: rawUrl,
      mimeType: hasValidPdf ? 'application/pdf' : String(item.mimeType || '').trim(),
      interactiveSheetId: validSheetId || null,
      hasValidPdf,
      hasValidInteractiveSheet,
      isYoutube: isYt,
      isImage: isImg
    };
  }
  window.egdClassifyContentItem = classifyContentItem;

  function downloadFileDirect(rawUrl, title = 'Document') {
    const url = String(rawUrl || '').trim();
    if (!url) { toast('No PDF file link available.'); return; }
    const fileName = (String(title || 'Document').replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 60) || 'Document') + (/\.pdf$/i.test(title) ? '' : '.pdf');
    try {
      if (window.AndroidFileBridge && typeof window.AndroidFileBridge.saveAndOpenFile === 'function' && url.startsWith('data:')) {
        window.AndroidFileBridge.saveAndOpenFile(url, fileName, 'application/pdf', false);
        toast('Saved ' + fileName + ' offline!');
        return;
      }
      if (window.AndroidFileBridge && typeof window.AndroidFileBridge.openDocumentWithTitle === 'function' && /^https?:\/\//i.test(url)) {
        window.AndroidFileBridge.openDocumentWithTitle(url, String(title || 'Document'));
        toast('Opening PDF for offline save...');
        return;
      }
    } catch (_) {}
    try {
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast('Downloading ' + fileName + '...');
    } catch (_) {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }

  function hasVerifiedCadModel(id) {
    const clean = String(id || '').trim();
    if (!clean) return false;
    try {
      if (window.EGD_BASIC_CONCEPTS_V405 && typeof window.EGD_BASIC_CONCEPTS_V405.getModel === 'function' && window.EGD_BASIC_CONCEPTS_V405.getModel(clean)) return true;
      if (window.EGD_VERIFIED_DIAGRAMS_V400 && typeof window.EGD_VERIFIED_DIAGRAMS_V400.getModel === 'function' && window.EGD_VERIFIED_DIAGRAMS_V400.getModel(clean)) return true;
      if (window.EGD_PYQ_DIAGRAMS_V414 && ((typeof window.EGD_PYQ_DIAGRAMS_V414.getModel === 'function' && window.EGD_PYQ_DIAGRAMS_V414.getModel(clean)) || (window.EGD_PYQ_DIAGRAMS_V414.MODELS && window.EGD_PYQ_DIAGRAMS_V414.MODELS[clean]))) return true;
    } catch (_) {}
    return false;
  }

  function launchEgdDrawing(qid, title = '') {
    const id = String(qid || '').trim();
    if (!id) return;
    state.egdReturnCtx = {
      view: state.view,
      subjectId: 'egd',
      chapterId: state.selectedChapterId,
      egdFilterPill: state.egdFilterPill,
      egdChTab: state.egdChTab
    };
    const backLabel = state.view === 'CONTENT' && state.selectedChapterId
      ? `← Back to CH ${state.chapters.find((c) => c.chapterId === state.selectedChapterId)?.chapterNumber || ''}`
      : '← Back to EGD';
    hideOverlayForEgdTool();
    document.body.classList.add('gtu-egd-tool-active');
    const appView = document.getElementById('appView');
    if (appView) {
      appView.style.display = 'block';
      appView.style.visibility = 'visible';
      appView.style.opacity = '1';
    }

    const pyqHit = getEgdPyqs('ALL').find((p) => p && (p.sheetId === id || p.id === id || (p.ans && p.ans.cadId === id)));
    const prevVp = document.getElementById('egds408-viewport');
    const prevTitle = document.getElementById('egds408-title')?.textContent || '';
    if (prevVp) prevVp.setAttribute('data-gtu-prev-vp', '1');
    let opened = false;
    let blockedByProGate = false;
    if (typeof window.openWorkspace === 'function') {
      try {
        window.openWorkspace(id, 1);
        const curVp = document.getElementById('egds408-viewport');
        const curTitle = document.getElementById('egds408-title')?.textContent || '';
        const proModalOpen = Boolean(document.querySelector('[id*="proGate"],[id*="ProGate"],[id*="ProPolicy"],.egd-pro-modal-backdrop,#egd460StyledModal'));
        if (proModalOpen && (!curVp || curVp.getAttribute('data-gtu-prev-vp') === '1') && curTitle === prevTitle) {
          blockedByProGate = true;
        } else if (curVp && (curVp.getAttribute('data-gtu-prev-vp') !== '1' || curTitle !== prevTitle || !prevVp)) {
          opened = true;
        } else if (document.getElementById('photo4InteractiveSheet') && !prevVp) {
          opened = true;
        }
      } catch (err) {
        console.warn('[GTU EGD] openWorkspace error:', err);
      }
    }
    if (prevVp) prevVp.removeAttribute('data-gtu-prev-vp');
    if (blockedByProGate) {
      // Keep the Pro protection modal cleanly visible over the current EGD page (do not mount mismatched back bar or bypass Pro gate).
      returnFromEgdTool();
      return;
    }
    if (!opened && pyqHit && window.egdInteractiveSheet && typeof window.egdInteractiveSheet.openForQuestion === 'function') {
      try {
        const _pyqOpenRes = window.egdInteractiveSheet.openForQuestion({
          id: pyqHit.sheetId || pyqHit.id,
          diagramId: pyqHit.sheetId || '',
          questionId: pyqHit.sheetId || pyqHit.id,
          chapterId: pyqHit.unit || 1,
          title: title || `${pyqHit.session} • ${pyqHit.qCode}`,
          questionText: pyqHit.text || '',
          statement: pyqHit.text || ''
        });
        opened = Boolean(_pyqOpenRes && _pyqOpenRes.ok !== false);
      } catch (err) {
        console.warn('[GTU EGD] PYQ fallback interactive sheet error:', err);
      }
    }
    if (!opened) {
      toast('Could not open interactive drawing: ' + id);
      returnFromEgdTool();
      return;
    }
    mountEgdToolBackBar(title || (pyqHit ? `${pyqHit.session} • ${pyqHit.qCode}` : id), id, backLabel);
  }

  function launchEgdCloudDrawing(item) {
    if (!item || typeof item !== 'object') return;
    const cls = classifyContentItem(item);
    if (!cls.hasValidInteractiveSheet) {
      if (cls.hasValidPdf && cls.pdfUrl) {
        openExternalOrPdf(cls.pdfUrl, item.title || 'PDF Document', { kindHint: 'pdf' });
        return;
      }
      toast('No valid interactive sheet is attached to this item.');
      return;
    }
    const explicitCad = String(cls.interactiveSheetId || item.interactiveSheetId || item.diagramId || item.cadId || item.sheetId || item.modelId || item.canonicalQuestionId || '').trim().toUpperCase();
    if (explicitCad && hasVerifiedCadModel(explicitCad)) {
      launchEgdDrawing(explicitCad, item.title || explicitCad);
      return;
    }
    if (window.egdInteractiveSheet && typeof window.egdInteractiveSheet.openForQuestion === 'function') {
      state.egdReturnCtx = {
        view: state.view,
        subjectId: 'egd',
        chapterId: state.selectedChapterId,
        egdFilterPill: state.egdFilterPill,
        egdChTab: state.egdChTab
      };
      const backLabel = state.view === 'CONTENT' && state.selectedChapterId
        ? `← Back to CH ${state.chapters.find((c) => c.chapterId === state.selectedChapterId)?.chapterNumber || ''}`
        : '← Back to EGD';
      hideOverlayForEgdTool();
      document.body.classList.add('gtu-egd-tool-active');
      const ok = window.egdInteractiveSheet.openForQuestion({
        id: item.contentId || item.id || 'GTU_Q',
        contentId: item.contentId || item.id || 'GTU_Q',
        interactiveSheetId: cls.interactiveSheetId || '',
        diagramId: cls.interactiveSheetId || item.diagramId || '',
        sheetId: item.sheetId || '',
        cadId: item.cadId || '',
        modelId: item.modelId || '',
        canonicalQuestionId: item.canonicalQuestionId || '',
        questionId: item.questionId || item.questionNumber || item.contentId || 'GTU_Q',
        questionNumber: item.questionNumber || '',
        chapterId: item.chapterId || '1',
        title: item.title || 'Interactive Engineering Drawing',
        statement: item.statement || item.title || '',
        questionText: item.questionText || item.statement || item.title || '',
        solutionText: item.solutionText || item.stepsText || '',
        stepsText: item.stepsText || '',
        interactiveSteps: item.interactiveSteps || null,
        customStudioModel: item.customStudioModel || null
      });
      if (ok && ok.ok !== false) {
        mountEgdToolBackBar(item.title || 'Interactive CAD', item.contentId || 'GTU_Q', backLabel);
        return;
      }
      toast((ok && ok.message) || 'No verified interactive drawing generator is mapped for this question yet.');
      returnFromEgdTool();
      return;
    }
    toast('Interactive CAD engine is loading. Please try again.');
  }

  function launchEgdPdfPage(pdfPage) {
    state.egdReturnCtx = {
      view: state.view,
      subjectId: 'egd',
      chapterId: state.selectedChapterId,
      egdFilterPill: state.egdFilterPill,
      egdChTab: state.egdChTab
    };
    if (typeof window.openPdfViewer === 'function') {
      hideOverlayForEgdTool();
      document.body.classList.add('gtu-egd-tool-active');
      window.openPdfViewer(pdfPage);
      setTimeout(() => {
        document.getElementById('gtuEgdToolBackBar')?.remove();
        const bar = document.createElement('div');
        bar.id = 'gtuEgdToolBackBar';
        bar.innerHTML = `<button type="button" class="gtu-back-pill" id="gtuEgdToolReturnBtn">← Back to EGD</button><div style="font-size:12px;font-weight:800;color:#E2E8F0;">Manual Page ${esc(pdfPage)}</div>`;
        document.body.insertBefore(bar, document.body.firstChild);
        bar.querySelector('#gtuEgdToolReturnBtn').onclick = returnFromEgdTool;
      }, 40);
    } else {
      openSyllabusPdf(getSubject('egd'));
    }
  }

  function openPyqAnswerModal(pyqId) {
    const item = getEgdPyqs('ALL').find((x) => x.id === pyqId);
    if (!item) { toast('PYQ details not found.'); return; }
    closeModal('gtuPyqAnswerModal');
    const ans = item.ans || {};
    const cadId = ans.cadId || item.sheetId || '';
    const isFav = Boolean(getEgdFavMap()[item.id]);
    const bg = document.createElement('div');
    bg.id = 'gtuPyqAnswerModal';
    bg.className = 'gtu-modal-bg';
    bg.innerHTML = `
      <div class="gtu-modal" style="max-width:560px;background:linear-gradient(165deg,#0B1426 0%,#070D19 100%);border-color:rgba(56,189,248,0.45);">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:10px;">
          <div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:5px;">
              <span class="gtu-badge gtu-code">${esc(item.session || '')} • ${esc(item.qCode || '')}</span>
              <span class="gtu-badge gtu-pro">${esc(item.marks || 7)} Marks</span>
              <span class="gtu-badge gtu-free">CH ${esc(item.unit)}</span>
            </div>
            <div style="font-size:15.5px;font-weight:900;color:#F8FAFC;">GTU Verified PYQ Solution</div>
          </div>
          <button type="button" class="gtu-icon-btn" id="gtuClosePyqAns">✕</button>
        </div>

        <div style="background:rgba(14,116,144,0.16);border-left:3.5px solid #38BDF8;border-radius:0 12px 12px 0;padding:10px 12px;font-size:13px;font-weight:700;color:#E0F2FE;line-height:1.5;margin-bottom:12px;">
          ${esc(item.text)}
        </div>

        ${ans.given ? `
          <div style="margin-bottom:10px;">
            <div style="font-size:11px;font-weight:900;color:#FCD34D;text-transform:uppercase;margin-bottom:4px;">1. Given / Concept</div>
            <div style="font-size:12.5px;color:#CBD5E1;line-height:1.5;">${esc(ans.given)}</div>
          </div>
        ` : ''}

        ${Array.isArray(ans.steps) && ans.steps.length ? `
          <div style="margin-bottom:10px;">
            <div style="font-size:11px;font-weight:900;color:#7DD3FC;text-transform:uppercase;margin-bottom:6px;">2. Step-by-Step Solution</div>
            <div style="display:flex;flex-direction:column;gap:6px;">
              ${ans.steps.map((st, idx) => `<div style="background:rgba(15,23,42,0.92);border:1px solid rgba(148,163,184,0.18);border-left:3px solid #38BDF8;border-radius:0 9px 9px 0;padding:7px 10px;font-size:12.3px;color:#E2E8F0;line-height:1.45;"><strong>${idx + 1}.</strong> ${esc(st)}</div>`).join('')}
            </div>
          </div>
        ` : ''}

        ${ans.result ? `
          <div style="background:rgba(16,185,129,0.14);border:1px solid rgba(16,185,129,0.45);border-radius:12px;padding:10px 12px;font-size:12.8px;font-weight:800;color:#6EE7B7;margin-bottom:12px;">
            ✅ ${esc(ans.result)}
          </div>
        ` : ''}

        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="gtu-egd-star-btn ${isFav ? 'active' : ''}" id="gtuPyqAnsFavBtn" style="padding:9px 14px;">${isFav ? '★ Saved' : '☆ Favourite'}</button>
          ${cadId ? `<button type="button" class="gtu-mini-btn primary" id="gtuPyqOpenCadBtn" style="flex:1;padding:9px 14px;font-size:12.5px;">📐 Open Interactive CAD (${esc(cadId)})</button>` : ''}
        </div>
      </div>
    `;
    bg.onclick = (e) => { if (e.target === bg) closeModal('gtuPyqAnswerModal'); };
    document.body.appendChild(bg);
    bg.querySelector('#gtuClosePyqAns').onclick = () => closeModal('gtuPyqAnswerModal');
    bg.querySelector('#gtuPyqAnsFavBtn').onclick = async () => {
      const saved = await toggleEgdFav(item.id, { kind: 'PYQS', title: item.text });
      const b = document.getElementById('gtuPyqAnsFavBtn');
      if (b) { b.classList.toggle('active', saved); b.textContent = saved ? '★ Saved' : '☆ Favourite'; }
    };
    bg.querySelector('#gtuPyqOpenCadBtn')?.addEventListener('click', () => {
      closeModal('gtuPyqAnswerModal');
      launchEgdDrawing(cadId, `${item.session} • ${item.qCode}`);
    });
  }

  function openEgdSyllabusModal() {
    const sub = getSubject('egd') || DEFAULT_SUBJECTS[0];
    closeModal('gtuEgdSyllabusModal');
    const basics = getEgdDrawings(0);
    const pages = Array.isArray(window.EGD_DATA?.pages) ? window.EGD_DATA.pages : [];
    const bg = document.createElement('div');
    bg.id = 'gtuEgdSyllabusModal';
    bg.className = 'gtu-modal-bg';
    bg.innerHTML = `
      <div class="gtu-modal" style="max-width:580px;background:linear-gradient(165deg,#0B1426 0%,#070D19 100%);border-color:rgba(139,92,246,0.5);">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;">
          <div>
            <div class="gtu-badge" style="background:rgba(139,92,246,0.22);color:#DDD6FE;border:1px solid rgba(139,92,246,0.45);margin-bottom:4px;">OFFICIAL GTU SYLLABUS • ${esc(sub.code)}</div>
            <div style="font-size:16.5px;font-weight:900;color:#F8FAFC;">Engineering Graphics &amp; Design</div>
          </div>
          <button type="button" class="gtu-icon-btn" id="gtuCloseEgdSyl">✕</button>
        </div>

        <button type="button" class="gtu-egd-purple-btn" id="gtuOpenEgdOfficialPdf" style="width:100%;justify-content:center;padding:12px 16px;font-size:13.5px;margin-bottom:14px;">
          📄 Open Complete GTU Syllabus PDF (${esc(sub.code)}.pdf)
        </button>

        <div style="font-size:12px;font-weight:900;color:#7DD3FC;margin-bottom:8px;">📐 Basic Concepts &amp; Drawing Standards (Pages 1–6)</div>
        <div style="display:flex;flex-direction:column;gap:7px;margin-bottom:14px;">
          ${basics.map((q) => `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;background:rgba(15,23,42,0.9);border:1px solid rgba(148,163,184,0.2);border-radius:11px;padding:9px 11px;">
              <div style="min-width:0;">
                <div style="font-size:12.5px;font-weight:800;color:#F8FAFC;">${esc(q.title)}</div>
                <div style="font-size:10.5px;color:#94A3B8;">${esc(q.questionId)} • ${esc(q.totalSteps || q.steps?.length || 0)} Steps</div>
              </div>
              <button type="button" class="gtu-mini-btn primary" data-syl-draw="${esc(q.questionId)}" data-syl-title="${esc(q.title)}">▶ Open</button>
            </div>
          `).join('') || `<div style="font-size:12px;color:#94A3B8;">Basic concept sheets are loaded inside the PDF manual.</div>`}
        </div>

        ${pages.length ? `
          <div style="font-size:12px;font-weight:900;color:#C4B5FD;margin-bottom:8px;">📚 Manual Index (${pages.length} Reference Pages)</div>
          <div style="display:flex;flex-direction:column;gap:6px;max-height:220px;overflow-y:auto;">
            ${pages.map((p) => `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;background:rgba(2,6,23,0.65);border:1px solid rgba(148,163,184,0.16);border-radius:9px;padding:7px 10px;">
                <div style="font-size:11.5px;color:#E2E8F0;min-width:0;"><strong>P.${esc(p.page)}:</strong> ${esc(p.title)}</div>
                <button type="button" class="gtu-mini-btn" data-syl-page="${esc(p.page)}">View</button>
              </div>
            `).join('')}
          </div>
        ` : ''}
      </div>
    `;
    bg.onclick = (e) => { if (e.target === bg) closeModal('gtuEgdSyllabusModal'); };
    document.body.appendChild(bg);
    bg.querySelector('#gtuCloseEgdSyl').onclick = () => closeModal('gtuEgdSyllabusModal');
    bg.querySelector('#gtuOpenEgdOfficialPdf').onclick = () => openSyllabusPdf(sub);
    bg.querySelectorAll('[data-syl-draw]').forEach((b) => {
      b.onclick = () => { closeModal('gtuEgdSyllabusModal'); launchEgdDrawing(b.dataset.sylDraw, b.dataset.sylTitle); };
    });
    bg.querySelectorAll('[data-syl-page]').forEach((b) => {
      b.onclick = () => { closeModal('gtuEgdSyllabusModal'); launchEgdPdfPage(Number(b.dataset.sylPage)); };
    });
  }

  function renderEgdToolsStrip() {
    return `
      <div style="margin-top:16px;">
        <div style="font-size:12px;font-weight:900;color:#7DD3FC;letter-spacing:0.4px;text-transform:uppercase;margin-bottom:6px;">🛠️ Drafting Studio &amp; Pro CAD Tools</div>
        <div class="gtu-egd-tools-grid">
          <button type="button" class="gtu-egd-tool-card" id="gtuEgdToolAutoCad" style="border-color:rgba(56,189,248,0.4);">
            <div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-size:19px;">🖥️</span><span class="gtu-badge gtu-pro" style="font-size:9px;">PRO</span></div>
            <div style="font-size:12.5px;font-weight:900;">AutoCAD Studio Pro</div>
            <div style="font-size:10.5px;color:#94A3B8;">2D Drafting • 3D CSG • DXF</div>
          </button>
          <button type="button" class="gtu-egd-tool-card" id="gtuEgdToolOrtho" style="border-color:rgba(99,102,241,0.45);">
            <div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-size:19px;">📐</span><span class="gtu-badge gtu-pro" style="font-size:9px;">PRO</span></div>
            <div style="font-size:12.5px;font-weight:900;">Orthographic Pro</div>
            <div style="font-size:10.5px;color:#94A3B8;">6 Views • 1st &amp; 3rd Angle</div>
          </button>
          <button type="button" class="gtu-egd-tool-card" id="gtuEgdToolExam">
            <div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-size:19px;">📋</span><span class="gtu-badge gtu-free" style="font-size:9px;">TOOLS</span></div>
            <div style="font-size:12.5px;font-weight:900;">Sheet &amp; Exam Tools</div>
            <div style="font-size:10.5px;color:#94A3B8;">A2 Builder • Viva • Calc</div>
          </button>
          <button type="button" class="gtu-egd-tool-card" id="gtuEgdToolOffline">
            <div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-size:19px;">📥</span><span class="gtu-badge gtu-code" style="font-size:9px;">VAULT</span></div>
            <div style="font-size:12.5px;font-weight:900;">Offline Vault</div>
            <div style="font-size:10.5px;color:#94A3B8;">Cached Sheets &amp; Notes</div>
          </button>
        </div>
      </div>
    `;
  }

  function bindEgdToolsStrip(ov) {
    ov.querySelector('#gtuEgdToolAutoCad')?.addEventListener('click', () => {
      if (window.EGD_MASTER_V460 && typeof window.EGD_MASTER_V460.openAutoCadStudioPro === 'function') {
        window.EGD_MASTER_V460.openAutoCadStudioPro();
      } else { promptUpgrade('AutoCAD Studio Pro'); }
    });
    ov.querySelector('#gtuEgdToolOrtho')?.addEventListener('click', () => {
      if (window.EGD_MASTER_V460 && typeof window.EGD_MASTER_V460.openOrthographicPro === 'function') {
        window.EGD_MASTER_V460.openOrthographicPro();
      } else { promptUpgrade('Orthographic Pro'); }
    });
    ov.querySelector('#gtuEgdToolExam')?.addEventListener('click', () => {
      if (window.EGD_EXAM_TOOLS && typeof window.EGD_EXAM_TOOLS.open === 'function') {
        window.EGD_EXAM_TOOLS.open();
      } else if (window.EGD_SHEET_BUILDER && typeof window.EGD_SHEET_BUILDER.open === 'function') {
        window.EGD_SHEET_BUILDER.open();
      } else toast('Studio tools loading...');
    });
    ov.querySelector('#gtuEgdToolOffline')?.addEventListener('click', () => {
      if (typeof window.openEgdOfflineDownloadsModal === 'function') {
        window.openEgdOfflineDownloadsModal();
      } else toast('Offline sheets and favourites are saved in local cache.');
    });
  }

  function renderEgdSubjectPage() {
    const ov = ensureShell();
    const sub = getSubject('egd') || DEFAULT_SUBJECTS[0];
    const isDev = isVerifiedDeveloper();
    const chapters = getSubjectChapters('egd');
    const allDrawings = getEgdDrawings('ALL');
    const allPyqs = getEgdPyqs('ALL');
    const pyqSolBank = getPyqSolutionBank();
    const favMap = getEgdFavMap();
    const solvedMap = getEgdSolvedMap();
    const favCount = Object.keys(favMap).length;
    const solvedCount = allDrawings.length ? allDrawings.filter((q) => solvedMap[q.questionId]).length : 0;
    const pill = state.egdFilterPill === 'pyq' ? 'chapters' : (state.egdFilterPill || 'chapters');
    if (state.egdFilterPill === 'pyq') {
      state.egdFilterPill = 'chapters';
      openPyqSolutionFolder(null, null);
      return;
    }
    const totalPyqLabel = pyqSolBank.length ? `${pyqSolBank.length}` : `${allPyqs.length}`;
    const totalDrawLabel = allDrawings.length ? `${allDrawings.length}` : '30+';

    let bodyHtml = '';

    if (pill === 'chapters') {
      const rowsHtml = chapters.map((ch) => {
        const chNum = Number(ch.chapterNumber);
        const cloudPub = getItemsForChapter('egd', ch, { publishedOnly: true });
        const cloudAll = isDev ? getItemsForChapter('egd', ch) : cloudPub;
        const builtinDraw = getEgdDrawings(chNum).length;
        const builtinPyq = getEgdPyqs(chNum).length;
        const builtinTotal = builtinDraw + 1; // +1 Theory & Formulas (PYQs moved to PYQ SOLUTION folder)
        const totalForStudent = builtinTotal + cloudPub.length;
        const draftCount = Math.max(0, cloudAll.length - cloudPub.length);
        const isExpanded = isDev && Boolean(state.expandedChapters[ch.chapterId]);
        const badge = !ch.isPublished
          ? `<span class="gtu-badge gtu-draft">DRAFT</span>`
          : (isItemLocked(ch) ? `<span class="gtu-badge gtu-pro">🔒 PRO</span>` : `<span class="gtu-badge gtu-free">FREE</span>`);
        const countTxt = isDev
          ? `${totalForStudent} items${cloudPub.length || draftCount ? ` (${cloudPub.length} cloud${draftCount ? `, ${draftCount} draft` : ''})` : ''}`
          : `${totalForStudent} items • ${builtinDraw} drawings`;
        const chBusyPub = Boolean(state.busyKeys[`ch_pub_${ch.chapterId}`]);
        const chBusyLock = Boolean(state.busyKeys[`ch_lock_${ch.chapterId}`]);
        const chBusyDel = Boolean(state.busyKeys[`ch_del_${ch.chapterId}`]);
        const adminRow = isDev ? `
          <div class="gtu-admin-row" onclick="event.stopPropagation()">
            <button type="button" class="gtu-mini-btn" data-ch-pub="${esc(ch.chapterId)}" ${chBusyPub ? 'disabled' : ''}>${chBusyPub ? '...' : (ch.isPublished ? 'Unpublish' : 'Publish')}</button>
            <button type="button" class="gtu-mini-btn" data-ch-lock="${esc(ch.chapterId)}" ${chBusyLock ? 'disabled' : ''}>${chBusyLock ? '...' : (isItemLocked(ch) ? 'Unlock' : 'Lock Pro')}</button>
            <button type="button" class="gtu-mini-btn" data-ch-edit="${esc(ch.chapterId)}">Edit</button>
            <button type="button" class="gtu-mini-btn danger" data-ch-del="${esc(ch.chapterId)}" ${chBusyDel ? 'disabled' : ''}>${chBusyDel ? '...' : 'Delete'}</button>
          </div>
        ` : '';
        const expandedPanel = isExpanded ? `
          <div onclick="event.stopPropagation()" style="margin-top:10px;padding-top:10px;border-top:1px solid rgba(148,163,184,0.18);display:flex;flex-direction:column;gap:8px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <span style="font-size:11px;font-weight:800;color:#7DD3FC;">Cloud Items in CH ${esc(ch.chapterNumber)} (${cloudAll.length}) • Built-in: ${builtinDraw} drawings, ${builtinPyq} PYQs</span>
              <button type="button" class="gtu-mini-btn primary" data-ch-add-cnt="${esc(ch.chapterId)}">+ Add Item</button>
            </div>
            ${cloudAll.map((it) => {
              const itPub = isItemPublished(it);
              const itLock = isItemLocked(it);
              const itBusy = Boolean(state.busyKeys[`it_pub_${it.contentId}`] || state.busyKeys[`it_lock_${it.contentId}`] || state.busyKeys[`it_del_${it.contentId}`]);
              return `
                <div style="background:rgba(2,6,23,0.68);border:1px solid rgba(148,163,184,0.16);border-radius:11px;padding:9px 10px;">
                  <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-bottom:4px;">
                    <span class="gtu-badge gtu-code" style="font-size:9px;">${esc(inferTab(it).toUpperCase())}</span>
                    ${itPub ? `<span class="gtu-badge gtu-free" style="font-size:9px;">PUBLISHED</span>` : `<span class="gtu-badge gtu-draft" style="font-size:9px;">DRAFT</span>`}
                    ${itLock ? `<span class="gtu-badge gtu-pro" style="font-size:9px;">PRO</span>` : `<span class="gtu-badge gtu-code" style="font-size:9px;">FREE</span>`}
                  </div>
                  <div style="font-size:12.5px;font-weight:800;color:#F8FAFC;">${esc(it.title)}</div>
                  <div class="gtu-admin-row" style="margin-top:6px;">
                    <button type="button" class="gtu-mini-btn" data-it-pub="${esc(it.contentId)}" ${itBusy ? 'disabled' : ''}>${itPub ? 'Unpublish' : 'Publish'}</button>
                    <button type="button" class="gtu-mini-btn" data-it-lock="${esc(it.contentId)}" ${itBusy ? 'disabled' : ''}>${itLock ? 'Unlock' : 'Lock Pro'}</button>
                    <button type="button" class="gtu-mini-btn" data-it-edit="${esc(it.contentId)}" data-it-ch="${esc(ch.chapterId)}">Edit</button>
                    <button type="button" class="gtu-mini-btn danger" data-it-del="${esc(it.contentId)}" ${itBusy ? 'disabled' : ''}>Delete</button>
                  </div>
                </div>
              `;
            }).join('') || `<div style="font-size:11.5px;color:#94A3B8;padding:4px 0;">No extra cloud items in CH ${esc(ch.chapterNumber)} yet. Tap "+ Add Item" to publish via Cloudinary or URL.</div>`}
          </div>
        ` : '';
        return `
          <div class="gtu-ch-row" style="--sub-accent:#38BDF8;flex-direction:column;align-items:stretch;" data-open-ch="${esc(ch.chapterId)}">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
              <div style="min-width:0;flex:1;">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
                  <span class="gtu-badge gtu-code">CH ${esc(ch.chapterNumber)}</span>
                  ${badge}
                  <span style="font-size:11px;color:#94A3B8;font-weight:700;">${esc(countTxt)}</span>
                </div>
                <div style="font-size:14px;font-weight:800;color:#F8FAFC;line-height:1.35;">${esc(ch.title)}</div>
                ${ch.description ? `<div style="font-size:11.5px;color:#94A3B8;margin-top:2px;">${esc(ch.description)}</div>` : ''}
                ${adminRow}
              </div>
              ${isDev
                ? `<button type="button" class="gtu-icon-btn" style="padding:6px 10px;font-size:14px;flex-shrink:0;" title="Expand / Collapse chapter items" data-ch-expand="${esc(ch.chapterId)}">${isExpanded ? '▾' : '▸'}</button>`
                : `<span class="gtu-egd-ch-play" aria-hidden="true">▶</span>`}
            </div>
            ${expandedPanel}
          </div>
        `;
      }).join('');

      const archivedChs = isDev ? (state.archivedChapters || []).filter((c) => normSubjectId(c.subjectId) === 'egd') : [];
      const archivedCnt = isDev ? (state.archivedContent || []).filter((it) => resolveItemSubjectId(it) === 'egd') : [];
      const totalArchived = archivedChs.length + archivedCnt.length;
      const archivedTrayHtml = isDev && totalArchived > 0 ? `
        <div class="gtu-res-card" style="margin-top:16px;border-color:rgba(245,158,11,0.35);">
          <div style="display:flex;align-items:center;justify-content:space-between;cursor:pointer;" id="gtuToggleArchivedBtn">
            <div style="font-size:13px;font-weight:900;color:#FCD34D;">🗄️ Archived / Deleted Records (${totalArchived})</div>
            <span style="font-size:13px;color:#FCD34D;">${state.showArchivedTray ? '▾ Hide' : '▸ Show'}</span>
          </div>
          ${state.showArchivedTray ? `
            <div style="margin-top:10px;display:flex;flex-direction:column;gap:8px;">
              ${archivedChs.map((c) => `
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;border-radius:10px;background:rgba(2,6,23,0.6);">
                  <div style="min-width:0;"><div style="font-size:12px;font-weight:800;color:#E2E8F0;">[CH ${esc(c.chapterNumber)}] ${esc(c.title)}</div><div style="font-size:10.5px;color:#94A3B8;">Archived Chapter</div></div>
                  <button type="button" class="gtu-mini-btn primary" data-restore-ch="${esc(c.chapterId)}">↩ Restore</button>
                </div>`).join('')}
              ${archivedCnt.map((it) => `
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;border-radius:10px;background:rgba(2,6,23,0.6);">
                  <div style="min-width:0;"><div style="font-size:12px;font-weight:800;color:#E2E8F0;">${esc(it.title)}</div><div style="font-size:10.5px;color:#94A3B8;">Archived ${esc(inferTab(it).toUpperCase())} • Files preserved</div></div>
                  <button type="button" class="gtu-mini-btn primary" data-restore-it="${esc(it.contentId)}">↩ Restore</button>
                </div>`).join('')}
            </div>` : ''}
        </div>` : '';

      const pyqSolFolderCard = `
        <div class="gtu-ch-row" style="--sub-accent:#F59E0B;border-color:rgba(245,158,11,0.48);background:linear-gradient(135deg,rgba(15,23,42,0.96) 0%,rgba(30,41,59,0.92) 100%);" data-open-pyq-sol="1">
          <div style="min-width:0;flex:1;">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:4px;">
              <span class="gtu-badge gtu-pro">📂 PYQ SOLUTION</span>
              <span class="gtu-badge gtu-code">BE01000061</span>
              <span class="gtu-badge gtu-free">${pyqSolBank.length || 96} Official PYQs</span>
            </div>
            <div style="font-size:14.5px;font-weight:900;color:#F8FAFC;line-height:1.35;">Chapter-Wise &amp; Exam-Wise PYQ Solutions (7 Subfolders)</div>
            <div style="font-size:11.5px;color:#CBD5E1;margin-top:2px;">Winter 2024 • Summer 2025 • Winter 2025 • Summer 2026 • Interactive Drawings &amp; Written Answers</div>
          </div>
          <span class="gtu-egd-ch-play" aria-hidden="true">▶</span>
        </div>
      `;
      bodyHtml = pyqSolFolderCard + rowsHtml + renderEgdToolsStrip() + archivedTrayHtml;
    } else if (pill === 'pyq') {
      const years = [...new Set(allPyqs.map((p) => String(p.year)))].sort((a, b) => b.localeCompare(a));
      const kw = (state.egdPyqSearch || '').trim().toLowerCase();
      const filtered = allPyqs.filter((p) => {
        if (state.egdPyqUnit !== 'ALL' && Number(p.unit) !== Number(state.egdPyqUnit)) return false;
        if (state.egdPyqYear !== 'ALL' && String(p.year) !== String(state.egdPyqYear)) return false;
        if (kw && ![p.text, p.session, p.qCode, p.id].join(' ').toLowerCase().includes(kw)) return false;
        return true;
      });
      bodyHtml = `
        <div style="position:relative;margin-bottom:10px;">
          <span style="position:absolute;left:13px;top:12px;font-size:14px;">🔍</span>
          <input type="text" class="gtu-search" id="gtuEgdPyqSearchInp" value="${esc(state.egdPyqSearch)}" placeholder="Search verified GTU PYQs by topic, year, Q code..." />
        </div>
        <div class="gtu-egd-pills" style="margin-bottom:6px;">
          <button type="button" class="gtu-egd-pill ${state.egdPyqUnit === 'ALL' ? 'active' : ''}" data-pyq-unit="ALL">All Units (${allPyqs.length})</button>
          ${[1, 2, 3, 4, 5, 6, 7].map((u) => {
            const cnt = allPyqs.filter((p) => Number(p.unit) === u).length;
            return `<button type="button" class="gtu-egd-pill ${String(state.egdPyqUnit) === String(u) ? 'active' : ''}" data-pyq-unit="${u}">CH ${u} (${cnt})</button>`;
          }).join('')}
        </div>
        <div class="gtu-egd-pills" style="margin-bottom:12px;">
          <button type="button" class="gtu-egd-pill ${state.egdPyqYear === 'ALL' ? 'active' : ''}" data-pyq-yr="ALL">All Years</button>
          ${years.map((yr) => `<button type="button" class="gtu-egd-pill ${String(state.egdPyqYear) === String(yr) ? 'active' : ''}" data-pyq-yr="${esc(yr)}">${esc(yr)}</button>`).join('')}
        </div>
        <div style="font-size:11.5px;color:#94A3B8;font-weight:700;margin-bottom:8px;">Showing ${filtered.length} of ${allPyqs.length} verified GTU PYQs (${esc(yrRange)})</div>
        ${filtered.map((q, idx) => {
          const isFav = Boolean(favMap[q.id]);
          const cadId = q.ans?.cadId || q.sheetId || '';
          return `
            <div class="gtu-res-card">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
                <div style="display:flex;gap:5px;flex-wrap:wrap;">
                  <span class="gtu-badge gtu-code">#${idx + 1} • ${esc(q.session)} • ${esc(q.qCode)}</span>
                  <span class="gtu-badge gtu-free">CH ${esc(q.unit)}</span>
                  <span class="gtu-badge gtu-pro">${esc(q.marks || 7)}M</span>
                </div>
                <button type="button" class="gtu-egd-star-btn ${isFav ? 'active' : ''}" data-egd-fav="${esc(q.id)}" data-fav-kind="PYQS" data-fav-title="${esc(q.text)}">${isFav ? '★' : '☆'}</button>
              </div>
              <div style="font-size:13.2px;font-weight:700;color:#E2E8F0;line-height:1.5;margin-bottom:10px;">${esc(q.text)}</div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button type="button" class="gtu-mini-btn primary" style="flex:1;padding:8px 12px;font-size:12px;" data-open-pyq-ans="${esc(q.id)}">💡 View Verified Answer</button>
                ${cadId ? `<button type="button" class="gtu-mini-btn" style="flex:1;padding:8px 12px;font-size:12px;border-color:rgba(16,185,129,0.5);color:#6EE7B7;" data-launch-cad="${esc(cadId)}" data-cad-title="${esc(q.session + ' • ' + q.qCode)}">📐 Interactive CAD</button>` : ''}
              </div>
            </div>
          `;
        }).join('') || `<div class="gtu-res-card" style="text-align:center;color:#94A3B8;padding:28px;">No PYQs matched your filter.</div>`}
      `;
    } else if (pill === 'drawings') {
      const kw = (state.egdDrawSearch || '').trim().toLowerCase();
      const filtered = allDrawings.filter((q) => {
        if (state.egdDrawCh !== 'ALL' && Number(q.chapterId) !== Number(state.egdDrawCh)) return false;
        if (kw && ![q.questionId, q.title, q.questionText, q.category].join(' ').toLowerCase().includes(kw)) return false;
        return true;
      });
      bodyHtml = `
        <div style="position:relative;margin-bottom:10px;">
          <span style="position:absolute;left:13px;top:12px;font-size:14px;">🔍</span>
          <input type="text" class="gtu-search" id="gtuEgdDrawSearchInp" value="${esc(state.egdDrawSearch)}" placeholder="Search step-by-step interactive drawings..." />
        </div>
        <div class="gtu-egd-pills" style="margin-bottom:12px;">
          <button type="button" class="gtu-egd-pill ${state.egdDrawCh === 'ALL' ? 'active' : ''}" data-draw-ch="ALL">All (${allDrawings.length})</button>
          <button type="button" class="gtu-egd-pill ${String(state.egdDrawCh) === '0' ? 'active' : ''}" data-draw-ch="0">Basic (${getEgdDrawings(0).length})</button>
          ${[1, 2, 3, 4, 5, 6, 7].map((u) => `<button type="button" class="gtu-egd-pill ${String(state.egdDrawCh) === String(u) ? 'active' : ''}" data-draw-ch="${u}">CH ${u} (${getEgdDrawings(u).length})</button>`).join('')}
        </div>
        ${filtered.map((q) => {
          const isFav = Boolean(favMap[q.questionId]);
          const isSolved = Boolean(solvedMap[q.questionId]);
          const stepCnt = q.totalSteps || q.steps?.length || 0;
          return `
            <div class="gtu-res-card">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
                <div style="display:flex;gap:5px;flex-wrap:wrap;">
                  <span class="gtu-badge gtu-code">${esc(q.questionId)}</span>
                  <span class="gtu-badge gtu-free">${esc(q.category || 'Sheet')}</span>
                  <span class="gtu-badge" style="background:rgba(139,92,246,0.2);color:#DDD6FE;border:1px solid rgba(139,92,246,0.45);">${esc(stepCnt)} Steps</span>
                </div>
                <div style="display:flex;gap:5px;">
                  <button type="button" class="gtu-egd-solve-btn ${isSolved ? 'active' : ''}" data-egd-solve="${esc(q.questionId)}" data-solve-ch="${esc(q.chapterId)}">${isSolved ? '✓ Solved' : 'Mark Solved'}</button>
                  <button type="button" class="gtu-egd-star-btn ${isFav ? 'active' : ''}" data-egd-fav="${esc(q.questionId)}" data-fav-kind="DRAWINGS" data-fav-title="${esc(q.title)}">${isFav ? '★' : '☆'}</button>
                </div>
              </div>
              <div style="font-size:14px;font-weight:800;color:#F8FAFC;margin-bottom:4px;">${esc(q.title)}</div>
              ${q.questionText ? `<div style="font-size:12px;color:#94A3B8;line-height:1.45;margin-bottom:10px;">${esc(q.questionText).slice(0, 180)}</div>` : ''}
              <button type="button" class="gtu-mini-btn primary" style="width:100%;padding:9px 12px;font-size:12.5px;" data-launch-cad="${esc(q.questionId)}" data-cad-title="${esc(q.title)}">▶ Open Interactive Drawing (Zoom • Pan • Layers)</button>
            </div>
          `;
        }).join('') || `<div class="gtu-res-card" style="text-align:center;color:#94A3B8;padding:28px;">No drawings matched your filter.</div>`}
        ${renderEgdToolsStrip()}
      `;
    } else if (pill === 'favs') {
      const kw = (state.egdFavSearch || '').trim().toLowerCase();
      const favItems = Object.keys(favMap).map((fid) => {
        const dq = getEgdQuestions().find((x) => x.questionId === fid);
        if (dq) return { id: fid, kind: 'DRAWINGS', title: dq.title, sub: `${dq.questionId} • CH ${dq.chapterId} • ${dq.category}`, cadId: fid, pyqId: '' };
        const sq = pyqSolBank.find((x) => x.questionId === fid);
        if (sq) return { id: fid, kind: 'PYQS', title: sq.questionText, sub: `${sq.sourcePaper} • ${sq.sourceExamQuestion} (${sq.marks || '—'}M) • CH ${sq.chapterId}`, cadId: '', pyqSolId: sq.requiresDrawing ? sq.questionId : '', pyqId: sq.legacyQuestionId || '' };
        const pq = allPyqs.find((x) => x.id === fid);
        if (pq) return { id: fid, kind: 'PYQS', title: pq.text, sub: `${pq.session} • ${pq.qCode} (${pq.marks || 7}M) • CH ${pq.unit}`, cadId: pq.ans?.cadId || pq.sheetId || '', pyqId: pq.id };
        return null;
      }).filter(Boolean).filter((it) => {
        if (state.egdFavTab !== 'ALL' && it.kind !== state.egdFavTab) return false;
        if (kw && ![it.title, it.sub, it.id].join(' ').toLowerCase().includes(kw)) return false;
        return true;
      });
      bodyHtml = `
        <div style="position:relative;margin-bottom:10px;">
          <span style="position:absolute;left:13px;top:12px;font-size:14px;">🔍</span>
          <input type="text" class="gtu-search" id="gtuEgdFavSearchInp" value="${esc(state.egdFavSearch)}" placeholder="Search saved favourites..." />
        </div>
        <div class="gtu-egd-pills" style="margin-bottom:12px;">
          <button type="button" class="gtu-egd-pill ${state.egdFavTab === 'ALL' ? 'active' : ''}" data-fav-tab="ALL">All Saved (${favCount})</button>
          <button type="button" class="gtu-egd-pill ${state.egdFavTab === 'DRAWINGS' ? 'active' : ''}" data-fav-tab="DRAWINGS">Drawings</button>
          <button type="button" class="gtu-egd-pill ${state.egdFavTab === 'PYQS' ? 'active' : ''}" data-fav-tab="PYQS">PYQs</button>
        </div>
        ${favItems.map((it) => `
          <div class="gtu-res-card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:5px;">
              <span class="gtu-badge ${it.kind === 'PYQS' ? 'gtu-pro' : 'gtu-free'}">${esc(it.sub)}</span>
              <button type="button" class="gtu-egd-star-btn active" data-egd-fav="${esc(it.id)}" data-fav-kind="${esc(it.kind)}" data-fav-title="${esc(it.title)}">★ Remove</button>
            </div>
            <div style="font-size:13.5px;font-weight:800;color:#F8FAFC;line-height:1.45;margin-bottom:10px;">${esc(it.title)}</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              ${it.pyqId ? `<button type="button" class="gtu-mini-btn primary" style="flex:1;padding:8px 12px;" data-open-pyq-ans="${esc(it.pyqId)}">💡 View Answer</button>` : ''}
              ${it.pyqSolId ? `<button type="button" class="gtu-mini-btn primary" style="flex:1;padding:8px 12px;" data-launch-pyq-sol="${esc(it.pyqSolId)}" data-pyq-sol-title="${esc(it.sub)}">▶ Open Drawing</button>` : ''}
              ${it.cadId ? `<button type="button" class="gtu-mini-btn primary" style="flex:1;padding:8px 12px;" data-launch-cad="${esc(it.cadId)}" data-cad-title="${esc(it.title)}">▶ Open Drawing</button>` : ''}
            </div>
          </div>
        `).join('') || `
          <div class="gtu-res-card" style="text-align:center;padding:34px 18px;color:#94A3B8;">
            <div style="font-size:32px;margin-bottom:8px;">★</div>
            <div style="font-size:14.5px;font-weight:800;color:#E2E8F0;">No saved favourites yet</div>
            <div style="font-size:12px;margin-top:4px;">Tap the star button on any EGD drawing or PYQ to sync it to your account.</div>
          </div>
        `}
      `;
    } else if (pill === 'progress') {
      const totalQ = allDrawings.length || 50;
      const pct = totalQ > 0 ? Math.min(100, Math.round((solvedCount / totalQ) * 100)) : 0;
      const circ = 2 * Math.PI * 42;
      const offset = circ - (pct / 100) * circ;
      const chBars = chapters.map((ch) => {
        const chQs = getEgdDrawings(ch.chapterNumber);
        const chDone = chQs.filter((q) => solvedMap[q.questionId]).length;
        const chPct = chQs.length ? Math.round((chDone / chQs.length) * 100) : 0;
        return `
          <div style="margin-bottom:10px;">
            <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:800;margin-bottom:4px;">
              <span style="color:#E2E8F0;">CH ${esc(ch.chapterNumber)}: ${esc(String(ch.title).replace(/^Ch\s*\d+:\s*/i, ''))}</span>
              <span style="color:#7DD3FC;">${chDone} / ${chQs.length}</span>
            </div>
            <div class="gtu-prog" style="margin-top:0;height:8px;"><div class="gtu-prog-bar" style="width:${chPct}%;"></div></div>
          </div>
        `;
      }).join('');
      bodyHtml = `
        <div class="gtu-res-card" style="display:flex;align-items:center;gap:18px;flex-wrap:wrap;">
          <svg width="102" height="102" viewBox="0 0 102 102" style="flex-shrink:0;">
            <circle cx="51" cy="51" r="42" fill="none" stroke="rgba(148,163,184,0.22)" stroke-width="10"/>
            <circle cx="51" cy="51" r="42" fill="none" stroke="#10B981" stroke-width="10" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}" stroke-linecap="round" transform="rotate(-90 51 51)"/>
            <text x="51" y="49" text-anchor="middle" font-size="18" font-weight="900" fill="#F8FAFC">${pct}%</text>
            <text x="51" y="64" text-anchor="middle" font-size="9.5" fill="#94A3B8">Solved</text>
          </svg>
          <div style="flex:1;min-width:180px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;">
            <div style="background:rgba(2,6,23,0.6);border-radius:11px;padding:10px;"><div style="font-size:10.5px;color:#94A3B8;">Chapters Ready</div><div style="font-size:17px;font-weight:900;color:#38BDF8;">${chapters.length} / 7</div></div>
            <div style="background:rgba(2,6,23,0.6);border-radius:11px;padding:10px;"><div style="font-size:10.5px;color:#94A3B8;">Solved Drawings</div><div style="font-size:17px;font-weight:900;color:#6EE7B7;">${solvedCount} / ${totalQ}</div></div>
            <div style="background:rgba(2,6,23,0.6);border-radius:11px;padding:10px;"><div style="font-size:10.5px;color:#94A3B8;">Official PYQs</div><div style="font-size:17px;font-weight:900;color:#FCD34D;">${totalPyqLabel} Q&amp;A</div></div>
            <div style="background:rgba(2,6,23,0.6);border-radius:11px;padding:10px;"><div style="font-size:10.5px;color:#94A3B8;">★ Favourites</div><div style="font-size:17px;font-weight:900;color:#F9A8D4;">${favCount}</div></div>
          </div>
        </div>
        <div class="gtu-res-card">
          <div style="font-size:13.5px;font-weight:900;color:#F8FAFC;margin-bottom:10px;">📊 Chapter-Wise Drawing Progress</div>
          ${chBars}
          <div style="font-size:11px;color:#94A3B8;margin-top:6px;">${getEgdAuthUid() ? 'Synced with your Firebase account & offline cache.' : 'Saved in local device cache (sign in to sync across devices).'}</div>
        </div>
        ${renderEgdToolsStrip()}
      `;
    }

    const bNav = window.GTU_ADMIN_MONETIZATION ? window.GTU_ADMIN_MONETIZATION.renderBottomNav('egd') : '';
    ov.innerHTML = `
      <div class="gtu-shell" style="padding-bottom:122px;">
        <div class="gtu-topbar">
          <button type="button" class="gtu-back-pill" id="gtuBackSubsBtn">← All Subjects</button>
          <div style="text-align:right;min-width:0;">
            <div style="font-size:14.5px;font-weight:900;color:#F8FAFC;">📐 EGD</div>
            <div style="font-size:10.5px;color:#94A3B8;">${esc(sub.code)}</div>
          </div>
        </div>

        <div class="gtu-banner" style="background:linear-gradient(135deg,#0B1426 0%,#0E2A4F 62%,#0284C744 100%);border-color:rgba(56,189,248,0.45);">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <div style="min-width:0;flex:1;">
              <div class="gtu-badge gtu-code" style="margin-bottom:6px;background:rgba(56,189,248,0.16);border-color:rgba(56,189,248,0.42);color:#BAE6FD;">OFFICIAL GTU SYLLABUS • ${esc(sub.code)}</div>
              <div style="font-size:19.5px;font-weight:900;color:#F8FAFC;">Engineering Graphics &amp; Design (EGD)</div>
              <div style="font-size:12px;color:#CBD5E1;margin-top:4px;line-height:1.45;">${chapters.length} Chapters • ${totalDrawLabel} Interactive Drawings, ${totalPyqLabel} Official PYQs (Winter 2024 – Summer 2026) &amp; Notes</div>
            </div>
            <button type="button" class="gtu-egd-purple-btn" id="gtuOpenEgdSyllabusBtn">📄 Syllabus PDF</button>
          </div>
        </div>

        <div class="gtu-egd-pills" id="gtuEgdPillRow">
          <button type="button" class="gtu-egd-pill ${pill === 'chapters' ? 'active' : ''}" data-egd-pill="chapters">All Chapters (${chapters.length})</button>
          <button type="button" class="gtu-egd-pill" data-open-pyq-sol="1">📂 PYQ SOLUTION (${totalPyqLabel})</button>
          <button type="button" class="gtu-egd-pill ${pill === 'drawings' ? 'active' : ''}" data-egd-pill="drawings">${totalDrawLabel} Interactive Drawings</button>
          <button type="button" class="gtu-egd-pill ${pill === 'favs' ? 'active' : ''}" data-egd-pill="favs">★ Favourites (${favCount})</button>
          <button type="button" class="gtu-egd-pill ${pill === 'progress' ? 'active' : ''}" data-egd-pill="progress">Progress Overview</button>
          <button type="button" class="gtu-egd-pill" id="gtuEgdAskAiPill" style="border-color:rgba(56,189,248,0.55);color:#7DD3FC;">🤖 Ask AI Doubt</button>
        </div>

        ${isDev ? `
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
            <button type="button" class="gtu-mini-btn primary" style="padding:8px 12px;font-size:12px;" id="gtuAddChBtn">+ Add New Chapter</button>
            <button type="button" class="gtu-mini-btn primary" style="padding:8px 12px;font-size:12px;" id="gtuAddSubContentBtn">+ Publish Content in EGD</button>
            <button type="button" class="gtu-mini-btn" style="padding:8px 12px;font-size:12px;border-color:rgba(56,189,248,0.55);color:#7DD3FC;" id="gtuAuditSheetsBtn">📊 Audit Sheets</button>
          </div>
        ` : ''}

        ${bodyHtml}
      </div>
      ${bNav}
    `;
    if (window.GTU_ADMIN_MONETIZATION) window.GTU_ADMIN_MONETIZATION.bindBottomNav(ov);

    ov.querySelector('#gtuBackSubsBtn').onclick = openSubjectsHomeScreen;
    ov.querySelector('#gtuOpenEgdSyllabusBtn')?.addEventListener('click', openEgdSyllabusModal);
    ov.querySelector('#gtuEgdAskAiPill')?.addEventListener('click', () => {
      if (window.GTU_AI_TUTOR && typeof window.GTU_AI_TUTOR.open === 'function') window.GTU_AI_TUTOR.open({ subjectId: 'egd' });
      else if (typeof window.openEgdAiModal === 'function') window.openEgdAiModal('', { subjectId: 'egd' });
    });
    ov.querySelectorAll('[data-egd-pill]').forEach((b) => {
      b.onclick = () => { state.egdFilterPill = b.dataset.egdPill; renderEgdSubjectPage(); };
    });
    ov.querySelectorAll('[data-open-pyq-sol]').forEach((el) => {
      el.onclick = () => openPyqSolutionFolder(null, null);
    });
    ov.querySelectorAll('[data-launch-pyq-sol]').forEach((b) => {
      b.onclick = (e) => { e.stopPropagation(); launchPyqSolutionDrawing(b.dataset.launchPyqSol, b.dataset.pyqSolTitle || ''); };
    });
    ov.querySelectorAll('[data-open-ch]').forEach((el) => {
      el.onclick = () => openChapter('egd', el.dataset.openCh);
    });
    ov.querySelectorAll('[data-launch-cad]').forEach((b) => {
      b.onclick = (e) => { e.stopPropagation(); launchEgdDrawing(b.dataset.launchCad, b.dataset.cadTitle || ''); };
    });
    ov.querySelectorAll('[data-open-pyq-ans]').forEach((b) => {
      b.onclick = (e) => { e.stopPropagation(); openPyqAnswerModal(b.dataset.openPyqAns); };
    });
    ov.querySelectorAll('[data-egd-fav]').forEach((b) => {
      b.onclick = (e) => { e.stopPropagation(); toggleEgdFav(b.dataset.egdFav, { kind: b.dataset.favKind, title: b.dataset.favTitle }); };
    });
    ov.querySelectorAll('[data-egd-solve]').forEach((b) => {
      b.onclick = (e) => { e.stopPropagation(); toggleEgdSolved(b.dataset.egdSolve, { chapterId: b.dataset.solveCh }); };
    });
    ov.querySelectorAll('[data-pyq-unit]').forEach((b) => {
      b.onclick = () => { state.egdPyqUnit = b.dataset.pyqUnit; renderEgdSubjectPage(); };
    });
    ov.querySelectorAll('[data-pyq-yr]').forEach((b) => {
      b.onclick = () => { state.egdPyqYear = b.dataset.pyqYr; renderEgdSubjectPage(); };
    });
    ov.querySelectorAll('[data-draw-ch]').forEach((b) => {
      b.onclick = () => { state.egdDrawCh = b.dataset.drawCh; renderEgdSubjectPage(); };
    });
    ov.querySelectorAll('[data-fav-tab]').forEach((b) => {
      b.onclick = () => { state.egdFavTab = b.dataset.favTab; renderEgdSubjectPage(); };
    });
    const pyqInp = ov.querySelector('#gtuEgdPyqSearchInp');
    if (pyqInp) pyqInp.oninput = () => { const pos = pyqInp.selectionStart; state.egdPyqSearch = pyqInp.value; renderEgdSubjectPage(); const el = document.getElementById('gtuEgdPyqSearchInp'); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (_) {} } };
    const drawInp = ov.querySelector('#gtuEgdDrawSearchInp');
    if (drawInp) drawInp.oninput = () => { const pos = drawInp.selectionStart; state.egdDrawSearch = drawInp.value; renderEgdSubjectPage(); const el = document.getElementById('gtuEgdDrawSearchInp'); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (_) {} } };
    const favInp = ov.querySelector('#gtuEgdFavSearchInp');
    if (favInp) favInp.oninput = () => { const pos = favInp.selectionStart; state.egdFavSearch = favInp.value; renderEgdSubjectPage(); const el = document.getElementById('gtuEgdFavSearchInp'); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (_) {} } };

    bindEgdToolsStrip(ov);

    if (isDev) {
      ov.querySelector('#gtuAddChBtn')?.addEventListener('click', () => openChapterModal('egd', null));
      ov.querySelector('#gtuAddSubContentBtn')?.addEventListener('click', () => openContentModal(null, 'egd', chapters[0]?.chapterId || ''));
      ov.querySelector('#gtuAuditSheetsBtn')?.addEventListener('click', async () => {
        const router = window.EGD_PARAMETRIC_STEP_ROUTER_V500;
        if (!router || typeof router.auditQuestionList !== 'function') { toast('Sheet router v5.1.0 is not loaded.'); return; }
        let studyQs = (typeof window.EGD_DATA !== 'undefined' && Array.isArray(window.EGD_DATA.questions)) ? window.EGD_DATA.questions : [];
        if (!studyQs.length) {
          try {
            const resp = await fetch('egd_study_hub_data.json');
            if (resp.ok) {
              const jd = await resp.json();
              if (jd && Array.isArray(jd.questions)) studyQs = jd.questions;
            }
          } catch (_) {}
        }
        const pyqQs = Array.isArray(window.GTU_PYQ_BANK_2018_2026) ? window.GTU_PYQ_BANK_2018_2026.map((p) => Object.assign({}, p, { diagramId: p.sheetId || '' })) : [];
        const cloudQs = (Array.isArray(state.contentItems) ? state.contentItems : []).filter((it) => String(it.subjectId || '').toLowerCase() === 'egd');
        const rep = router.auditQuestionList([].concat(studyQs, pyqQs, cloudQs));
        const bg = document.createElement('div');
        bg.style.cssText = 'position:fixed;inset:0;z-index:2147483500;background:rgba(2,6,23,0.82);display:flex;align-items:center;justify-content:center;padding:16px;';
        bg.innerHTML = `<div style="width:min(94vw,640px);max-height:86vh;overflow:auto;background:#0F172A;border:1px solid rgba(56,189,248,0.4);border-radius:16px;padding:18px;color:#F8FAFC;font-family:system-ui,sans-serif;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;">
            <div style="font-size:16px;font-weight:900;">Interactive Sheet Coverage Audit (v${esc(router.version)})</div>
            <button type="button" id="gtuAuditClose" class="gtu-mini-btn">Close</button>
          </div>
          <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:12px;font-size:13px;">
            <div style="background:#1E293B;padding:10px;border-radius:10px;">Total Audited: <b>${rep.total}</b></div>
            <div style="background:#1E293B;padding:10px;border-radius:10px;">Eligible Drawing: <b>${rep.eligible}</b></div>
            <div style="background:rgba(16,185,129,0.16);padding:10px;border-radius:10px;color:#6EE7B7;">PASSED: <b>${rep.passed}</b></div>
            <div style="background:rgba(245,158,11,0.16);padding:10px;border-radius:10px;color:#FCD34D;">VALIDATION_PENDING: <b>${rep.validationPending}</b></div>
            <div style="background:rgba(148,163,184,0.16);padding:10px;border-radius:10px;color:#CBD5E1;">NOT_APPLICABLE: <b>${rep.notApplicable}</b></div>
            <div style="background:rgba(239,68,68,0.16);padding:10px;border-radius:10px;color:#FCA5A5;">MISSING_GENERATOR: <b>${rep.missing.length}</b></div>
          </div>
          ${rep.missing.length ? `<div style="font-size:12px;color:#FCA5A5;margin-bottom:6px;font-weight:800;">Missing Generators:</div><div style="font-size:11.5px;font-family:monospace;background:#020617;padding:10px;border-radius:10px;max-height:200px;overflow:auto;">${rep.missing.map((m) => esc(m.questionId + ' — ' + m.reason)).join('<br>')}</div>` : `<div style="font-size:12.5px;color:#6EE7B7;font-weight:700;">All audited eligible items have an exact registered generator.</div>`}
          ${window.EGD_PYQ_STEP_ENGINE_V521 && typeof window.EGD_PYQ_STEP_ENGINE_V521.getAuditSummary === 'function' ? (() => {
            const ps = window.EGD_PYQ_STEP_ENGINE_V521.getAuditSummary();
            return `<div style="margin-top:10px;padding:10px;border-radius:10px;background:rgba(14,165,233,0.1);border:1px solid rgba(56,189,248,0.3);font-size:11.5px;color:#BAE6FD;"><b>PYQ SOLUTION (BE01000061 v${esc(window.EGD_PYQ_STEP_ENGINE_V521.version)}):</b> ${ps.questionCount} Qs (${ps.drawingQuestionCount} drawing / ${ps.theoryQuestionCount} theory) • ${ps.uniqueGeneratorIds} unique generators • ${ps.stepCount} atomic ops • ${ps.diagramsWithSourceDimensionPrimitives} with source dim arrows / ${ps.diagramsWithoutSourceDimensionPrimitives} requiring review.</div>`;
          })() : ''}
          <div style="font-size:11px;color:#94A3B8;margin-top:10px;">Sources: Study Hub (${studyQs.length}) + Legacy PYQ (${pyqQs.length}) + Loaded Cloud EGD (${cloudQs.length}).</div>
        </div>`;
        document.body.appendChild(bg);
        bg.querySelector('#gtuAuditClose').onclick = () => bg.remove();
        bg.onclick = (ev) => { if (ev.target === bg) bg.remove(); };
      });
      ov.querySelectorAll('[data-ch-expand]').forEach((b) => {
        b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); state.expandedChapters[b.dataset.chExpand] = !state.expandedChapters[b.dataset.chExpand]; renderEgdSubjectPage(); };
      });
      ov.querySelectorAll('[data-ch-add-cnt]').forEach((b) => {
        b.onclick = (e) => { e.stopPropagation(); openContentModal(null, 'egd', b.dataset.chAddCnt); };
      });
      ov.querySelectorAll('[data-ch-pub]').forEach((b) => {
        b.onclick = (e) => { e.stopPropagation(); toggleChapterFlag(b.dataset.chPub, 'isPublished'); };
      });
      ov.querySelectorAll('[data-ch-lock]').forEach((b) => {
        b.onclick = (e) => { e.stopPropagation(); toggleChapterFlag(b.dataset.chLock, 'isLocked'); };
      });
      ov.querySelectorAll('[data-ch-edit]').forEach((b) => {
        b.onclick = (e) => { e.stopPropagation(); openChapterModal('egd', state.chapters.find((c) => c.chapterId === b.dataset.chEdit)); };
      });
      ov.querySelectorAll('[data-ch-del]').forEach((b) => {
        b.onclick = (e) => { e.stopPropagation(); deleteChapter(b.dataset.chDel); };
      });
      ov.querySelectorAll('[data-it-pub]').forEach((b) => {
        b.onclick = (e) => { e.stopPropagation(); toggleContentFlag(b.dataset.itPub, 'isPublished'); };
      });
      ov.querySelectorAll('[data-it-lock]').forEach((b) => {
        b.onclick = (e) => { e.stopPropagation(); toggleContentFlag(b.dataset.itLock, 'isLocked'); };
      });
      ov.querySelectorAll('[data-it-edit]').forEach((b) => {
        b.onclick = (e) => { e.stopPropagation(); openContentModal(state.contentItems.find((i) => i.contentId === b.dataset.itEdit), 'egd', b.dataset.itCh || ''); };
      });
      ov.querySelectorAll('[data-it-del]').forEach((b) => {
        b.onclick = (e) => { e.stopPropagation(); deleteContentItem(b.dataset.itDel); };
      });
      ov.querySelector('#gtuToggleArchivedBtn')?.addEventListener('click', () => {
        state.showArchivedTray = !state.showArchivedTray;
        renderEgdSubjectPage();
      });
      ov.querySelectorAll('[data-restore-ch]').forEach((b) => {
        b.onclick = (e) => { e.stopPropagation(); restoreChapter(b.dataset.restoreCh); };
      });
      ov.querySelectorAll('[data-restore-it]').forEach((b) => {
        b.onclick = (e) => { e.stopPropagation(); restoreContentItem(b.dataset.restoreIt); };
      });
    }
  }

  function renderEgdChapterContent() {
    const ov = ensureShell();
    const ch = state.chapters.find((c) => c.chapterId === state.selectedChapterId);
    if (!ch || isItemDeleted(ch)) {
      toast('This chapter is no longer available.');
      openEgdWorkspace();
      return;
    }
    const isDev = isVerifiedDeveloper();
    const chNum = Number(ch.chapterNumber);
    const chMeta = getEgdChaptersData().find((x) => Number(x.id) === chNum) || null;
    const chQs = getEgdDrawings(chNum);
    const sheetQs = chQs.filter((q) => /sheet/i.test(String(q.category || '')));
    const assignQs = chQs.filter((q) => /assign/i.test(String(q.category || '')));
    const pyqSolChCount = getPyqSolutionBank().filter((q) => Number(q.chapterId) === chNum).length;
    const cloudItems = getItemsForChapter('egd', ch);
    const favMap = getEgdFavMap();
    const solvedMap = getEgdSolvedMap();
    const tab = state.egdChTab === 'pyq' ? 'all' : (state.egdChTab || 'all');
    if (state.egdChTab === 'pyq') state.egdChTab = 'all';
    const th = chMeta?.theory || null;

    const tabs = [
      { id: 'all', label: `All (${sheetQs.length + assignQs.length + cloudItems.length + (th ? 1 : 0)})` },
      { id: 'sheet', label: `Sheet Questions (${sheetQs.length})` },
      { id: 'assignment', label: `Assignments (${assignQs.length})` },
      { id: 'theory', label: 'Theory & Notes' },
      { id: 'files', label: `Files / Videos (${cloudItems.length})` }
    ];

    const renderDrawingCard = (q) => {
      const isFav = Boolean(favMap[q.questionId]);
      const isSolved = Boolean(solvedMap[q.questionId]);
      return `
        <div class="gtu-res-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              <span class="gtu-badge gtu-code">${esc(q.questionId)}</span>
              <span class="gtu-badge gtu-free">${esc(q.category || 'Drawing')}</span>
              <span class="gtu-badge" style="background:rgba(139,92,246,0.2);color:#DDD6FE;border:1px solid rgba(139,92,246,0.45);">${esc(q.totalSteps || q.steps?.length || 0)} Steps</span>
            </div>
            <div style="display:flex;gap:5px;">
              <button type="button" class="gtu-egd-solve-btn ${isSolved ? 'active' : ''}" data-egd-solve="${esc(q.questionId)}" data-solve-ch="${esc(chNum)}">${isSolved ? '✓ Solved' : 'Mark Solved'}</button>
              <button type="button" class="gtu-egd-star-btn ${isFav ? 'active' : ''}" data-egd-fav="${esc(q.questionId)}" data-fav-kind="DRAWINGS" data-fav-title="${esc(q.title)}">${isFav ? '★' : '☆'}</button>
            </div>
          </div>
          <div style="font-size:14px;font-weight:800;color:#F8FAFC;margin-bottom:4px;">${esc(q.title)}</div>
          ${q.questionText ? `<div style="font-size:12px;color:#94A3B8;line-height:1.45;margin-bottom:10px;">${esc(q.questionText)}</div>` : ''}
          <button type="button" class="gtu-mini-btn primary" style="width:100%;padding:9px 12px;font-size:12.5px;" data-launch-cad="${esc(q.questionId)}" data-cad-title="${esc(q.title)}">▶ Open Interactive Step-by-Step Drawing</button>
        </div>
      `;
    };

    const renderPyqCard = (q) => {
      const isFav = Boolean(favMap[q.id]);
      const cadId = q.ans?.cadId || q.sheetId || '';
      return `
        <div class="gtu-res-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              <span class="gtu-badge gtu-code">${esc(q.session)} • ${esc(q.qCode)}</span>
              <span class="gtu-badge gtu-pro">${esc(q.marks || 7)}M</span>
            </div>
            <button type="button" class="gtu-egd-star-btn ${isFav ? 'active' : ''}" data-egd-fav="${esc(q.id)}" data-fav-kind="PYQS" data-fav-title="${esc(q.text)}">${isFav ? '★' : '☆'}</button>
          </div>
          <div style="font-size:13px;font-weight:700;color:#E2E8F0;line-height:1.48;margin-bottom:10px;">${esc(q.text)}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="gtu-mini-btn primary" style="flex:1;padding:8px 12px;" data-open-pyq-ans="${esc(q.id)}">💡 View Verified Answer</button>
            ${cadId ? `<button type="button" class="gtu-mini-btn" style="flex:1;padding:8px 12px;border-color:rgba(16,185,129,0.5);color:#6EE7B7;" data-launch-cad="${esc(cadId)}" data-cad-title="${esc(q.session + ' • ' + q.qCode)}">📐 Interactive CAD</button>` : ''}
          </div>
        </div>
      `;
    };

    const theoryHtml = th ? `
      <div class="gtu-res-card" style="border-color:rgba(139,92,246,0.45);">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
          <span class="gtu-badge" style="background:rgba(139,92,246,0.22);color:#DDD6FE;border:1px solid rgba(139,92,246,0.45);">THEORY &amp; FORMULAS</span>
          ${chMeta?.pdfPages?.length ? `<button type="button" class="gtu-mini-btn" data-syl-page="${esc(chMeta.pdfPages[0])}">📄 PDF P.${esc(chMeta.pdfPages.join(', '))}</button>` : ''}
        </div>
        <div style="font-size:15px;font-weight:900;color:#F8FAFC;margin-bottom:6px;">${esc(th.title || ch.title)}</div>
        ${th.summaryEn ? `<div style="font-size:12.5px;color:#CBD5E1;line-height:1.5;margin-bottom:8px;">${esc(th.summaryEn)}</div>` : ''}
        ${th.summaryGu ? `<div style="font-size:12.5px;color:#6EE7B7;background:rgba(16,185,129,0.1);border-left:3px solid #10B981;padding:8px 10px;border-radius:0 9px 9px 0;margin-bottom:10px;line-height:1.5;"><strong>ગુજરાતી સારાંશ:</strong> ${esc(th.summaryGu)}</div>` : ''}
        ${Array.isArray(th.formulas) && th.formulas.length ? `
          <div style="display:flex;flex-direction:column;gap:5px;margin-bottom:10px;">
            ${th.formulas.map((f) => `<div style="font-size:12px;font-weight:700;color:#BAE6FD;background:rgba(2,6,23,0.7);padding:7px 10px;border-radius:8px;border-left:3px solid #38BDF8;font-family:monospace;">${esc(f)}</div>`).join('')}
          </div>
        ` : ''}
        ${Array.isArray(th.keyTopics) && th.keyTopics.length ? th.keyTopics.map((kt) => `
          <div style="margin-top:8px;padding-top:8px;border-top:1px solid rgba(148,163,184,0.16);">
            <div style="font-size:12.5px;font-weight:800;color:#FDE047;margin-bottom:4px;">${esc(kt.heading)}</div>
            ${Array.isArray(kt.pointsEn) ? `<ul style="padding-left:18px;margin:0 0 6px;font-size:12px;color:#CBD5E1;line-height:1.5;">${kt.pointsEn.map((pt) => `<li>${esc(pt)}</li>`).join('')}</ul>` : ''}
          </div>
        `).join('') : ''}
        ${th.demoQuestionId ? `<button type="button" class="gtu-mini-btn primary" style="margin-top:8px;padding:8px 12px;" data-launch-cad="${esc(th.demoQuestionId)}" data-cad-title="${esc(th.title || ch.title)}">▶ Launch Interactive Theory Demo (${esc(th.demoQuestionId)})</button>` : ''}
      </div>
    ` : '';

    const cloudHtml = cloudItems.map((it) => {
      const itTab = inferTab(it);
      const url = it.fileUrl || it.attachmentUrl || '';
      const itPub = isItemPublished(it);
      const itLock = isItemLocked(it);
      const badge = !itPub ? `<span class="gtu-badge gtu-draft">DRAFT</span>` : (itLock ? `<span class="gtu-badge gtu-pro">🔒 PRO</span>` : `<span class="gtu-badge gtu-free">FREE</span>`);
      const busy = Boolean(state.busyKeys[`it_pub_${it.contentId}`] || state.busyKeys[`it_lock_${it.contentId}`] || state.busyKeys[`it_del_${it.contentId}`]);
      const catUpper = String(it.category || '').toUpperCase();
      const cls = classifyContentItem(it);
      const canLaunchCad = cls.hasValidInteractiveSheet;
      const isPdfOnlyItem = cls.hasValidPdf && !canLaunchCad;
      const primaryUrl = cls.pdfUrl || url;
      const typeChip = cls.contentType === 'PDF_AND_INTERACTIVE' ? 'PDF + SHEET'
        : (cls.contentType === 'PDF' ? 'PDF'
        : (cls.contentType === 'INTERACTIVE_SHEET' ? 'INTERACTIVE SHEET' : itTab.toUpperCase()));
      return `
        <div class="gtu-res-card" ${isPdfOnlyItem ? `data-card-open-pdf="${esc(primaryUrl)}" data-open-lock="${itLock ? '1' : '0'}" data-open-title="${esc(it.title)}" style="cursor:pointer;"` : ''}>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
            <span class="gtu-badge gtu-code">${esc(typeChip)}</span>${badge}
          </div>
          <div style="font-size:14.5px;font-weight:800;color:#F8FAFC;">${esc(it.title)}</div>
          ${it.statement ? `<div style="font-size:12px;color:#CBD5E1;margin-top:4px;">${esc(it.statement)}</div>` : ''}
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:9px;">
            ${cls.hasValidPdf ? `<button type="button" class="gtu-mini-btn primary" style="padding:7px 14px;" data-open-url="${esc(cls.pdfUrl)}" data-open-lock="${itLock ? '1' : '0'}" data-open-title="${esc(it.title)}" data-open-kind="pdf">📄 Open PDF</button>` : ''}
            ${cls.hasValidPdf ? `<button type="button" class="gtu-mini-btn" style="padding:7px 14px;border-color:rgba(56,189,248,0.5);color:#7DD3FC;" data-dl-url="${esc(cls.pdfUrl)}" data-open-lock="${itLock ? '1' : '0'}" data-open-title="${esc(it.title)}">⬇ Download PDF / Save Offline</button>` : ''}
            ${canLaunchCad ? `<button type="button" class="gtu-mini-btn" style="padding:7px 14px;border-color:rgba(16,185,129,0.55);color:#6EE7B7;" data-launch-cloud-cad="${esc(it.contentId)}" data-open-lock="${itLock ? '1' : '0'}" data-open-title="${esc(it.title)}">📐 Open Interactive Sheet</button>` : ''}
            ${!cls.hasValidPdf && primaryUrl ? `<button type="button" class="gtu-mini-btn primary" style="padding:7px 14px;" data-open-url="${esc(primaryUrl)}" data-open-lock="${itLock ? '1' : '0'}" data-open-title="${esc(it.title)}" data-open-kind="${esc(catUpper || itTab)}">${cls.isYoutube || itTab === 'videos' ? '▶ Open Video' : '📄 Open File'}</button>` : ''}
          </div>
          ${isDev ? `
            <div class="gtu-admin-row" style="margin-top:9px;">
              <button type="button" class="gtu-mini-btn" data-it-pub="${esc(it.contentId)}" ${busy ? 'disabled' : ''}>${itPub ? 'Unpublish' : 'Publish'}</button>
              <button type="button" class="gtu-mini-btn" data-it-lock="${esc(it.contentId)}" ${busy ? 'disabled' : ''}>${itLock ? 'Unlock' : 'Lock Pro'}</button>
              <button type="button" class="gtu-mini-btn" data-it-edit="${esc(it.contentId)}">Edit</button>
              <button type="button" class="gtu-mini-btn danger" data-it-del="${esc(it.contentId)}" ${busy ? 'disabled' : ''}>Delete</button>
            </div>` : ''}
        </div>
      `;
    }).join('');

    const pyqMoveBanner = pyqSolChCount > 0 ? `
      <div class="gtu-res-card" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;border-color:rgba(245,158,11,0.42);background:rgba(15,23,42,0.9);">
        <div style="font-size:12px;color:#E2E8F0;line-height:1.4;"><strong style="color:#FCD34D;">📂 PYQ SOLUTION:</strong> ${pyqSolChCount} official BE01000061 PYQs for CH ${chNum} are organized exam-wise inside the new folder.</div>
        <button type="button" class="gtu-mini-btn primary" data-open-pyq-sol-ch="${chNum}">Open CH ${chNum} PYQs →</button>
      </div>
    ` : '';

    let sectionHtml = '';
    if (tab === 'all') {
      sectionHtml = `${pyqMoveBanner}${theoryHtml}${sheetQs.map(renderDrawingCard).join('')}${assignQs.map(renderDrawingCard).join('')}${cloudHtml}`;
    } else if (tab === 'sheet') {
      sectionHtml = sheetQs.map(renderDrawingCard).join('') || `<div class="gtu-res-card" style="text-align:center;color:#94A3B8;padding:24px;">No sheet questions in this chapter.</div>`;
    } else if (tab === 'assignment') {
      sectionHtml = assignQs.map(renderDrawingCard).join('') || `<div class="gtu-res-card" style="text-align:center;color:#94A3B8;padding:24px;">No assignment questions in this chapter.</div>`;
    } else if (tab === 'theory') {
      sectionHtml = theoryHtml || `<div class="gtu-res-card" style="text-align:center;color:#94A3B8;padding:24px;">Theory notes coming soon.</div>`;
    } else if (tab === 'files') {
      sectionHtml = cloudHtml || `<div class="gtu-res-card" style="text-align:center;color:#94A3B8;padding:24px;">No uploaded files or videos yet.</div>`;
    }

    const bNav = window.GTU_ADMIN_MONETIZATION ? window.GTU_ADMIN_MONETIZATION.renderBottomNav('egd') : '';
    ov.innerHTML = `
      <div class="gtu-shell" style="padding-bottom:122px;">
        <div class="gtu-topbar">
          <button type="button" class="gtu-back-pill" id="gtuBackChBtn">← EGD</button>
          <span class="gtu-badge gtu-code">CH ${esc(ch.chapterNumber)}</span>
        </div>
        <div style="font-size:18px;font-weight:900;color:#F8FAFC;margin-bottom:6px;">${esc(ch.title)}</div>
        <div class="gtu-tabs">${tabs.map((t) => `<button type="button" class="gtu-tab ${tab === t.id ? 'active' : ''}" data-egd-chtab="${t.id}">${esc(t.label)}</button>`).join('')}</div>
        ${isDev ? `<div style="margin-bottom:12px;"><button type="button" class="gtu-mini-btn primary" style="padding:8px 14px;font-size:12.5px;" id="gtuAddChContentBtn">+ Publish Content in CH ${esc(ch.chapterNumber)}</button></div>` : ''}
        ${sectionHtml}
      </div>
      ${bNav}
    `;
    if (window.GTU_ADMIN_MONETIZATION) window.GTU_ADMIN_MONETIZATION.bindBottomNav(ov);

    ov.querySelector('#gtuBackChBtn').onclick = () => openEgdWorkspace();
    ov.querySelectorAll('[data-egd-chtab]').forEach((b) => {
      b.onclick = () => { state.egdChTab = b.dataset.egdChtab; renderEgdChapterContent(); };
    });
    ov.querySelectorAll('[data-launch-cad]').forEach((b) => {
      b.onclick = () => launchEgdDrawing(b.dataset.launchCad, b.dataset.cadTitle || '');
    });
    ov.querySelectorAll('[data-open-pyq-ans]').forEach((b) => {
      b.onclick = () => openPyqAnswerModal(b.dataset.openPyqAns);
    });
    ov.querySelectorAll('[data-open-pyq-sol-ch]').forEach((b) => {
      b.onclick = () => openPyqSolutionFolder(Number(b.dataset.openPyqSolCh), null);
    });
    ov.querySelectorAll('[data-syl-page]').forEach((b) => {
      b.onclick = () => launchEgdPdfPage(Number(b.dataset.sylPage));
    });
    ov.querySelectorAll('[data-egd-fav]').forEach((b) => {
      b.onclick = () => toggleEgdFav(b.dataset.egdFav, { kind: b.dataset.favKind, title: b.dataset.favTitle });
    });
    ov.querySelectorAll('[data-egd-solve]').forEach((b) => {
      b.onclick = () => toggleEgdSolved(b.dataset.egdSolve, { chapterId: b.dataset.solveCh });
    });
    ov.querySelectorAll('[data-launch-cloud-cad]').forEach((b) => {
      b.onclick = () => {
        if (b.dataset.openLock === '1' && !hasProAccess()) { promptUpgrade(b.dataset.openTitle); return; }
        const itObj = state.contentItems.find((i) => i.contentId === b.dataset.launchCloudCad);
        if (itObj) launchEgdCloudDrawing(itObj);
      };
    });
    ov.querySelectorAll('[data-open-url]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        if (b.dataset.openLock === '1' && !hasProAccess()) { promptUpgrade(b.dataset.openTitle); return; }
        openExternalOrPdf(b.dataset.openUrl, b.dataset.openTitle, { kindHint: b.dataset.openKind || '' });
      };
    });
    ov.querySelectorAll('[data-dl-url]').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        if (b.dataset.openLock === '1' && !hasProAccess()) { promptUpgrade(b.dataset.openTitle); return; }
        downloadFileDirect(b.dataset.dlUrl, b.dataset.openTitle);
      };
    });
    ov.querySelectorAll('[data-card-open-pdf]').forEach((card) => {
      card.onclick = (e) => {
        if (e.target.closest('button')) return;
        if (card.dataset.openLock === '1' && !hasProAccess()) { promptUpgrade(card.dataset.openTitle); return; }
        openExternalOrPdf(card.dataset.cardOpenPdf, card.dataset.openTitle, { kindHint: 'pdf' });
      };
    });
    if (isDev) {
      ov.querySelector('#gtuAddChContentBtn')?.addEventListener('click', () => openContentModal(null, 'egd', ch.chapterId));
      ov.querySelectorAll('[data-it-pub]').forEach((b) => { b.onclick = () => toggleContentFlag(b.dataset.itPub, 'isPublished'); });
      ov.querySelectorAll('[data-it-lock]').forEach((b) => { b.onclick = () => toggleContentFlag(b.dataset.itLock, 'isLocked'); });
      ov.querySelectorAll('[data-it-edit]').forEach((b) => { b.onclick = () => openContentModal(state.contentItems.find((i) => i.contentId === b.dataset.itEdit), 'egd', ch.chapterId); });
      ov.querySelectorAll('[data-it-del]').forEach((b) => { b.onclick = () => deleteContentItem(b.dataset.itDel); });
    }
  }

  function resetSubjectViewState(nextSubjectId, ov, clearChapter = true) {
    const prevSub = state.selectedSubjectId;
    state.subjectSwitchSeq = (state.subjectSwitchSeq || 0) + 1;
    state.activeSubjectItems = [];
    if (prevSub !== nextSubjectId) {
      state.expandedChapters = {};
      state.searchQuery = '';
      state.contentTab = 'all';
      state.egdFilterPill = 'chapters';
      state.egdPyqUnit = 'ALL';
      state.egdChTab = 'all';
      if (ov) ov.innerHTML = '';
    }
    state.selectedSubjectId = nextSubjectId;
    if (clearChapter) state.selectedChapterId = null;
    state.activeSubjectItems = nextSubjectId ? getItemsForSubject(nextSubjectId) : [];
    return state.subjectSwitchSeq;
  }

  async function syncSubjectContentStrict(subjectId, reqSeq) {
    const sid = normSubjectId(subjectId);
    if (!sid) return;
    state.subjectLoading = true;
    try {
      const res = await workerReq(`/api/content/list?subjectId=${encodeURIComponent(sid)}`).catch(() => ({ ok: false, status: 0, data: {} }));
      // Stale async response guard: ignore if user switched to another subject
      if (reqSeq !== state.subjectSwitchSeq || state.selectedSubjectId !== sid) return;
      if (res.ok && Array.isArray(res.data?.items)) {
        const strictFresh = res.data.items
          .map((raw) => {
            const cid = String(raw?.contentId || raw?.id || '').trim();
            if (!cid) return null;
            return { ...raw, contentId: cid, subjectId: resolveItemSubjectId(raw) };
          })
          .filter((it) => it && it.subjectId === sid && !isItemDeleted(it));
        const otherItems = state.contentItems.filter((it) => it && resolveItemSubjectId(it) !== sid);
        const mergedTarget = new Map();
        // Preserve admin unsynced/draft items belonging strictly to sid
        if (isVerifiedDeveloper()) {
          for (const it of state.contentItems) {
            if (it && it.contentId && resolveItemSubjectId(it) === sid) mergedTarget.set(it.contentId, it);
          }
        }
        for (const it of strictFresh) {
          mergedTarget.set(it.contentId, pickNewerRecord(mergedTarget.get(it.contentId), it));
        }
        const targetArr = Array.from(mergedTarget.values()).filter((it) => it && !isItemDeleted(it));
        state.contentItems = [...targetArr, ...otherItems].sort((a, b) => getItemSortTime(b) - getItemSortTime(a));
        state.activeSubjectItems = targetArr.sort((a, b) => getItemSortTime(b) - getItemSortTime(a));
        saveJsonCache(CONTENT_CACHE_KEY, state.contentItems);
        const ae = document.activeElement;
        const typing = ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT');
        if (!typing && state.selectedSubjectId === sid && reqSeq === state.subjectSwitchSeq) {
          if (state.view === 'CONTENT') renderChapterContent();
          else if (state.view === 'CHAPTERS') renderSubjectChapters();
        }
      }
    } finally {
      if (reqSeq === state.subjectSwitchSeq) state.subjectLoading = false;
    }
  }

  function openEgdWorkspace() {
    document.body.classList.remove('gtu-egd-tool-active');
    document.getElementById('gtuEgdToolBackBar')?.remove();
    pauseBannerCarousel();
    if (window.GTU_MATHS1_QUIZ && typeof window.GTU_MATHS1_QUIZ.stopBackgroundTasks === 'function') {
      window.GTU_MATHS1_QUIZ.stopBackgroundTasks();
    }
    ['gtuSubjectModal', 'gtuChapterModal', 'gtuContentModal', 'gtuOfficialReceiptModal'].forEach(closeModal);
    const ov = ensureShell();
    state.view = 'CHAPTERS';
    const reqSeq = resetSubjectViewState('egd', ov, true);
    state.autoOpenedOnce = true;
    state.userClosedToEgd = false;
    ov.style.display = '';
    ov.classList.add('gtu-open');
    document.body.classList.add('gtu-subjects-open');
    document.body.style.overflow = 'hidden';
    updateEgdBackButtonVisibility();
    renderEgdSubjectPage();
    ensureLiveContentSyncLoop();
    syncSubjectContentStrict('egd', reqSeq);
    syncEgdUserProgressFromFirestore();
  }

  function openSubject(subjectId) {
    const sub = getSubject(subjectId);
    if (!sub || isItemDeleted(sub)) {
      toast('This subject is no longer available.');
      return;
    }
    state.autoOpenedOnce = true;
    pauseBannerCarousel();
    if (sub.subjectId === 'egd' || sub.isFlagshipWorkspace) {
      openEgdWorkspace();
      return;
    }
    if (isItemLocked(sub) && !hasProAccess()) {
      promptUpgrade(`${sub.shortName} — ${sub.name}`);
      return;
    }
    const ov = ensureShell();
    state.view = 'CHAPTERS';
    const reqSeq = resetSubjectViewState(sub.subjectId, ov, true);
    ov.style.display = '';
    ov.classList.add('gtu-open');
    document.body.classList.add('gtu-subjects-open');
    document.body.style.overflow = 'hidden';
    updateEgdBackButtonVisibility();
    renderSubjectChapters();
    ensureLiveContentSyncLoop();
    syncSubjectContentStrict(sub.subjectId, reqSeq);
  }

  function openChapter(subjectId, chapterId) {
    const sub = getSubject(subjectId);
    const isVirtual = chapterId === '__all_material__' || chapterId === '__unmatched_material__';
    const ch = isVirtual
      ? {
          chapterId,
          subjectId: sub ? sub.subjectId : subjectId,
          chapterNumber: 'MAT',
          title: chapterId === '__all_material__'
            ? `All Published Material — ${sub ? sub.shortName : ''}`
            : `Material & Additional Resources — ${sub ? sub.shortName : ''}`,
          isPublished: true,
          isLocked: false,
          isVirtualAll: chapterId === '__all_material__',
          isVirtualUnmatched: chapterId === '__unmatched_material__'
        }
      : state.chapters.find((c) => c.chapterId === chapterId && normSubjectId(c.subjectId) === (sub ? sub.subjectId : ''));
    if (!sub || !ch || isItemDeleted(sub) || isItemDeleted(ch)) {
      toast('This chapter is no longer available.');
      return;
    }
    state.autoOpenedOnce = true;
    pauseBannerCarousel();
    if (isItemLocked(ch) && !hasProAccess()) {
      promptUpgrade(`${sub.shortName} • ${ch.title}`);
      return;
    }
    const ovCh = ensureShell();
    state.view = 'CONTENT';
    const reqSeqCh = state.selectedSubjectId !== sub.subjectId ? resetSubjectViewState(sub.subjectId, ovCh, false) : state.subjectSwitchSeq;
    state.selectedSubjectId = sub.subjectId;
    state.selectedChapterId = ch.chapterId;
    if (reqSeqCh !== undefined) syncSubjectContentStrict(sub.subjectId, reqSeqCh);
    if (sub.subjectId === 'egd') {
      state.egdChTab = 'all';
      const ov = ensureShell();
      ov.style.display = '';
      ov.classList.add('gtu-open');
      document.body.classList.add('gtu-subjects-open');
      document.body.style.overflow = 'hidden';
      renderEgdChapterContent();
      return;
    }
    state.contentTab = 'all';
    renderChapterContent();
  }

  function renderSubjectsHome() {
    const ov = ensureShell();
    const isDev = isVerifiedDeveloper();
    const banner = BANNERS[state.bannerIndex % BANNERS.length];
    const q = state.searchQuery.trim().toLowerCase();
    const visibleSubs = getVisibleSubjects().filter((s) => {
      if (!q) return true;
      const hay = [s.subjectId, s.shortName, s.name, s.code, ...(s.altCodes || []), s.description].join(' ').toLowerCase();
      if (hay.includes(q)) return true;
      return getSubjectChapters(s.subjectId).some((c) => String(c.title).toLowerCase().includes(q));
    });

    const proBadge = hasProAccess()
      ? `<span class="gtu-badge gtu-pro">★ PRO</span>`
      : `<button class="gtu-icon-btn" style="border-color:rgba(245,158,11,0.55);color:#FCD34D;" id="gtuTopProBtn">★ Pro</button>`;

    const adminBar = isDev ? `
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:12px;padding:10px 12px;border-radius:14px;background:rgba(14,116,144,0.16);border:1px solid rgba(56,189,248,0.32);">
        <div style="font-size:11.5px;font-weight:900;color:#7DD3FC;display:flex;align-items:center;margin-right:auto;">🛠️ Developer Controls</div>
        <button class="gtu-mini-btn primary" id="gtuAddSubjectBtn">+ Add New Subject</button>
        <button class="gtu-mini-btn primary" id="gtuQuickPublishBtn">+ Publish Content</button>
        <button class="gtu-mini-btn" id="gtuReseedBtn">↻ Seed Defaults</button>
      </div>
    ` : '';

    const cardsHtml = visibleSubs.map((s) => {
      const chList = getSubjectChapters(s.subjectId);
      const resList = getItemsForSubject(s.subjectId);
      const statusBadge = !s.isPublished
        ? `<span class="gtu-badge gtu-draft">DRAFT</span>`
        : (s.isLocked ? `<span class="gtu-badge gtu-pro">🔒 PRO</span>` : `<span class="gtu-badge gtu-free">FREE</span>`);
      const adminBtns = isDev ? `
        <div class="gtu-admin-row" onclick="event.stopPropagation()">
          <button class="gtu-mini-btn" data-sub-pub="${esc(s.subjectId)}">${s.isPublished ? 'Unpublish' : 'Publish'}</button>
          <button class="gtu-mini-btn" data-sub-lock="${esc(s.subjectId)}">${s.isLocked ? 'Unlock' : 'Lock Pro'}</button>
          <button class="gtu-mini-btn" data-sub-edit="${esc(s.subjectId)}">Edit</button>
          ${s.subjectId !== 'egd' ? `<button class="gtu-mini-btn danger" data-sub-del="${esc(s.subjectId)}">🗑️</button>` : ''}
        </div>
      ` : '';
      return `
        <div class="gtu-card" style="--sub-accent:${esc(s.accent || '#38BDF8')};" data-open-sub="${esc(s.subjectId)}">
          <div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:8px;">
              <span style="font-size:26px;line-height:1;">${esc(s.icon || '📘')}</span>
              ${statusBadge}
            </div>
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-bottom:4px;">
              <span style="font-size:17px;font-weight:900;color:#F8FAFC;">${esc(s.shortName)}</span>
              <span class="gtu-badge gtu-code">${esc(s.code)}</span>
            </div>
            <div style="font-size:12.5px;font-weight:700;color:#CBD5E1;line-height:1.3;">${esc(s.name)}</div>
            <div style="font-size:11px;color:#94A3B8;margin-top:6px;">
              ${s.subjectId === 'egd' ? `${chList.length} Chapters • Full Studio` : `${chList.length} Chapters • ${resList.length} Resources`}
            </div>
          </div>
          <div>
            <div style="display:flex;gap:6px;align-items:center;" onclick="event.stopPropagation()">
              <button class="gtu-mini-btn primary" style="flex:1;" data-open-sub="${esc(s.subjectId)}">${s.subjectId === 'egd' ? 'Open Studio →' : 'Open Chapters →'}</button>
              ${(s.syllabusPdfUrl || s.localSyllabusPath) ? `<button class="gtu-mini-btn" title="Official GTU Syllabus PDF" data-syllabus-sub="${esc(s.subjectId)}">📄</button>` : ''}
            </div>
            ${adminBtns}
          </div>
        </div>
      `;
    }).join('') || `<div style="grid-column:1/-1;text-align:center;padding:30px;color:#94A3B8;font-size:14px;">No subjects match "${esc(state.searchQuery)}".</div>`;

    const logoSrc = String(window.EGD_APP_CHANNEL || '').toLowerCase() === 'developer'
      ? 'icons/gtu-sem1-dev-icon-192.png'
      : 'icons/gtu-sem1-icon-192.png';
    const headerTitle = String(window.EGD_APP_CHANNEL || '').toLowerCase() === 'developer'
      ? 'GTU STUDY SEM 1 DEVELOPER'
      : APP_NAME;
    const bNav = window.GTU_ADMIN_MONETIZATION ? window.GTU_ADMIN_MONETIZATION.renderBottomNav('subjects') : '';

    ov.innerHTML = `
      <div class="gtu-shell" style="padding-bottom:108px;">
        <div class="gtu-topbar">
          <div style="display:flex;align-items:center;gap:10px;min-width:0;">
            <img src="${esc(logoSrc)}" alt="${esc(headerTitle)}" style="width:38px;height:38px;border-radius:11px;border:1px solid rgba(56,189,248,0.35);flex-shrink:0;" onerror="this.style.display='none'" />
            <div style="min-width:0;">
              <div style="font-size:14.5px;font-weight:900;letter-spacing:0.2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(headerTitle)}</div>
              <div style="font-size:10.5px;color:#94A3B8;font-weight:700;">GTU NEP-2024 • All 6 Subjects</div>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
            ${isDev ? `<button class="gtu-icon-btn" style="border-color:rgba(245,158,11,0.55);color:#FCD34D;" title="Developer Dashboard" id="gtuTopAdminBtn">🛠️</button>` : proBadge}
            <button class="gtu-icon-btn" title="Notifications" id="gtuBellBtn">🔔</button>
            <button class="gtu-icon-btn" title="Share App" id="gtuShareBtn">↗</button>
          </div>
        </div>

        <div class="gtu-banner" style="background:${banner.grad};">
          <div class="gtu-badge" style="background:rgba(255,255,255,0.16);color:#F8FAFC;margin-bottom:8px;">${esc(banner.badge)}</div>
          <div style="font-size:20px;font-weight:900;line-height:1.2;">${esc(banner.title)}</div>
          <div style="font-size:12.5px;color:#E2E8F0;margin-top:6px;line-height:1.45;max-width:600px;">${esc(banner.sub)}</div>
          <div style="margin-top:12px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <button class="gtu-icon-btn" style="background:#FACC15;color:#0F172A;border:none;padding:8px 14px;" id="gtuBannerCta">${esc(banner.actionLabel)}</button>
            <div class="gtu-dots">${BANNERS.map((_, i) => `<button class="gtu-dot ${i === state.bannerIndex ? 'active' : ''}" data-dot="${i}" aria-label="Slide ${i + 1}"></button>`).join('')}</div>
          </div>
        </div>

        <div style="position:relative;">
          <span style="position:absolute;left:14px;top:50%;transform:translateY(-50%);font-size:15px;opacity:0.75;">🔍</span>
          <input id="gtuSearchInp" class="gtu-search" placeholder="Search subjects (EGD, PPS, BEE), codes (BE01000061), or chapters..." value="${esc(state.searchQuery)}" />
        </div>

        ${adminBar}

        <div id="gtuOpenMaths1QuizHome" class="gtu-banner" style="margin:14px 0 6px;padding:13px 16px;cursor:pointer;background:linear-gradient(135deg,#312E81 0%,#831843 58%,#0F172A 100%);border-color:rgba(236,72,153,0.48);">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <div style="min-width:0;">
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px;">
                <span class="gtu-badge" style="background:rgba(236,72,153,0.28);color:#FBCFE8;">NEW • LIVE RANKING</span>
                <span class="gtu-badge gtu-free">233 UNIQUE Qs</span>
              </div>
              <div style="font-size:15px;font-weight:900;color:#F8FAFC;">🧠 Maths 1 ક્વિઝ &amp; લાઇવ લીડરબોર્ડ</div>
              <div style="font-size:11.5px;color:#E2E8F0;margin-top:2px;">5 Chapters + Full Syllabus • Stacked KaTeX • Anti-Refresh Timer</div>
            </div>
            <button class="gtu-icon-btn" style="background:#EC4899;color:#FDF2F8;border:none;padding:9px 14px;font-weight:900;">Start Quiz →</button>
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;margin:16px 2px 0;">
          <div style="font-size:14px;font-weight:900;color:#E2E8F0;">All Subjects (${visibleSubs.length})</div>
          <div style="font-size:11px;color:#94A3B8;font-weight:700;">Tap EGD for Full Drafting Studio</div>
        </div>

        <div id="gtuSubjectsGrid" class="gtu-grid">${cardsHtml}</div>
      </div>
      ${bNav}
    `;

    if (window.GTU_ADMIN_MONETIZATION) window.GTU_ADMIN_MONETIZATION.bindBottomNav(ov);
    ov.querySelector('#gtuOpenMaths1QuizHome')?.addEventListener('click', (e) => {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      pauseBannerCarousel();
      state.view = 'QUIZ';
      if (window.GTU_MATHS1_QUIZ) window.GTU_MATHS1_QUIZ.openMaths1QuizHub();
      else toast('Maths 1 Quiz module loading...');
    });
    ov.querySelector('#gtuTopAdminBtn')?.addEventListener('click', () => {
      if (window.GTU_ADMIN_MONETIZATION) window.GTU_ADMIN_MONETIZATION.openDeveloperDashboard('pro_control');
    });
    ov.querySelector('#gtuBellBtn')?.addEventListener('click', () => {
      if (window.egdNotifications && typeof window.egdNotifications.openNotificationModal === 'function') {
        window.egdNotifications.openNotificationModal();
      } else { toast('Notifications opening...'); }
    });
    ov.querySelector('#gtuShareBtn')?.addEventListener('click', shareApp);
    ov.querySelector('#gtuTopProBtn')?.addEventListener('click', () => promptUpgrade(APP_NAME + ' PRO'));
    ov.querySelector('#gtuBannerCta')?.addEventListener('click', () => banner.action());
    ov.querySelectorAll('[data-dot]').forEach((b) => {
      b.onclick = () => { state.bannerIndex = Number(b.dataset.dot); renderSubjectsHome(); };
    });
    const searchEl = ov.querySelector('#gtuSearchInp');
    if (searchEl) {
      searchEl.oninput = () => {
        state.searchQuery = searchEl.value;
        const pos = searchEl.selectionStart;
        renderSubjectsHome();
        const next = document.getElementById('gtuSearchInp');
        if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch (_) {} }
      };
    }
    ov.querySelectorAll('[data-open-sub]').forEach((el) => {
      el.onclick = (e) => { e.stopPropagation(); openSubject(el.dataset.openSub); };
    });
    ov.querySelectorAll('[data-syllabus-sub]').forEach((el) => {
      el.onclick = (e) => { e.stopPropagation(); openSyllabusPdf(getSubject(el.dataset.syllabusSub)); };
    });

    if (isDev) {
      ov.querySelector('#gtuAddSubjectBtn')?.addEventListener('click', () => openSubjectModal(null));
      ov.querySelector('#gtuQuickPublishBtn')?.addEventListener('click', () => openContentModal(null, '', ''));
      ov.querySelector('#gtuReseedBtn')?.addEventListener('click', async () => {
        const res = await workerReq('/api/admin/subjects/seed', 'POST', { force: true });
        if (res.ok) {
          toast(`Seeded ${res.data.subjectsSeeded} subject(s), ${res.data.chaptersSeeded} chapter(s).`);
          syncCatalogAndContent(true);
        } else toast('❌ ' + (res.data.error || 'Deploy Worker to seed Firestore.'));
      });
      ov.querySelectorAll('[data-sub-pub]').forEach((b) => {
        b.onclick = () => toggleSubjectFlag(b.dataset.subPub, 'isPublished');
      });
      ov.querySelectorAll('[data-sub-lock]').forEach((b) => {
        b.onclick = () => toggleSubjectFlag(b.dataset.subLock, 'isLocked');
      });
      ov.querySelectorAll('[data-sub-edit]').forEach((b) => {
        b.onclick = () => openSubjectModal(getSubject(b.dataset.subEdit));
      });
      ov.querySelectorAll('[data-sub-del]').forEach((b) => {
        b.onclick = () => deleteSubject(b.dataset.subDel);
      });
    }
  }

  function renderSubjectChapters() {
    const ov = ensureShell();
    const sub = getSubject(state.selectedSubjectId);
    if (!sub) { openSubjectsHomeScreen(); return; }
    if (sub.subjectId === 'egd') { renderEgdSubjectPage(); return; }
    const isDev = isVerifiedDeveloper();
    const chapters = getSubjectChapters(sub.subjectId);

    const rowsHtml = chapters.map((ch) => {
      const pubItems = getItemsForChapter(sub.subjectId, ch, { publishedOnly: true });
      const allChItems = isDev ? getItemsForChapter(sub.subjectId, ch) : pubItems;
      const draftCount = Math.max(0, allChItems.length - pubItems.length);
      const isExpanded = isDev && Boolean(state.expandedChapters[ch.chapterId]);
      const badge = !ch.isPublished
        ? `<span class="gtu-badge gtu-draft">DRAFT</span>`
        : (isItemLocked(ch) ? `<span class="gtu-badge gtu-pro">🔒 PRO</span>` : `<span class="gtu-badge gtu-free">FREE</span>`);
      const countTxt = isDev
        ? `${pubItems.length} published${draftCount ? ` • ${draftCount} draft` : ''}`
        : `${pubItems.length} item${pubItems.length === 1 ? '' : 's'}`;
      const chBusyPub = Boolean(state.busyKeys[`ch_pub_${ch.chapterId}`]);
      const chBusyLock = Boolean(state.busyKeys[`ch_lock_${ch.chapterId}`]);
      const chBusyDel = Boolean(state.busyKeys[`ch_del_${ch.chapterId}`]);
      const adminRow = isDev ? `
        <div class="gtu-admin-row" onclick="event.stopPropagation()">
          <button type="button" class="gtu-mini-btn" data-ch-pub="${esc(ch.chapterId)}" ${chBusyPub ? 'disabled' : ''}>${chBusyPub ? '...' : (ch.isPublished ? 'Unpublish' : 'Publish')}</button>
          <button type="button" class="gtu-mini-btn" data-ch-lock="${esc(ch.chapterId)}" ${chBusyLock ? 'disabled' : ''}>${chBusyLock ? '...' : (isItemLocked(ch) ? 'Unlock' : 'Lock Pro')}</button>
          <button type="button" class="gtu-mini-btn" data-ch-edit="${esc(ch.chapterId)}">Edit</button>
          <button type="button" class="gtu-mini-btn danger" data-ch-del="${esc(ch.chapterId)}" ${chBusyDel ? 'disabled' : ''}>${chBusyDel ? '...' : 'Delete'}</button>
        </div>
      ` : '';
      const expandedPanel = isExpanded ? `
        <div onclick="event.stopPropagation()" style="margin-top:10px;padding-top:10px;border-top:1px solid rgba(148,163,184,0.18);display:flex;flex-direction:column;gap:8px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <span style="font-size:11px;font-weight:800;color:#7DD3FC;">Content in CH ${esc(ch.chapterNumber)} (${allChItems.length})</span>
            <button type="button" class="gtu-mini-btn primary" data-ch-add-cnt="${esc(ch.chapterId)}">+ Add Item</button>
          </div>
          ${allChItems.map((it) => {
            const itPub = isItemPublished(it);
            const itLock = isItemLocked(it);
            const itBusy = Boolean(state.busyKeys[`it_pub_${it.contentId}`] || state.busyKeys[`it_lock_${it.contentId}`] || state.busyKeys[`it_del_${it.contentId}`]);
            return `
              <div style="background:rgba(2,6,23,0.68);border:1px solid rgba(148,163,184,0.16);border-radius:11px;padding:9px 10px;">
                <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-bottom:4px;">
                  <span class="gtu-badge gtu-code" style="font-size:9px;">${esc(inferTab(it).toUpperCase())}</span>
                  ${itPub ? `<span class="gtu-badge gtu-free" style="font-size:9px;">PUBLISHED</span>` : `<span class="gtu-badge gtu-draft" style="font-size:9px;">DRAFT</span>`}
                  ${itLock ? `<span class="gtu-badge gtu-pro" style="font-size:9px;">PRO</span>` : `<span class="gtu-badge gtu-code" style="font-size:9px;">FREE</span>`}
                </div>
                <div style="font-size:12.5px;font-weight:800;color:#F8FAFC;">${esc(it.title)}</div>
                ${it.statement ? `<div style="font-size:11px;color:#94A3B8;margin-top:2px;">${esc(it.statement).slice(0, 90)}</div>` : ''}
                <div class="gtu-admin-row" style="margin-top:6px;">
                  <button type="button" class="gtu-mini-btn" data-it-pub="${esc(it.contentId)}" ${itBusy ? 'disabled' : ''}>${itPub ? 'Unpublish' : 'Publish'}</button>
                  <button type="button" class="gtu-mini-btn" data-it-lock="${esc(it.contentId)}" ${itBusy ? 'disabled' : ''}>${itLock ? 'Unlock' : 'Lock Pro'}</button>
                  <button type="button" class="gtu-mini-btn" data-it-edit="${esc(it.contentId)}" data-it-ch="${esc(ch.chapterId)}">Edit</button>
                  <button type="button" class="gtu-mini-btn danger" data-it-del="${esc(it.contentId)}" ${itBusy ? 'disabled' : ''}>Delete</button>
                </div>
              </div>
            `;
          }).join('') || `<div style="font-size:11.5px;color:#94A3B8;padding:4px 0;">No items in this chapter yet. Tap "+ Add Item".</div>`}
        </div>
      ` : '';
      return `
        <div class="gtu-ch-row" style="--sub-accent:${esc(sub.accent)};flex-direction:column;align-items:stretch;" data-open-ch="${esc(ch.chapterId)}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
            <div style="min-width:0;flex:1;">
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
                <span class="gtu-badge gtu-code">CH ${esc(ch.chapterNumber)}</span>
                ${badge}
                <span style="font-size:11px;color:#94A3B8;font-weight:700;">${esc(countTxt)}</span>
              </div>
              <div style="font-size:14px;font-weight:800;color:#F8FAFC;line-height:1.35;">${esc(ch.title)}</div>
              ${ch.description ? `<div style="font-size:11.5px;color:#94A3B8;margin-top:2px;">${esc(ch.description)}</div>` : ''}
              ${ch.syllabusRef ? `<div style="font-size:10.5px;color:#7DD3FC;margin-top:2px;">Ref: ${esc(ch.syllabusRef)}</div>` : ''}
              ${adminRow}
            </div>
            ${isDev
              ? `<button type="button" class="gtu-icon-btn" style="padding:6px 10px;font-size:14px;flex-shrink:0;" title="Expand / Collapse chapter items" data-ch-expand="${esc(ch.chapterId)}">${isExpanded ? '▾' : '▸'}</button>`
              : `<span style="font-size:18px;color:#64748B;">›</span>`}
          </div>
          ${expandedPanel}
        </div>
      `;
    }).join('') || `<div style="text-align:center;padding:28px;color:#94A3B8;">No chapters added yet.</div>`;

    const archivedChs = isDev ? (state.archivedChapters || []).filter((c) => normSubjectId(c.subjectId) === sub.subjectId) : [];
    const archivedCnt = isDev ? (state.archivedContent || []).filter((it) => resolveItemSubjectId(it) === sub.subjectId) : [];
    const totalArchived = archivedChs.length + archivedCnt.length;
    const archivedTrayHtml = isDev && totalArchived > 0 ? `
      <div class="gtu-res-card" style="margin-top:16px;border-color:rgba(245,158,11,0.35);">
        <div style="display:flex;align-items:center;justify-content:space-between;cursor:pointer;" id="gtuToggleArchivedBtn">
          <div style="font-size:13px;font-weight:900;color:#FCD34D;">🗄️ Archived / Deleted Records (${totalArchived})</div>
          <span style="font-size:13px;color:#FCD34D;">${state.showArchivedTray ? '▾ Hide' : '▸ Show'}</span>
        </div>
        ${state.showArchivedTray ? `
          <div style="margin-top:10px;display:flex;flex-direction:column;gap:8px;">
            ${archivedChs.map((c) => `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;border-radius:10px;background:rgba(2,6,23,0.6);">
                <div style="min-width:0;">
                  <div style="font-size:12px;font-weight:800;color:#E2E8F0;">[CH ${esc(c.chapterNumber)}] ${esc(c.title)}</div>
                  <div style="font-size:10.5px;color:#94A3B8;">Archived Chapter</div>
                </div>
                <button type="button" class="gtu-mini-btn primary" data-restore-ch="${esc(c.chapterId)}">↩ Restore</button>
              </div>
            `).join('')}
            ${archivedCnt.map((it) => `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 10px;border-radius:10px;background:rgba(2,6,23,0.6);">
                <div style="min-width:0;">
                  <div style="font-size:12px;font-weight:800;color:#E2E8F0;">${esc(it.title)}</div>
                  <div style="font-size:10.5px;color:#94A3B8;">Archived ${esc(inferTab(it).toUpperCase())} • Files preserved</div>
                </div>
                <button type="button" class="gtu-mini-btn primary" data-restore-it="${esc(it.contentId)}">↩ Restore</button>
              </div>
            `).join('')}
          </div>
        ` : ''}
      </div>
    ` : '';

    const allSubPub = getItemsForSubject(sub.subjectId, { publishedOnly: true });
    const unmatchedItems = getUnmatchedItemsForSubject(sub.subjectId, chapters, { publishedOnly: !isDev });
    const unmatchedCardHtml = unmatchedItems.length > 0 ? `
      <div class="gtu-ch-row" style="--sub-accent:${esc(sub.accent)};border-color:${esc(sub.accent)}66;" data-open-ch="__unmatched_material__">
        <div style="min-width:0;flex:1;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
            <span class="gtu-badge" style="background:${esc(sub.accent)}33;color:#F8FAFC;border:1px solid ${esc(sub.accent)}88;">MATERIAL</span>
            <span class="gtu-badge gtu-free">PUBLISHED</span>
            <span style="font-size:11px;color:#CBD5E1;font-weight:700;">${unmatchedItems.length} item${unmatchedItems.length === 1 ? '' : 's'}</span>
          </div>
          <div style="font-size:14px;font-weight:900;color:#F8FAFC;">📚 Material &amp; Additional Resources</div>
          <div style="font-size:11.5px;color:#94A3B8;margin-top:2px;">All published ${esc(sub.shortName)} study materials, PDFs, notes &amp; legacy items.</div>
        </div>
        <span style="font-size:18px;color:#7DD3FC;">›</span>
      </div>
    ` : '';

    const bNav = window.GTU_ADMIN_MONETIZATION ? window.GTU_ADMIN_MONETIZATION.renderBottomNav('subjects') : '';
    ov.innerHTML = `
      <div class="gtu-shell" style="padding-bottom:108px;">
        <div class="gtu-topbar">
          <div style="display:flex;align-items:center;gap:6px;">
            <button type="button" class="gtu-back-pill" id="gtuBackSubsBtn">← All Subjects</button>
            <button type="button" class="gtu-icon-btn" id="gtuSyncSubBtn" title="Sync latest content" style="padding:6px 9px;font-size:12px;">🔄</button>
          </div>
          <div style="text-align:right;min-width:0;">
            <div style="font-size:14.5px;font-weight:900;color:#F8FAFC;">${esc(sub.icon)} ${esc(sub.shortName)}</div>
            <div style="font-size:10.5px;color:#94A3B8;">${esc(sub.code)}</div>
          </div>
        </div>

        <div class="gtu-banner" style="background:linear-gradient(135deg,#0F172A 0%,${esc(sub.accent)}44 100%);border-color:${esc(sub.accent)}66;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <div>
              <div class="gtu-badge gtu-code" style="margin-bottom:6px;">OFFICIAL GTU SYLLABUS • ${esc(sub.code)}</div>
              <div style="font-size:19px;font-weight:900;">${esc(sub.name)}</div>
              <div style="font-size:12px;color:#CBD5E1;margin-top:4px;">${chapters.length} Chapters${allSubPub.length ? ` • ${allSubPub.length} Published Material${allSubPub.length === 1 ? '' : 's'}` : ' • Notes, PYQs, Lab &amp; Video Lectures'}</div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              ${allSubPub.length > 0 ? `<button type="button" class="gtu-icon-btn" style="background:rgba(16,185,129,0.2);color:#6EE7B7;border-color:rgba(16,185,129,0.5);padding:9px 12px;" id="gtuOpenAllSubMatBtn">📚 Material (${allSubPub.length})</button>` : ''}
              <button type="button" class="gtu-icon-btn" style="background:rgba(56,189,248,0.18);color:#BAE6FD;border-color:rgba(56,189,248,0.5);padding:9px 12px;" id="gtuAskSubAiBtn">🤖 AI Doubt</button>
              ${(sub.syllabusPdfUrl || sub.localSyllabusPath) ? `<button type="button" class="gtu-icon-btn" style="background:${esc(sub.accent)};color:#041221;border:none;padding:9px 14px;" id="gtuOpenSubSyllabus">📄 Syllabus PDF</button>` : ''}
            </div>
          </div>
        </div>

        ${isDev ? `
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
            <button type="button" class="gtu-mini-btn primary" style="padding:8px 12px;font-size:12px;" id="gtuAddChBtn">+ Add New Chapter</button>
            <button type="button" class="gtu-mini-btn primary" style="padding:8px 12px;font-size:12px;" id="gtuAddSubContentBtn">+ Publish Content in ${esc(sub.shortName)}</button>
          </div>
        ` : ''}

        ${sub.subjectId === 'maths' ? `
          <div id="gtuOpenMaths1QuizSub" class="gtu-banner" style="margin:0 0 14px;padding:14px 16px;cursor:pointer;background:linear-gradient(135deg,#312E81 0%,#831843 58%,#0F172A 100%);border-color:rgba(236,72,153,0.5);">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
              <div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px;">
                  <span class="gtu-badge" style="background:rgba(236,72,153,0.28);color:#FBCFE8;">QUIZ &amp; LIVE AUTO-RANK</span>
                  <span class="gtu-badge gtu-free">48+81+67+24+13 = 233 Qs</span>
                </div>
                <div style="font-size:15.5px;font-weight:900;color:#F8FAFC;">🧠 GTU Study - Sem 1 Maths 1 Quiz</div>
                <div style="font-size:11.5px;color:#E2E8F0;margin-top:2px;">5 Chapter Quizzes + Full Syllabus Master Test • KaTeX Step-by-Step Solutions</div>
              </div>
              <button type="button" class="gtu-icon-btn" style="background:#EC4899;color:#FDF2F8;border:none;padding:9px 14px;font-weight:900;">Open Quizzes →</button>
            </div>
          </div>
        ` : ''}

        ${rowsHtml}
        ${unmatchedCardHtml}
        ${archivedTrayHtml}
      </div>
      ${bNav}
    `;
    if (window.GTU_ADMIN_MONETIZATION) window.GTU_ADMIN_MONETIZATION.bindBottomNav(ov);

    ov.querySelector('#gtuOpenMaths1QuizSub')?.addEventListener('click', (e) => {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      pauseBannerCarousel();
      state.view = 'QUIZ';
      if (window.GTU_MATHS1_QUIZ) window.GTU_MATHS1_QUIZ.openMaths1QuizHub();
      else toast('Maths 1 Quiz module loading...');
    });
    ov.querySelector('#gtuBackSubsBtn').onclick = openSubjectsHomeScreen;
    ov.querySelector('#gtuSyncSubBtn')?.addEventListener('click', () => syncCatalogAndContent(true));
    ov.querySelector('#gtuOpenAllSubMatBtn')?.addEventListener('click', () => openChapter(sub.subjectId, '__all_material__'));
    ov.querySelector('#gtuAskSubAiBtn')?.addEventListener('click', () => {
      if (window.GTU_AI_TUTOR && typeof window.GTU_AI_TUTOR.open === 'function') window.GTU_AI_TUTOR.open({ subjectId: sub.subjectId });
      else if (typeof window.openEgdAiModal === 'function') window.openEgdAiModal('', { subjectId: sub.subjectId });
    });
    ov.querySelector('#gtuOpenSubSyllabus')?.addEventListener('click', () => openSyllabusPdf(sub));
    ov.querySelectorAll('[data-open-ch]').forEach((el) => {
      el.onclick = () => openChapter(sub.subjectId, el.dataset.openCh);
    });
    if (isDev) {
      ov.querySelector('#gtuAddChBtn')?.addEventListener('click', () => openChapterModal(sub.subjectId, null));
      ov.querySelector('#gtuAddSubContentBtn')?.addEventListener('click', () => openContentModal(null, sub.subjectId, chapters[0]?.chapterId || ''));
      ov.querySelectorAll('[data-ch-expand]').forEach((b) => {
        b.onclick = (e) => {
          if (e) { e.preventDefault(); e.stopPropagation(); }
          const cid = b.dataset.chExpand;
          state.expandedChapters[cid] = !state.expandedChapters[cid];
          renderSubjectChapters();
        };
      });
      ov.querySelectorAll('[data-ch-add-cnt]').forEach((b) => {
        b.onclick = (e) => { if (e) e.stopPropagation(); openContentModal(null, sub.subjectId, b.dataset.chAddCnt); };
      });
      ov.querySelectorAll('[data-ch-pub]').forEach((b) => {
        b.onclick = (e) => { if (e) e.stopPropagation(); toggleChapterFlag(b.dataset.chPub, 'isPublished'); };
      });
      ov.querySelectorAll('[data-ch-lock]').forEach((b) => {
        b.onclick = (e) => { if (e) e.stopPropagation(); toggleChapterFlag(b.dataset.chLock, 'isLocked'); };
      });
      ov.querySelectorAll('[data-ch-edit]').forEach((b) => {
        b.onclick = (e) => { if (e) e.stopPropagation(); openChapterModal(sub.subjectId, state.chapters.find((c) => c.chapterId === b.dataset.chEdit)); };
      });
      ov.querySelectorAll('[data-ch-del]').forEach((b) => {
        b.onclick = (e) => { if (e) e.stopPropagation(); deleteChapter(b.dataset.chDel); };
      });
      // Inline expanded content actions
      ov.querySelectorAll('[data-it-pub]').forEach((b) => {
        b.onclick = (e) => { if (e) e.stopPropagation(); toggleContentFlag(b.dataset.itPub, 'isPublished'); };
      });
      ov.querySelectorAll('[data-it-lock]').forEach((b) => {
        b.onclick = (e) => { if (e) e.stopPropagation(); toggleContentFlag(b.dataset.itLock, 'isLocked'); };
      });
      ov.querySelectorAll('[data-it-edit]').forEach((b) => {
        b.onclick = (e) => { if (e) e.stopPropagation(); openContentModal(state.contentItems.find((i) => i.contentId === b.dataset.itEdit), sub.subjectId, b.dataset.itCh || ''); };
      });
      ov.querySelectorAll('[data-it-del]').forEach((b) => {
        b.onclick = (e) => { if (e) e.stopPropagation(); deleteContentItem(b.dataset.itDel); };
      });
      ov.querySelector('#gtuToggleArchivedBtn')?.addEventListener('click', () => {
        state.showArchivedTray = !state.showArchivedTray;
        renderSubjectChapters();
      });
      ov.querySelectorAll('[data-restore-ch]').forEach((b) => {
        b.onclick = (e) => { if (e) e.stopPropagation(); restoreChapter(b.dataset.restoreCh); };
      });
      ov.querySelectorAll('[data-restore-it]').forEach((b) => {
        b.onclick = (e) => { if (e) e.stopPropagation(); restoreContentItem(b.dataset.restoreIt); };
      });
    }
  }

  function renderChapterContent() {
    const ov = ensureShell();
    const sub = getSubject(state.selectedSubjectId);
    const isVirtual = state.selectedChapterId === '__all_material__' || state.selectedChapterId === '__unmatched_material__';
    const ch = isVirtual
      ? {
          chapterId: state.selectedChapterId,
          subjectId: sub ? sub.subjectId : state.selectedSubjectId,
          chapterNumber: 'MAT',
          title: state.selectedChapterId === '__all_material__'
            ? `All Published Material — ${sub ? sub.shortName : ''}`
            : `Material & Additional Resources — ${sub ? sub.shortName : ''}`,
          isPublished: true,
          isLocked: false,
          isVirtualAll: state.selectedChapterId === '__all_material__',
          isVirtualUnmatched: state.selectedChapterId === '__unmatched_material__'
        }
      : state.chapters.find((c) => c.chapterId === state.selectedChapterId && normSubjectId(c.subjectId) === (sub ? sub.subjectId : ''));
    if (sub && sub.subjectId === 'egd' && ch && !isVirtual && !isItemDeleted(ch)) { renderEgdChapterContent(); return; }
    if (!sub || !ch || isItemDeleted(ch)) {
      toast('This chapter is no longer available.');
      if (sub && !isItemDeleted(sub)) openSubject(sub.subjectId);
      else openSubjectsHomeScreen();
      return;
    }
    const isDev = isVerifiedDeveloper();
    const allItems = getItemsForChapter(sub.subjectId, ch);
    const filtered = state.contentTab === 'all' ? allItems : allItems.filter((it) => inferTab(it) === state.contentTab);

    const tabs = [
      { id: 'all', label: `All (${allItems.length})` },
      { id: 'notes', label: `Notes / PDF (${allItems.filter((i) => inferTab(i) === 'notes').length})` },
      { id: 'pyq', label: `PYQ Papers (${allItems.filter((i) => inferTab(i) === 'pyq').length})` },
      { id: 'lab', label: `Lab / Assignments (${allItems.filter((i) => inferTab(i) === 'lab').length})` },
      { id: 'videos', label: `Videos (${allItems.filter((i) => inferTab(i) === 'videos').length})` }
    ];

    const itemsHtml = filtered.map((it) => {
      const tab = inferTab(it);
      const url = it.fileUrl || it.attachmentUrl || '';
      const ytId = tab === 'videos' ? getYouTubeEmbedId(url) : '';
      const itPub = isItemPublished(it);
      const itLock = isItemLocked(it);
      const badge = !itPub
        ? `<span class="gtu-badge gtu-draft">DRAFT</span>`
        : (itLock ? `<span class="gtu-badge gtu-pro">🔒 PRO</span>` : `<span class="gtu-badge gtu-free">FREE</span>`);
      const isLegacy = String(url).includes('firebasestorage.googleapis.com');
      const provBadge = ytId ? 'YouTube' : (String(url).includes('res.cloudinary.com') ? 'Cloudinary' : (isLegacy ? 'Legacy Cloud' : (String(url).includes('github') ? 'GitHub PDF' : (url ? 'Link' : 'Text'))));
      const preview = ytId
        ? `<div style="margin-top:10px;border-radius:12px;overflow:hidden;background:#020617;aspect-ratio:16/9;"><iframe src="https://www.youtube-nocookie.com/embed/${esc(ytId)}" style="width:100%;height:100%;border:0;" allowfullscreen loading="lazy"></iframe></div>`
        : (it.thumbnailUrl && /\.(png|jpe?g|webp|gif)|\/image\/upload\//i.test(it.thumbnailUrl) && !/\.pdf/i.test(it.thumbnailUrl)
            ? `<img src="${esc(it.thumbnailUrl)}" alt="${esc(it.title)}" style="margin-top:10px;width:100%;max-height:220px;object-fit:contain;border-radius:10px;background:#020617;" loading="lazy" />`
            : '');
      const busy = Boolean(state.busyKeys[`it_pub_${it.contentId}`] || state.busyKeys[`it_lock_${it.contentId}`] || state.busyKeys[`it_del_${it.contentId}`]);
      const adminRow = isDev ? `
        <div class="gtu-admin-row" style="margin-top:10px;">
          <button type="button" class="gtu-mini-btn" data-it-pub="${esc(it.contentId)}" ${busy ? 'disabled' : ''}>${itPub ? 'Unpublish' : 'Publish'}</button>
          <button type="button" class="gtu-mini-btn" data-it-lock="${esc(it.contentId)}" ${busy ? 'disabled' : ''}>${itLock ? 'Unlock' : 'Lock Pro'}</button>
          <button type="button" class="gtu-mini-btn" data-it-edit="${esc(it.contentId)}">Edit</button>
          <button type="button" class="gtu-mini-btn danger" data-it-del="${esc(it.contentId)}" ${busy ? 'disabled' : ''}>Delete</button>
        </div>
      ` : '';
      return `
        <div class="gtu-res-card">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
            <span class="gtu-badge gtu-code">${esc(tab.toUpperCase())}</span>
            <span class="gtu-badge gtu-code">${esc(provBadge)}</span>
            ${badge}
          </div>
          <div style="font-size:15px;font-weight:900;color:#F8FAFC;">${esc(it.title)}</div>
          ${it.statement ? `<div style="font-size:12.5px;color:#CBD5E1;margin-top:5px;line-height:1.45;">${esc(it.statement)}</div>` : ''}
          ${preview}
          ${url ? `<div style="margin-top:10px;"><button type="button" class="gtu-mini-btn primary" style="padding:7px 14px;font-size:12px;" data-open-url="${esc(url)}" data-open-lock="${itLock ? '1' : '0'}" data-open-title="${esc(it.title)}" data-open-kind="${esc(String(it.category || tab).toUpperCase())}">${tab === 'videos' ? '▶ Open Video' : '📄 Open / Download'}</button></div>` : ''}
          ${adminRow}
        </div>
      `;
    }).join('') || `
      <div class="gtu-res-card" style="text-align:center;color:#94A3B8;padding:28px;">
        <div style="font-size:28px;margin-bottom:6px;">📂</div>
        <div style="font-size:14px;font-weight:800;color:#E2E8F0;">No resources in this tab yet</div>
        <div style="font-size:12px;margin-top:4px;">${isDev ? 'Click "+ Publish Content" below to upload via Cloudinary or paste a YouTube / GitHub PDF link.' : 'New Notes, PYQs, Lab sheets, and Videos will appear here as soon as published.'}</div>
      </div>
    `;

    const bNav = window.GTU_ADMIN_MONETIZATION ? window.GTU_ADMIN_MONETIZATION.renderBottomNav('subjects') : '';
    ov.innerHTML = `
      <div class="gtu-shell" style="padding-bottom:108px;">
        <div class="gtu-topbar">
          <button type="button" class="gtu-back-pill" id="gtuBackChBtn">← ${esc(sub.shortName)}</button>
          <span class="gtu-badge gtu-code">${isVirtual ? 'MATERIAL' : `CH ${esc(ch.chapterNumber)}`}</span>
        </div>
        <div style="font-size:18px;font-weight:900;color:#F8FAFC;margin-bottom:6px;">${esc(ch.title)}</div>
        <div class="gtu-tabs">${tabs.map((t) => `<button type="button" class="gtu-tab ${state.contentTab === t.id ? 'active' : ''}" data-tab="${t.id}">${esc(t.label)}</button>`).join('')}</div>
        ${isDev ? `<div style="margin-bottom:12px;"><button type="button" class="gtu-mini-btn primary" style="padding:8px 14px;font-size:12.5px;" id="gtuAddChContentBtn">+ Publish Content (Cloudinary / URL)</button></div>` : ''}
        ${itemsHtml}
      </div>
      ${bNav}
    `;
    if (window.GTU_ADMIN_MONETIZATION) window.GTU_ADMIN_MONETIZATION.bindBottomNav(ov);

    ov.querySelector('#gtuBackChBtn').onclick = () => openSubject(sub.subjectId);
    ov.querySelectorAll('[data-tab]').forEach((b) => {
      b.onclick = () => { state.contentTab = b.dataset.tab; renderChapterContent(); };
    });
    ov.querySelectorAll('[data-open-url]').forEach((b) => {
      b.onclick = () => {
        if (b.dataset.openLock === '1' && !hasProAccess()) { promptUpgrade(b.dataset.openTitle); return; }
        openExternalOrPdf(b.dataset.openUrl, b.dataset.openTitle, { kindHint: b.dataset.openKind || '' });
      };
    });
    if (isDev) {
      const targetChId = isVirtual ? (getSubjectChapters(sub.subjectId)[0]?.chapterId || '') : ch.chapterId;
      ov.querySelector('#gtuAddChContentBtn')?.addEventListener('click', () => openContentModal(null, sub.subjectId, targetChId));
      ov.querySelectorAll('[data-it-pub]').forEach((b) => {
        b.onclick = () => toggleContentFlag(b.dataset.itPub, 'isPublished');
      });
      ov.querySelectorAll('[data-it-lock]').forEach((b) => {
        b.onclick = () => toggleContentFlag(b.dataset.itLock, 'isLocked');
      });
      ov.querySelectorAll('[data-it-edit]').forEach((b) => {
        const itObj = state.contentItems.find((i) => i.contentId === b.dataset.itEdit);
        b.onclick = () => openContentModal(itObj, sub.subjectId, (itObj && itObj.subjectChapterId) || targetChId);
      });
      ov.querySelectorAll('[data-it-del]').forEach((b) => {
        b.onclick = () => deleteContentItem(b.dataset.itDel);
      });
    }
  }

  // ---- ADMIN ACTIONS (STRICTLY VERIFIED DEVELOPER ONLY) ----
  async function toggleSubjectFlag(subjectId, key) {
    const s = getSubject(subjectId);
    if (!s) return;
    const nextVal = !Boolean(s[key]);
    let res = await workerReq('/api/admin/subjects/upsert', 'POST', { subjectId: s.subjectId, [key]: nextVal }).catch(() => ({ ok: false, status: 0, data: {} }));
    const mergedSub = { ...s, [key]: nextVal, updatedAt: new Date().toISOString() };
    if (!res.ok && res.status !== 403) {
      const fb = await persistAdminUpsert('subjects', s.subjectId, mergedSub);
      if (fb.ok) res = { ok: true, data: { subject: mergedSub } };
      else res = { ok: false, data: { error: fb.error || res.data?.error } };
    } else if (res.ok) {
      await mirrorAdminToRtdb('subjects', s.subjectId, mergedSub);
    }
    if (res.ok) {
      s[key] = nextVal;
      saveJsonCache(CATALOG_CACHE_KEY, { subjects: state.subjects, chapters: state.chapters, ts: Date.now() });
      if (state.view === 'SUBJECTS') renderSubjectsHome();
      toast(`Updated ${s.shortName}.`);
    } else toast('❌ ' + (res.data?.error || 'Update failed.'));
  }

  async function deleteSubject(subjectId) {
    if (normSubjectId(subjectId) === 'egd') { toast('Core EGD workspace is protected.'); return; }
    const s = getSubject(subjectId);
    if (!s || !window.confirm(`Remove subject "${s.shortName} — ${s.name}"?`)) return;
    let res = await workerReq('/api/admin/subjects/delete', 'POST', { subjectId: s.subjectId, confirmed: true }).catch(() => ({ ok: false, status: 0, data: {} }));
    if (!res.ok && (res.status === 404 || res.status === 429 || res.status === 0 || res.status >= 500)) {
      const fbFs = await directFsDelete('subjects', s.subjectId);
      const fbRt = await rtdbPatch('subjects', s.subjectId, { subjectId: s.subjectId, __deleted: true });
      if (fbFs.ok || fbRt.ok) res = { ok: true };
    }
    if (res.ok) {
      state.subjects = state.subjects.filter((x) => x.subjectId !== s.subjectId);
      saveJsonCache(CATALOG_CACHE_KEY, { subjects: state.subjects, chapters: state.chapters, ts: Date.now() });
      renderSubjectsHome();
      toast(`Removed ${s.shortName}.`);
    } else toast('❌ ' + (res.data?.error || 'Delete failed.'));
  }

  function refreshActiveCatalogView() {
    if (state.view === 'PYQ_SOLUTION') renderPyqSolutionView();
    else if (state.view === 'CONTENT') renderChapterContent();
    else if (state.view === 'CHAPTERS') renderSubjectChapters();
    else if (state.view === 'SUBJECTS') renderSubjectsHome();
  }

  async function toggleChapterFlag(chapterId, key) {
    const ch = state.chapters.find((c) => c.chapterId === chapterId);
    if (!ch) return;
    const bk = `ch_${key === 'isPublished' ? 'pub' : 'lock'}_${chapterId}`;
    if (state.busyKeys[bk]) return;
    state.busyKeys[bk] = true;
    refreshActiveCatalogView();
    try {
      const nextVal = key === 'isLocked' ? !isItemLocked(ch) : !Boolean(ch[key]);
      const nowIso = new Date().toISOString();
      const body = { subjectId: ch.subjectId, chapterId: ch.chapterId, [key]: nextVal, updatedAt: nowIso };
      if (key === 'isLocked') body.isPro = nextVal;
      let res = await workerReq('/api/admin/subject-chapters/upsert', 'POST', body).catch(() => ({ ok: false, status: 0, data: {} }));
      const merged = { ...ch, ...body };
      if (!res.ok && res.status !== 403) {
        const fb = await persistAdminUpsert('subject_chapters', ch.chapterId, merged);
        if (fb.ok) res = { ok: true, data: { chapter: merged } };
        else res = { ok: false, data: { error: fb.error || res.data?.error } };
      } else if (res.ok) {
        await mirrorAdminToRtdb('subject_chapters', ch.chapterId, merged);
      }
      if (res.ok) {
        ch[key] = nextVal;
        if (key === 'isLocked') ch.isPro = nextVal;
        ch.updatedAt = nowIso;
        saveJsonCache(CATALOG_CACHE_KEY, { subjects: state.subjects, chapters: state.chapters, archivedChapters: state.archivedChapters, ts: Date.now() });
        toast(`Updated ${ch.title}.`);
      } else {
        toast('❌ ' + (res.data?.error || 'Update failed.'));
      }
    } finally {
      delete state.busyKeys[bk];
      refreshActiveCatalogView();
    }
  }

  async function deleteChapter(chapterId) {
    const ch = state.chapters.find((c) => c.chapterId === chapterId);
    if (!ch || !window.confirm(`Archive / delete chapter "${ch.title}"?\nStudents will no longer see it. Existing files & content records stay safe and you can restore it anytime.`)) return;
    const bk = `ch_del_${chapterId}`;
    if (state.busyKeys[bk]) return;
    state.busyKeys[bk] = true;
    refreshActiveCatalogView();
    try {
      const nowIso = new Date().toISOString();
      const archived = { ...ch, isDeleted: true, isArchived: true, __deleted: true, isPublished: false, status: 'archived', deletedAt: nowIso, updatedAt: nowIso };
      let res = await workerReq('/api/admin/subject-chapters/delete', 'POST', { chapterId: ch.chapterId, confirmed: true, softDelete: true }).catch(() => ({ ok: false, status: 0, data: {} }));
      if (!res.ok && res.status !== 403) {
        const fb = await persistAdminUpsert('subject_chapters', ch.chapterId, archived);
        if (fb.ok) res = { ok: true };
      } else if (res.ok) {
        await mirrorAdminToRtdb('subject_chapters', ch.chapterId, archived);
      }
      if (res.ok) {
        state.chapters = state.chapters.filter((x) => x.chapterId !== ch.chapterId);
        state.archivedChapters = [archived, ...(state.archivedChapters || []).filter((x) => x.chapterId !== ch.chapterId)];
        saveJsonCache(CATALOG_CACHE_KEY, { subjects: state.subjects, chapters: state.chapters, archivedChapters: state.archivedChapters, ts: Date.now() });
        toast('Chapter archived safely. Use Archived section to restore.');
      } else {
        toast('❌ ' + (res.data?.error || 'Archive failed.'));
      }
    } finally {
      delete state.busyKeys[bk];
      refreshActiveCatalogView();
    }
  }

  async function restoreChapter(chapterId) {
    const ch = (state.archivedChapters || []).find((c) => c.chapterId === chapterId);
    if (!ch) return;
    const nowIso = new Date().toISOString();
    const restored = { ...ch, isDeleted: false, isArchived: false, __deleted: false, deletedAt: '', isPublished: false, status: 'draft', updatedAt: nowIso };
    let res = await workerReq('/api/admin/subject-chapters/upsert', 'POST', restored).catch(() => ({ ok: false, status: 0, data: {} }));
    if (!res.ok && res.status !== 403) {
      const fb = await persistAdminUpsert('subject_chapters', ch.chapterId, restored);
      if (fb.ok) res = { ok: true, data: { chapter: restored } };
    } else if (res.ok) {
      await mirrorAdminToRtdb('subject_chapters', ch.chapterId, restored);
    }
    if (res.ok) {
      state.archivedChapters = state.archivedChapters.filter((x) => x.chapterId !== ch.chapterId);
      state.chapters.push(restored);
      state.chapters.sort((a, b) => (Number(a.sortOrder || a.chapterNumber || 99) - Number(b.sortOrder || b.chapterNumber || 99)));
      saveJsonCache(CATALOG_CACHE_KEY, { subjects: state.subjects, chapters: state.chapters, archivedChapters: state.archivedChapters, ts: Date.now() });
      renderSubjectChapters();
      toast(`↩ Restored "${ch.title}" as Draft!`);
    } else toast('❌ ' + (res.data?.error || 'Restore failed.'));
  }

  async function toggleContentFlag(contentId, key) {
    const it = state.contentItems.find((x) => x.contentId === contentId);
    if (!it) return;
    const bk = `it_${key === 'isPublished' ? 'pub' : 'lock'}_${contentId}`;
    if (state.busyKeys[bk]) return;
    state.busyKeys[bk] = true;
    refreshActiveCatalogView();
    try {
      const nextVal = key === 'isLocked' ? !isItemLocked(it) : !isItemPublished(it);
      const nowIso = new Date().toISOString();
      const strictSub = resolveItemSubjectId(it);
      if (!strictSub || strictSub === 'uncategorized') {
        toast("⚠️ Item has no valid subject tag. Open Edit and select a target subject first.");
        return;
      }
      const payload = {
        ...it,
        contentId: it.contentId,
        subjectId: strictSub,
        subjectName: it.subjectName || getSubjectNameById(strictSub),
        subjectChapterId: it.subjectChapterId || `${strictSub}_ch${extractChapterNum(it.chapterId) || '1'}`,
        chapterId: String(extractChapterNum(it.chapterId || it.subjectChapterId) || '1'),
        category: it.category || 'NOTES',
        title: it.title || 'Untitled',
        [key]: nextVal,
        notifyStudents: false,
        isDeleted: false,
        isArchived: false,
        __deleted: false,
        preserveExistingFile: true,
        updatedAt: nowIso
      };
      if (key === 'isPublished') {
        payload.published = nextVal;
        payload.status = nextVal ? 'published' : 'draft';
        if (nextVal) payload.publishedAt = it.publishedAt || nowIso;
      }
      if (key === 'isLocked') {
        payload.premiumOnly = nextVal;
        payload.isPro = nextVal;
      }
      const [wRes, rtRes] = await Promise.all([
        workerReq('/api/admin/content/upsert', 'POST', payload).catch(() => ({ ok: false, status: 0, data: {} })),
        mirrorAdminToRtdb('published_content', it.contentId, payload)
      ]);
      let res = wRes;
      if (!wRes.ok && wRes.status !== 403) {
        const fsRes = await directFsMerge('published_content', it.contentId, payload);
        if (rtRes.ok || fsRes.ok) res = { ok: true };
        else res = { ok: false, data: { error: rtRes.error || fsRes.error || wRes.data?.error } };
      }
      if (res.ok) {
        Object.assign(it, payload);
        saveJsonCache(CONTENT_CACHE_KEY, state.contentItems);
        if (typeof window.invalidateEgdCentralContentCache === 'function') window.invalidateEgdCentralContentCache();
        if (rtRes.ok) toast(`✅ Updated "${it.title}" & synced live to ALL students!`);
        else toast(`⚠️ Updated locally/Firestore, but Student RTDB sync failed: ${rtRes.error || rtRes.status}`);
      } else {
        toast('❌ ' + (res.data?.error || rtRes.error || 'Update failed.'));
      }
    } finally {
      delete state.busyKeys[bk];
      refreshActiveCatalogView();
    }
  }

  async function deleteContentItem(contentId) {
    const it = state.contentItems.find((x) => x.contentId === contentId);
    if (!it || !window.confirm(`Archive / delete "${it.title}"?\nStudents will no longer see it. Original file URLs are safely preserved for recovery.`)) return;
    const bk = `it_del_${contentId}`;
    if (state.busyKeys[bk]) return;
    state.busyKeys[bk] = true;
    refreshActiveCatalogView();
    try {
      const nowIso = new Date().toISOString();
      const strictSub = resolveItemSubjectId(it);
      const archived = {
        ...it,
        subjectId: strictSub,
        subjectName: it.subjectName || (strictSub !== 'uncategorized' ? getSubjectNameById(strictSub) : 'Uncategorized'),
        subjectChapterId: it.subjectChapterId || (strictSub !== 'uncategorized' ? `${strictSub}_ch${extractChapterNum(it.chapterId) || '1'}` : String(it.chapterId || '1')),
        isDeleted: true,
        isArchived: true,
        __deleted: true,
        isPublished: false,
        published: false,
        status: 'archived',
        deletedAt: nowIso,
        updatedAt: nowIso
      };
      const [wRes, rtRes] = await Promise.all([
        workerReq('/api/admin/content/delete', 'POST', { contentId: it.contentId, folderId: it.folderId || '', confirmed: true, softDelete: true }).catch(() => ({ ok: false, status: 0, data: {} })),
        mirrorAdminToRtdb('published_content', it.contentId, archived)
      ]);
      let res = wRes;
      if (!wRes.ok && wRes.status !== 403) {
        const fsRes = await directFsMerge('published_content', it.contentId, archived);
        if (rtRes.ok || fsRes.ok) res = { ok: true };
        else res = { ok: false, data: { error: rtRes.error || fsRes.error || wRes.data?.error } };
      }
      if (res.ok) {
        state.contentItems = state.contentItems.filter((x) => x.contentId !== it.contentId);
        state.archivedContent = [archived, ...(state.archivedContent || []).filter((x) => x.contentId !== it.contentId)];
        saveJsonCache(CONTENT_CACHE_KEY, state.contentItems);
        if (typeof window.invalidateEgdCentralContentCache === 'function') window.invalidateEgdCentralContentCache();
        if (rtRes.ok) toast('✅ Item archived & hidden from ALL students.');
        else toast(`⚠️ Archived locally, but Student RTDB sync failed: ${rtRes.error || rtRes.status}`);
      } else {
        toast('❌ ' + (res.data?.error || rtRes.error || 'Archive failed.'));
      }
    } finally {
      delete state.busyKeys[bk];
      refreshActiveCatalogView();
    }
  }

  async function restoreContentItem(contentId) {
    const it = (state.archivedContent || []).find((x) => x.contentId === contentId);
    if (!it) return;
    const nowIso = new Date().toISOString();
    const strictSub = resolveItemSubjectId(it);
    if (!strictSub || strictSub === 'uncategorized') {
      toast("⚠️ Cannot restore uncategorized item without a subject tag. Edit and select a subject first.");
      return;
    }
    const restored = {
      ...it,
      subjectId: strictSub,
      subjectName: it.subjectName || getSubjectNameById(strictSub),
      subjectChapterId: it.subjectChapterId || `${strictSub}_ch${extractChapterNum(it.chapterId) || '1'}`,
      isDeleted: false,
      isArchived: false,
      __deleted: false,
      deletedAt: '',
      isPublished: false,
      published: false,
      status: 'draft',
      updatedAt: nowIso
    };
    const [wRes, rtRes] = await Promise.all([
      workerReq('/api/admin/content/upsert', 'POST', restored).catch(() => ({ ok: false, status: 0, data: {} })),
      mirrorAdminToRtdb('published_content', it.contentId, restored)
    ]);
    let res = wRes;
    if (!wRes.ok && wRes.status !== 403) {
      const fsRes = await directFsMerge('published_content', it.contentId, restored);
      if (rtRes.ok || fsRes.ok) res = { ok: true };
      else res = { ok: false, data: { error: rtRes.error || fsRes.error || wRes.data?.error } };
    }
    if (res.ok) {
      state.archivedContent = state.archivedContent.filter((x) => x.contentId !== it.contentId);
      state.contentItems.unshift(restored);
      saveJsonCache(CONTENT_CACHE_KEY, state.contentItems);
      if (typeof window.invalidateEgdCentralContentCache === 'function') window.invalidateEgdCentralContentCache();
      refreshActiveCatalogView();
      toast(rtRes.ok ? `↩ Restored "${it.title}" as Draft & synced!` : `⚠️ Restored locally, RTDB sync failed: ${rtRes.error || rtRes.status}`);
    } else toast('❌ ' + (res.data?.error || rtRes.error || 'Restore failed.'));
  }

  function closeModal(id) { document.getElementById(id)?.remove(); }

  function openSubjectModal(existing) {
    closeModal('gtuSubjectModal');
    const bg = document.createElement('div');
    bg.id = 'gtuSubjectModal';
    bg.className = 'gtu-modal-bg';
    bg.innerHTML = `
      <div class="gtu-modal">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div style="font-size:16px;font-weight:900;">${existing ? 'Edit Subject' : '+ Add New Subject'}</div>
          <button class="gtu-mini-btn" id="gtuSmClose">✕</button>
        </div>
        <label class="gtu-lbl">Short Name (e.g. EGD, PPS, BME)</label>
        <input id="gtuSmShort" class="gtu-inp" value="${esc(existing?.shortName || '')}" />
        <label class="gtu-lbl">Subject Code (e.g. BE01R00121)</label>
        <input id="gtuSmCode" class="gtu-inp" value="${esc(existing?.code || '')}" />
        <label class="gtu-lbl">Full Subject Name</label>
        <input id="gtuSmName" class="gtu-inp" value="${esc(existing?.name || '')}" />
        <label class="gtu-lbl">Syllabus PDF URL (optional)</label>
        <input id="gtuSmPdf" class="gtu-inp" value="${esc(existing?.syllabusPdfUrl || '')}" placeholder="https://..." />
        <div style="display:flex;gap:10px;">
          <div style="flex:1;"><label class="gtu-lbl">Icon Emoji</label><input id="gtuSmIcon" class="gtu-inp" value="${esc(existing?.icon || '📘')}" /></div>
          <div style="flex:1;"><label class="gtu-lbl">Accent Hex</label><input id="gtuSmAccent" class="gtu-inp" value="${esc(existing?.accent || '#38BDF8')}" /></div>
        </div>
        <div style="display:flex;gap:14px;margin-top:12px;font-size:13px;">
          <label><input type="checkbox" id="gtuSmPub" ${existing ? (existing.isPublished ? 'checked' : '') : 'checked'} /> Published</label>
          <label><input type="checkbox" id="gtuSmLock" ${existing?.isLocked ? 'checked' : ''} /> Pro Locked</label>
        </div>
        <button class="gtu-mini-btn primary" style="width:100%;margin-top:14px;padding:10px;font-size:13.5px;" id="gtuSmSave">Save Subject</button>
      </div>
    `;
    document.body.appendChild(bg);
    bg.querySelector('#gtuSmClose').onclick = () => closeModal('gtuSubjectModal');
    bg.querySelector('#gtuSmSave').onclick = async () => {
      const saveBtn = bg.querySelector('#gtuSmSave');
      const payload = {
        subjectId: existing?.subjectId || bg.querySelector('#gtuSmShort').value.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '_'),
        shortName: bg.querySelector('#gtuSmShort').value.trim().toUpperCase(),
        code: bg.querySelector('#gtuSmCode').value.trim().toUpperCase(),
        name: bg.querySelector('#gtuSmName').value.trim(),
        syllabusPdfUrl: bg.querySelector('#gtuSmPdf').value.trim(),
        icon: bg.querySelector('#gtuSmIcon').value.trim() || '📘',
        accent: bg.querySelector('#gtuSmAccent').value.trim() || '#38BDF8',
        isPublished: bg.querySelector('#gtuSmPub').checked,
        isLocked: bg.querySelector('#gtuSmLock').checked
      };
      if (!payload.shortName || !payload.name) { toast('Enter Short Name and Full Name.'); return; }
      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving...';
      try {
        let res = await workerReq('/api/admin/subjects/upsert', 'POST', payload).catch(() => ({ ok: false, status: 0, data: {} }));
        const merged = { ...(existing || {}), ...payload, sortOrder: existing?.sortOrder ?? (state.subjects.length + 1), updatedAt: new Date().toISOString() };
        if (!res.ok && res.status !== 403) {
          const fb = await persistAdminUpsert('subjects', merged.subjectId, merged);
          if (fb.ok) res = { ok: true, data: { subject: merged } };
          else res = { ok: false, data: { error: fb.error || res.data?.error } };
        } else if (res.ok) {
          await mirrorAdminToRtdb('subjects', merged.subjectId, merged);
        }
        if (res.ok && res.data?.subject) {
          const idx = state.subjects.findIndex((x) => x.subjectId === res.data.subject.subjectId);
          if (idx >= 0) state.subjects[idx] = res.data.subject; else state.subjects.push(res.data.subject);
          saveJsonCache(CATALOG_CACHE_KEY, { subjects: state.subjects, chapters: state.chapters, ts: Date.now() });
          closeModal('gtuSubjectModal');
          renderSubjectsHome();
          toast('✅ Subject saved!');
        } else {
          toast('❌ ' + (res.data?.error || 'Save failed.'));
        }
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Save Subject';
      }
    };
  }

  function openChapterModal(subjectId, existing) {
    closeModal('gtuChapterModal');
    const bg = document.createElement('div');
    bg.id = 'gtuChapterModal';
    bg.className = 'gtu-modal-bg';
    const nextNum = existing?.chapterNumber || (getSubjectChapters(subjectId).length + 1);
    const nextOrder = existing?.sortOrder ?? nextNum;
    const isPubInit = existing ? existing.isPublished !== false : true;
    const isLockInit = existing ? isItemLocked(existing) : false;
    bg.innerHTML = `
      <div class="gtu-modal" onclick="event.stopPropagation()">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div style="font-size:16px;font-weight:900;">${existing ? 'Edit Chapter' : '+ Add New Chapter'}</div>
          <button type="button" class="gtu-mini-btn" id="gtuCmClose">✕</button>
        </div>
        <div style="display:flex;gap:10px;">
          <div style="flex:1;">
            <label class="gtu-lbl">Chapter Number</label>
            <input id="gtuCmNum" type="number" min="1" class="gtu-inp" value="${esc(nextNum)}" />
          </div>
          <div style="flex:1;">
            <label class="gtu-lbl">Display Order</label>
            <input id="gtuCmOrder" type="number" min="1" class="gtu-inp" value="${esc(nextOrder)}" />
          </div>
        </div>
        <label class="gtu-lbl">Subject ID</label>
        <input id="gtuCmSub" class="gtu-inp" value="${esc(existing?.subjectId || subjectId)}" readonly style="opacity:0.75;" />
        <label class="gtu-lbl">Chapter Title</label>
        <input id="gtuCmTitle" class="gtu-inp" value="${esc(existing?.title || '')}" placeholder="Ch ${nextNum}: ..." />
        <label class="gtu-lbl">Description (optional)</label>
        <textarea id="gtuCmDesc" class="gtu-inp" rows="2" placeholder="Brief summary of chapter topics...">${esc(existing?.description || '')}</textarea>
        <label class="gtu-lbl">Syllabus / Unit Reference (optional)</label>
        <input id="gtuCmRef" class="gtu-inp" value="${esc(existing?.syllabusRef || '')}" placeholder="e.g. Unit ${nextNum} / Module ${nextNum}" />
        <div style="display:flex;gap:10px;margin-top:6px;">
          <div style="flex:1;">
            <label class="gtu-lbl">Status</label>
            <select id="gtuCmStatus" class="gtu-inp">
              <option value="published" ${isPubInit ? 'selected' : ''}>Published</option>
              <option value="draft" ${!isPubInit ? 'selected' : ''}>Draft</option>
            </select>
          </div>
          <div style="flex:1;">
            <label class="gtu-lbl">Access</label>
            <select id="gtuCmAccess" class="gtu-inp">
              <option value="free" ${!isLockInit ? 'selected' : ''}>Free</option>
              <option value="pro" ${isLockInit ? 'selected' : ''}>Pro Locked</option>
            </select>
          </div>
        </div>
        <button type="button" class="gtu-mini-btn primary" style="width:100%;margin-top:14px;padding:10px;font-size:13.5px;" id="gtuCmSave">Save Chapter</button>
      </div>
    `;
    document.body.appendChild(bg);
    bg.querySelector('#gtuCmClose').onclick = () => closeModal('gtuChapterModal');
    bg.querySelector('#gtuCmSave').onclick = async () => {
      const saveBtn = bg.querySelector('#gtuCmSave');
      const chNum = Math.max(1, Number(bg.querySelector('#gtuCmNum').value || nextNum) || nextNum);
      const sortOrder = Math.max(1, Number(bg.querySelector('#gtuCmOrder').value || chNum) || chNum);
      const normSub = normSubjectId(existing?.subjectId || subjectId);
      if (!normSub) { toast("⚠️ Valid target subject is required."); return; }
      const chId = existing?.chapterId || `${normSub}_ch${chNum}_${Date.now().toString(36).slice(-4)}`;
      const isPub = bg.querySelector('#gtuCmStatus').value === 'published';
      const isLock = bg.querySelector('#gtuCmAccess').value === 'pro';
      const nowIso = new Date().toISOString();
      const payload = {
        subjectId: normSub,
        chapterId: chId,
        chapterNumber: chNum,
        title: bg.querySelector('#gtuCmTitle').value.trim(),
        description: bg.querySelector('#gtuCmDesc').value.trim(),
        syllabusRef: bg.querySelector('#gtuCmRef').value.trim(),
        sortOrder,
        isPublished: isPub,
        isLocked: isLock,
        isPro: isLock,
        isDeleted: false,
        isArchived: false,
        __deleted: false,
        updatedAt: nowIso
      };
      if (!payload.title) { toast('Chapter title is required.'); return; }
      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving...';
      try {
        let res = await workerReq('/api/admin/subject-chapters/upsert', 'POST', payload).catch(() => ({ ok: false, status: 0, data: {} }));
        if (!res.ok && res.status !== 403) {
          const fb = await persistAdminUpsert('subject_chapters', payload.chapterId, payload);
          if (fb.ok) res = { ok: true, data: { chapter: payload } };
          else res = { ok: false, data: { error: fb.error || res.data?.error } };
        } else if (res.ok) {
          await mirrorAdminToRtdb('subject_chapters', payload.chapterId, payload);
        }
        if (res.ok && res.data?.chapter) {
          const saved = res.data.chapter;
          const idx = state.chapters.findIndex((x) => x.chapterId === saved.chapterId);
          if (idx >= 0) state.chapters[idx] = { ...state.chapters[idx], ...saved };
          else state.chapters.push(saved);
          saveJsonCache(CATALOG_CACHE_KEY, { subjects: state.subjects, chapters: state.chapters, archivedChapters: state.archivedChapters, ts: Date.now() });
          closeModal('gtuChapterModal');
          renderSubjectChapters();
          toast('✅ Chapter saved!');
        } else {
          toast('❌ ' + (res.data?.error || 'Save failed.'));
        }
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = 'Save Chapter';
      }
    };
  }

  function openContentModal(existing, defaultSubId, defaultChId) {
    closeModal('gtuContentModal');
    const bg = document.createElement('div');
    bg.id = 'gtuContentModal';
    bg.className = 'gtu-modal-bg';
    const rawInitialSub = existing ? resolveItemSubjectId(existing) : normSubjectId(defaultSubId);
    const subId = (rawInitialSub && rawInitialSub !== 'uncategorized') ? rawInitialSub : '';
    const subsOpts = [
      `<option value="" ${!subId ? 'selected' : ''}>-- Select Subject (Required) --</option>`,
      ...state.subjects
        .filter((s) => s && !isItemDeleted(s) && normSubjectId(s.subjectId))
        .map((s) => `<option value="${esc(s.subjectId)}" ${s.subjectId === subId ? 'selected' : ''}>${esc(s.shortName)} — ${esc(s.name)}</option>`)
    ].join('');
    const cat = existing?.category || 'NOTES';
    bg.innerHTML = `
      <div class="gtu-modal">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <div style="font-size:16px;font-weight:900;">${existing ? 'Edit Content' : '+ Publish Content (Cloudinary)'}</div>
          <button class="gtu-mini-btn" id="gtuCntClose">✕</button>
        </div>
        <label class="gtu-lbl">Target Subject *</label>
        <select id="gtuCntSub" class="gtu-inp" required>${subsOpts}</select>
        <label class="gtu-lbl">Target Chapter *</label>
        <select id="gtuCntCh" class="gtu-inp"></select>
        <label class="gtu-lbl">Category</label>
        <select id="gtuCntCat" class="gtu-inp">
          <option value="NOTES" ${cat === 'NOTES' || cat === 'THEORY' || cat === 'PDF' ? 'selected' : ''}>Notes / PDF</option>
          <option value="PYQ" ${cat === 'PYQ' ? 'selected' : ''}>PYQ Papers</option>
          <option value="LAB" ${cat === 'LAB' || cat === 'ASSIGNMENT_QUESTION' || cat === 'SHEET_QUESTION' ? 'selected' : ''}>Lab / Assignments</option>
          <option value="VIDEO" ${cat === 'VIDEO' ? 'selected' : ''}>Videos (YouTube Unlisted)</option>
          <option value="IMAGE" ${cat === 'IMAGE' ? 'selected' : ''}>Image / Diagram</option>
        </select>
        <label class="gtu-lbl">Title</label>
        <input id="gtuCntTitle" class="gtu-inp" value="${esc(existing?.title || '')}" placeholder="e.g. Unit 1 Complete Notes PDF" />
        <label class="gtu-lbl">Description (optional)</label>
        <textarea id="gtuCntDesc" class="gtu-inp" rows="2">${esc(existing?.statement || '')}</textarea>
        <label class="gtu-lbl">Upload PDF / Image (Cloudinary Unsigned — Zero Firebase Storage)</label>
        <input id="gtuCntFile" type="file" class="gtu-inp" accept=".pdf,image/*" />
        <div class="gtu-prog"><div id="gtuCntProgBar" class="gtu-prog-bar"></div></div>
        <div id="gtuCntProgTxt" style="font-size:11px;color:#94A3B8;margin-top:4px;">${existing?.fileUrl ? 'Existing file preserved unless you upload/paste a new one.' : 'Ready (upload or paste direct URL below)'}</div>
        <label class="gtu-lbl">OR Paste Direct URL (YouTube / GitHub Releases PDF)</label>
        <input id="gtuCntUrl" class="gtu-inp" value="${esc(existing?.fileUrl || existing?.attachmentUrl || '')}" placeholder="https://..." />
        <label class="gtu-lbl">Optional: Attach Valid Interactive Sheet ID (Leave blank for PDF-only)</label>
        <input id="gtuCntSheetId" class="gtu-inp" value="${esc(existing?.interactiveSheetId || existing?.diagramId || existing?.cadId || existing?.sheetId || '')}" placeholder="e.g. CH4-Q1, SHEET_CH3_Q015, BC-P1 (optional)" />
        <div style="display:flex;gap:14px;margin-top:12px;font-size:13px;">
          <label><input type="checkbox" id="gtuCntPub" ${existing ? (existing.isPublished ? 'checked' : '') : 'checked'} /> Published</label>
          <label><input type="checkbox" id="gtuCntLock" ${existing?.isLocked || existing?.premiumOnly ? 'checked' : ''} /> Pro Locked</label>
        </div>
        <button class="gtu-mini-btn primary" style="width:100%;margin-top:14px;padding:10px;font-size:13.5px;" id="gtuCntSave">${existing ? 'Save Changes' : 'Upload & Publish'}</button>
      </div>
    `;
    document.body.appendChild(bg);
    const subSel = bg.querySelector('#gtuCntSub');
    const chSel = bg.querySelector('#gtuCntCh');
    const populateCh = () => {
      const chosenSub = normSubjectId(subSel.value);
      if (!chosenSub) {
        chSel.innerHTML = `<option value="">-- Select a subject first --</option>`;
        chSel.disabled = true;
        return;
      }
      chSel.disabled = false;
      const chs = getSubjectChapters(chosenSub);
      chSel.innerHTML = chs.map((c) => `<option value="${esc(c.chapterId)}" ${(c.chapterId === (existing?.subjectChapterId || defaultChId)) ? 'selected' : ''}>${esc(c.title)}</option>`).join('');
    };
    subSel.onchange = populateCh;
    populateCh();

    bg.querySelector('#gtuCntClose').onclick = () => closeModal('gtuContentModal');
    bg.querySelector('#gtuCntSave').onclick = async () => {
      const btn = bg.querySelector('#gtuCntSave');
      const chosenSubId = normSubjectId(subSel.value);
      if (!chosenSubId) {
        toast('⚠️ Please explicitly select a target subject before publishing.');
        subSel.focus();
        return;
      }
      const title = bg.querySelector('#gtuCntTitle').value.trim();
      if (!title) { toast('Title is required.'); return; }
      const selectedCh = state.chapters.find((c) => c.chapterId === chSel.value && normSubjectId(c.subjectId) === chosenSubId);
      if (!selectedCh) {
        toast('⚠️ Please select a valid chapter belonging to the chosen subject.');
        chSel.focus();
        return;
      }
      const chosenSubName = getSubjectNameById(chosenSubId);
      const fileInp = bg.querySelector('#gtuCntFile');
      const pickedFile = fileInp?.files?.[0] || null;
      let fileUrl = bg.querySelector('#gtuCntUrl').value.trim();
      let cloudinaryPublicId = existing?.cloudinaryPublicId || '';
      const bar = bg.querySelector('#gtuCntProgBar');
      const txt = bg.querySelector('#gtuCntProgTxt');
      btn.disabled = true;
      btn.textContent = pickedFile ? 'Uploading...' : 'Publishing...';

      try {
        if (pickedFile) {
          const uploader = window.EGD_CLOUDINARY && typeof window.EGD_CLOUDINARY.uploadFile === 'function'
            ? window.EGD_CLOUDINARY.uploadFile
            : (typeof window.uploadDevAttachmentToCloudinary === 'function' ? window.uploadDevAttachmentToCloudinary : null);
          if (uploader) {
            const up = await uploader(pickedFile, {
              onProgress: (pct) => {
                if (bar) bar.style.width = `${pct}%`;
                if (txt) txt.textContent = `Uploading to Cloudinary... ${pct}%`;
              }
            });
            fileUrl = up.secureUrl || up.secure_url || up.fileUrl || up.attachmentUrl || '';
            cloudinaryPublicId = up.publicId || up.public_id || up.cloudinaryPublicId || '';
          } else {
            throw new Error('Cloudinary uploader module not loaded.');
          }
        }
        const catVal = bg.querySelector('#gtuCntCat').value;
        const tabMap = { NOTES: 'notes', PYQ: 'pyq', LAB: 'lab', VIDEO: 'videos', IMAGE: 'notes' };
        const isPub = bg.querySelector('#gtuCntPub').checked;
        const isLock = bg.querySelector('#gtuCntLock').checked;
        const contentId = existing?.contentId || `cnt_${chosenSubId}_${Date.now().toString(36)}`;
        const nowIso = new Date().toISOString();
        const rawAttachedSheetId = String(bg.querySelector('#gtuCntSheetId')?.value || '').trim().toUpperCase();
        if (rawAttachedSheetId && !hasVerifiedCadModel(rawAttachedSheetId)) {
          throw new Error(`Invalid Interactive Sheet ID "${rawAttachedSheetId}". Leave it blank for a PDF-only upload, or enter a valid registered ID (e.g. CH4-Q1, SHEET_CH3_Q015, BC-P1).`);
        }
        const finalFileUrl = fileUrl || existing?.fileUrl || existing?.attachmentUrl || '';
        const sameExistingUrl = Boolean(!pickedFile && (!existing || !fileUrl || fileUrl === (existing?.fileUrl || existing?.attachmentUrl || '')));
        const pickedMime = pickedFile ? String(pickedFile.type || '').toLowerCase() : (sameExistingUrl ? (existing?.mimeType || '') : '');
        const isPdfFinal = isValidPdfResource(finalFileUrl, pickedMime, catVal);
        const existingSteps = Array.isArray(existing?.interactiveSteps) && existing.interactiveSteps.length ? existing.interactiveSteps : null;
        const effectiveSheetId = rawAttachedSheetId || null;
        const hasInteractiveFinal = Boolean(effectiveSheetId || existingSteps);
        const resolvedContentType = (isPdfFinal && hasInteractiveFinal)
          ? 'PDF_AND_INTERACTIVE'
          : (isPdfFinal ? 'PDF' : (hasInteractiveFinal ? 'INTERACTIVE_SHEET' : (catVal === 'VIDEO' ? 'VIDEO' : (catVal === 'IMAGE' ? 'IMAGE' : 'CONTENT'))));
        const payload = {
          contentId,
          subjectId: chosenSubId,
          subjectName: chosenSubName,
          subjectChapterId: selectedCh.chapterId,
          chapterId: String(selectedCh.chapterNumber || '1'),
          category: catVal,
          contentType: resolvedContentType,
          mimeType: isPdfFinal ? 'application/pdf' : (pickedMime || ''),
          pdfUrl: isPdfFinal ? finalFileUrl : '',
          interactiveSheetId: effectiveSheetId,
          diagramId: effectiveSheetId || '',
          cadId: effectiveSheetId || '',
          sheetId: effectiveSheetId || '',
          interactiveSteps: existingSteps,
          interactiveSheetEnabled: hasInteractiveFinal,
          detachInteractiveSheet: !rawAttachedSheetId && !existingSteps && Boolean(existing?.interactiveSheetId || existing?.cadId || existing?.sheetId),
          contentTab: tabMap[catVal] || 'notes',
          title,
          statement: bg.querySelector('#gtuCntDesc').value.trim(),
          fileUrl: finalFileUrl,
          attachmentUrl: finalFileUrl,
          cloudinaryPublicId,
          preserveExistingFile: !pickedFile && Boolean(existing?.fileUrl),
          isPublished: isPub,
          published: isPub,
          status: isPub ? 'published' : 'draft',
          isLocked: isLock,
          premiumOnly: isLock,
          isPro: isLock,
          isDeleted: false,
          isArchived: false,
          __deleted: false,
          notifyStudents: !existing,
          publishedAt: isPub ? (existing?.publishedAt || nowIso) : '',
          createdAt: existing?.createdAt || nowIso,
          updatedAt: nowIso
        };
        const [wRes, rtRes] = await Promise.all([
          workerReq('/api/admin/content/upsert', 'POST', payload).catch(() => ({ ok: false, status: 0, data: {} })),
          mirrorAdminToRtdb('published_content', contentId, payload)
        ]);
        let res = wRes;
        if (!wRes.ok && wRes.status !== 403) {
          const fsRes = await directFsMerge('published_content', contentId, payload);
          if (rtRes.ok || fsRes.ok) res = { ok: true, data: { item: payload } };
          else res = { ok: false, data: { error: rtRes.error || fsRes.error || wRes.data?.error } };
        }
        if (!res.ok) throw new Error(res.data?.error || rtRes.error || 'Publish failed.');
        // NEVER let an older Worker v4.2.2 response overwrite target subjectId, subjectChapterId, chapterId, or publish/lock flags
        const savedItem = res.data?.item
          ? {
              ...res.data.item,
              ...payload,
              contentId: payload.contentId,
              subjectId: payload.subjectId,
              subjectChapterId: payload.subjectChapterId,
              chapterId: payload.chapterId,
              contentTab: payload.contentTab,
              isPublished: payload.isPublished,
              published: payload.published,
              status: payload.status,
              isLocked: payload.isLocked,
              premiumOnly: payload.premiumOnly,
              isPro: payload.isPro,
              isDeleted: false,
              isArchived: false,
              __deleted: false
            }
          : payload;
        const idx = state.contentItems.findIndex((x) => x.contentId === savedItem.contentId);
        if (idx >= 0) state.contentItems[idx] = savedItem;
        else state.contentItems.unshift(savedItem);
        saveJsonCache(CONTENT_CACHE_KEY, state.contentItems);
        if (typeof window.invalidateEgdCentralContentCache === 'function') window.invalidateEgdCentralContentCache();
        closeModal('gtuContentModal');
        if (state.view === 'CONTENT') renderChapterContent();
        else if (state.view === 'CHAPTERS') renderSubjectChapters();
        else if (state.view === 'SUBJECTS') renderSubjectsHome();
        if (rtRes.ok) {
          toast(existing ? '✅ Content updated & LIVE for ALL students!' : '✅ Content published & LIVE for ALL students!');
        } else {
          toast(`⚠️ Saved locally/Firestore, but Student RTDB sync failed: ${rtRes.error || 'HTTP ' + rtRes.status}`);
        }
      } catch (err) {
        if (txt) txt.textContent = '❌ ' + (err.message || 'Upload error');
        toast('❌ ' + (err.message || 'Upload error'));
      } finally {
        btn.disabled = false;
        btn.textContent = existing ? 'Save Changes' : 'Upload & Publish';
      }
    };
  }

  function hasExplicitEgdDeepLink() {
    try {
      const qs = new URLSearchParams(location.search || '');
      return Boolean(qs.get('chapter') || qs.get('screen') || qs.get('contentId') || qs.get('folder'));
    } catch (_) { return false; }
  }

  function maybeAutoOpenSubjectsHome() {
    try {
      const isAuth = Boolean(window.STATE && window.STATE.isAuthenticated);
      if (isAuth && state.view === 'HIDDEN' && !state.autoOpenedOnce && !state.userClosedToEgd && !hasExplicitEgdDeepLink()) {
        state.autoOpenedOnce = true;
        openSubjectsHomeScreen();
      }
      updateEgdBackButtonVisibility();
    } catch (_) {}
  }

  window.GTU_SUBJECTS_HUB = {
    appName: APP_NAME,
    workspaceName: EGD_WORKSPACE_NAME,
    DEFAULT_SUBJECTS,
    DEFAULT_CHAPTERS,
    openSubjectsHomeScreen,
    openEgdWorkspace,
    openSubject,
    openChapter,
    openEgdSyllabusModal,
    openPyqAnswerModal,
    openPyqSolutionFolder,
    renderPyqSolutionView,
    getPyqSolutionBank,
    launchPyqSolutionDrawing,
    launchEgdDrawing,
    launchEgdCloudDrawing,
    openPdfViewer: openExternalOrPdf,
    closePdfViewer: closeGtuPdfViewer,
    returnFromEgdTool,
    toggleEgdFav,
    toggleEgdSolved,
    renderEgdSubjectPage,
    renderEgdChapterContent,
    toggleSubjectFlag,
    toggleChapterFlag,
    toggleContentFlag,
    openSubjectModal,
    openChapterModal,
    openContentModal,
    syncCatalogAndContent,
    pauseBannerCarousel,
    setExternalView: (v) => { state.autoOpenedOnce = true; pauseBannerCarousel(); state.view = String(v || 'QUIZ'); },
    isItemPublished,
    isItemDeleted,
    isItemLocked,
    restoreChapter,
    restoreContentItem,
    getState: () => state
  };
  window.openSubjectsHomeScreen = openSubjectsHomeScreen;
  window.openGtuSubjectsHome = openSubjectsHomeScreen;
  window.openEgdWorkspace = openEgdWorkspace;

  // Android hardware/gesture Back button integration — never close active quiz or exit app unexpectedly
  const _prevAndroidBack = window.handleAndroidBackPress;
  window.handleAndroidBackPress = function () {
    const proMod = document.getElementById('egd-pro-module-viewer');
    if (proMod) { proMod.remove(); return 'HANDLED'; }
    if (document.getElementById('gtuPdfViewerOverlay')) {
      closeGtuPdfViewer();
      return 'HANDLED';
    }
    const aiOv = document.getElementById('gtuAiTutorOverlay');
    if (aiOv && aiOv.classList.contains('open')) {
      if (window.GTU_AI_TUTOR && typeof window.GTU_AI_TUTOR.close === 'function') window.GTU_AI_TUTOR.close();
      else aiOv.classList.remove('open');
      return 'HANDLED';
    }
    for (const mid of ['gtuContentModal', 'gtuChapterModal', 'gtuSubjectModal', 'gtuOfficialReceiptModal', 'gtuPyqAnswerModal', 'gtuEgdSyllabusModal', 'gtuDeleteAccModal']) {
      const m = document.getElementById(mid);
      if (m) { m.remove(); return 'HANDLED'; }
    }
    if (document.getElementById('gtuEgdToolBackBar')) {
      returnFromEgdTool();
      return 'HANDLED';
    }
    if (state.view === 'QUIZ' && window.GTU_MATHS1_QUIZ && typeof window.GTU_MATHS1_QUIZ.handleBackPress === 'function') {
      if (window.GTU_MATHS1_QUIZ.handleBackPress()) return 'HANDLED';
    }
    if (state.view === 'PYQ_SOLUTION') {
      if (state.pyqSolExam && state.pyqSolCh) { openPyqSolutionFolder(state.pyqSolCh, null); return 'HANDLED'; }
      if (state.pyqSolCh) { openPyqSolutionFolder(null, null); return 'HANDLED'; }
      openEgdWorkspace();
      return 'HANDLED';
    }
    if (state.view === 'CONTENT') {
      const sub = getSubject(state.selectedSubjectId);
      if (sub) { openSubject(sub.subjectId); return 'HANDLED'; }
      openSubjectsHomeScreen();
      return 'HANDLED';
    }
    if (state.view === 'CHAPTERS' && state.selectedSubjectId === 'egd' && state.egdFilterPill && state.egdFilterPill !== 'chapters') {
      state.egdFilterPill = 'chapters';
      renderEgdSubjectPage();
      return 'HANDLED';
    }
    if (state.view === 'CHAPTERS' || state.view === 'PROFILE' || state.view === 'DEVELOPER') {
      openSubjectsHomeScreen();
      return 'HANDLED';
    }
    if (state.view === 'SUBJECTS') {
      return 'AT_HOME';
    }
    if (typeof _prevAndroidBack === 'function') return _prevAndroidBack();
    return 'AT_HOME';
  };

  // Watch authentication state so SubjectsHomeScreen becomes the primary landing screen right after login
  setInterval(maybeAutoOpenSubjectsHome, 900);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      ensureAuthSyncHook();
      setTimeout(() => { attachRtdbRealtimeListeners(); maybeAutoOpenSubjectsHome(); }, 350);
    });
  } else {
    ensureAuthSyncHook();
    setTimeout(() => { attachRtdbRealtimeListeners(); maybeAutoOpenSubjectsHome(); }, 350);
  }
})();
