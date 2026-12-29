/* ============================================================================
 * GTU STUDY SEM 1 — UNIFIED DEVELOPER DASHBOARD, STUDENT PRO CONTROL,
 * PRO RECEIPT LIST & STUDENT PROFILE (v4.8.1)
 *
 * Strictly reuses the exact sleek dark UI design system of gtu_subjects_hub_v480.js
 * (.gtu-shell, .gtu-topbar, .gtu-card, .gtu-badge, .gtu-search, .gtu-tabs,
 *  .gtu-mini-btn, .gtu-modal, .gtu-inp, #070D19 / #0F172A palette).
 * Zero old XML/HTML/CSS UI.
 *
 * Modules:
 *  - Module 1: Developer Dashboard (2x2 live stat cards + 3 tabs)
 *  - Module 2: Student Pro Control (search, filter pills, 1-tap Pro toggle,
 *              device reset, GTU20-XXXX Pro code generator & manager)
 *  - Module 3: Student Pro Receipt List (Developer list + Official Receipt Modal
 *              with Share/Download & Revoke + Student Profile -> My Pro Receipt)
 *  - Fast localStorage cache (<0.1s initial paint, zero composite index errors)
 *  - Admin UI strictly gated away from Student App (X-EGD-App-Channel: student)
 * ============================================================================ */
(function initGtuAdminMonetizationV481() {
  if (window.__gtuAdminMonetizationV481Loaded) return;
  window.__gtuAdminMonetizationV481Loaded = true;

  const DEV_UID = 'wndMxxj8LmOGBYkJX7gklU9J9ty1';
  const WORKER_BASE = () => (window.EGD_FCM_WORKER_URL || 'https://egd-pro-fcm-backend.shivangmanvar337.workers.dev');
  const DASH_CACHE_KEY = 'gtu_sem1_admin_dash_cache_v1';
  const MY_REC_CACHE_KEY = 'gtu_sem1_my_receipts_cache_v1';

  const mState = {
    adminTab: 'pro_control', // 'pro_control' | 'receipts' | 'publisher'
    studentFilter: 'all', // 'all' | 'pro' | 'free' | 'device_locked'
    studentSearch: '',
    receiptSearch: '',
    dash: loadCache(DASH_CACHE_KEY) || {
      stats: { totalStudents: 0, activeProStudents: 0, totalReceipts: 0, activeReceipts: 0, totalRevenueInr: 0, activeUnusedCodes: 0, totalCodes: 0 },
      students: [],
      receipts: [],
      codes: []
    },
    myData: loadCache(MY_REC_CACHE_KEY) || { profile: null, receipts: [] },
    loadingDash: false,
    loadingMy: false
  };

  function loadCache(key) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; } catch (_) { return null; }
  }
  function saveCache(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
  }
  function esc(v) {
    return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function toast(msg) {
    if (typeof window.showToast === 'function') window.showToast(msg);
  }
  function fmtDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    try {
      return new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit', hour12: true
      }).format(d);
    } catch (_) {
      return d.toISOString().slice(0, 16).replace('T', ' ');
    }
  }
  function isVerifiedDeveloper() {
    try {
      if (String(window.EGD_APP_CHANNEL || '').toLowerCase() === 'student') return false;
      const u = (window.STATE && window.STATE.user) || {};
      return Boolean(window.STATE && window.STATE.isAuthenticated && u.uid === DEV_UID && u.backendAdminVerified === true && u.backendAdminUid === DEV_UID);
    } catch (_) { return false; }
  }
  function isLegacyProActive(rec) {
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
    const expMs = Number(rec.proExpiryMs || (rec.proExpiry ? Date.parse(rec.proExpiry) : 0) || (rec.premiumExpiryDate ? Date.parse(rec.premiumExpiryDate) : 0) || 0);
    return !expMs || expMs > Date.now();
  }

  function hasProAccess() {
    try {
      if (isVerifiedDeveloper()) return true;
      const u = (window.STATE && window.STATE.user) || {};
      if (isLegacyProActive(u) || isLegacyProActive(mState.myData?.profile)) return true;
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
  async function getAuthToken() {
    try {
      if (typeof window.refreshFirebaseIdTokenForFcm === 'function') {
        const t = await window.refreshFirebaseIdTokenForFcm(false);
        if (t) return t;
      }
    } catch (_) {}
    try {
      if (window.firebase && firebase.auth && firebase.auth().currentUser) {
        return await firebase.auth().currentUser.getIdToken(false);
      }
    } catch (_) {}
    return (window.STATE && window.STATE.user && window.STATE.user.idToken) ||
      localStorage.getItem('egd_id_token') || localStorage.getItem('egd_fb_id_token') || '';
  }
  async function apiReq(path, method = 'GET', body = null) {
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

  function ensureOverlay() {
    const hub = window.GTU_SUBJECTS_HUB;
    const ov = document.getElementById('gtuSubjectsOverlay') || (() => {
      if (hub && typeof hub.openSubjectsHomeScreen === 'function') hub.openSubjectsHomeScreen();
      return document.getElementById('gtuSubjectsOverlay');
    })();
    if (ov) {
      ov.style.display = '';
      ov.classList.add('gtu-open');
    }
    return ov;
  }

  function getLogoSrc() {
    return String(window.EGD_APP_CHANNEL || '').toLowerCase() === 'developer'
      ? 'icons/gtu-sem1-dev-icon-192.png'
      : 'icons/gtu-sem1-icon-192.png';
  }

  function parseFsFields(fields) {
    const out = {};
    for (const [k, v] of Object.entries(fields || {})) {
      if (!v) continue;
      if ('booleanValue' in v) out[k] = Boolean(v.booleanValue);
      else if ('stringValue' in v) out[k] = v.stringValue;
      else if ('integerValue' in v) out[k] = Number(v.integerValue);
      else if ('doubleValue' in v) out[k] = Number(v.doubleValue);
      else if ('timestampValue' in v) out[k] = v.timestampValue;
    }
    return out;
  }

  const LEGACY_PRO_EMAIL_HASHES = new Set([
    'a799f39458408260970da0948f3da10596a805afa60883f857d30b50dcd03323',
    '21dab05949b6ca702c32f019c3ed69ae693f1717755d407ad4090c43bded8cca',
    '7d13126830424fad58aba6366c42fb6c833f73c8c8517ff3d46d04dc9248230a',
    '460923401923f62270400247dd7ae102919d9532c82d20d2ff3400204c63590c'
  ]);

  async function sha256EmailHex(email) {
    try {
      if (window.crypto && window.crypto.subtle) {
        const buf = new TextEncoder().encode(String(email || '').trim().toLowerCase());
        const digest = await window.crypto.subtle.digest('SHA-256', buf);
        return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
      }
    } catch (_) {}
    return '';
  }

  async function syncProFromFirestoreFallback() {
    const u = (window.STATE && window.STATE.user) || {};
    if (!u.uid) return false;
    const email = String(u.email || window.firebase?.auth?.()?.currentUser?.email || '').trim().toLowerCase();
    if (email) {
      const h = await sha256EmailHex(email);
      if (h && LEGACY_PRO_EMAIL_HASHES.has(h)) {
        mState.myData.profile = { ...(mState.myData.profile || {}), uid: u.uid, name: u.displayName || u.name || 'Student', email, isPro: true };
        saveCache(MY_REC_CACHE_KEY, mState.myData);
        window.STATE.user.isPro = true;
        window.STATE.user.isPremium = true;
        window.__egdStudentIsProActive = true;
        try { localStorage.setItem('egd_pro_verified_' + u.uid, JSON.stringify({ isPro: true, source: 'legacy_paid_receipt' })); } catch (_) {}
        return true;
      }
    }
    const fsBase = 'https://firestore.googleapis.com/v1/projects/gen-lang-client-0312185195/databases/ai-studio-android-egd360st-3c2027a5-3bd1-4a49-b5fa-4321c759f4f9/documents';
    const token = await getAuthToken();
    for (const col of ['premium_entitlements', 'users', 'students']) {
      try {
        let data = null;
        if (window.__useCompatDefaultFirestore && window.firebase?.firestore && window.firebase.auth?.()?.currentUser) {
          const snap = await window.firebase.firestore().collection(col).doc(u.uid).get();
          if (snap.exists) data = snap.data();
        } else if (token) {
          const r = await fetch(`${fsBase}/${col}/${encodeURIComponent(u.uid)}`, { headers: { Authorization: 'Bearer ' + token } });
          if (r.ok) {
            const doc = await r.json().catch(() => null);
            data = parseFsFields(doc?.fields);
          }
        }
        if (data && isLegacyProActive(data)) {
          mState.myData.profile = {
            ...(mState.myData.profile || {}),
            uid: u.uid,
            name: data.name || data.displayName || u.displayName || u.name || 'Student',
            email: data.email || u.email || '',
            isPro: true,
            proExpiry: data.proExpiry || data.premiumExpiryDate || ''
          };
          saveCache(MY_REC_CACHE_KEY, mState.myData);
          if (window.STATE && window.STATE.user) {
            window.STATE.user.isPro = true;
            window.STATE.user.isPremium = true;
          }
          window.__egdStudentIsProActive = true;
          try { localStorage.setItem('egd_pro_verified_' + u.uid, JSON.stringify({ isPro: true, proExpiry: data.proExpiry || data.premiumExpiryDate || '' })); } catch (_) {}
          return true;
        }
      } catch (_) {}
    }
    return false;
  }

  // ---- SYNC HELPERS ----
  async function syncAdminDashboard(notify = false) {
    if (!isVerifiedDeveloper()) return;
    mState.loadingDash = true;
    const res = await apiReq('/api/admin/gtu/dashboard').catch(() => ({ ok: false, status: 0, data: {} }));
    mState.loadingDash = false;
    if (res.ok && res.data?.stats) {
      mState.dash = {
        stats: res.data.stats,
        students: Array.isArray(res.data.students) ? res.data.students : [],
        receipts: Array.isArray(res.data.receipts) ? res.data.receipts : [],
        codes: Array.isArray(res.data.codes) ? res.data.codes : []
      };
      saveCache(DASH_CACHE_KEY, mState.dash);
      if (notify) toast('✅ Developer Dashboard synced!');
    } else if (notify) {
      toast('❌ ' + (res.data?.error || 'Deploy Worker to sync live Firestore records.'));
    }
    const hub = window.GTU_SUBJECTS_HUB;
    if (hub && hub.getState().view === 'DEVELOPER') renderDeveloperDashboard();
  }

  async function syncMyReceipts(notify = false) {
    mState.loadingMy = true;
    const res = await apiReq('/api/gtu/my-receipts').catch(() => ({ ok: false, status: 0, data: {} }));
    mState.loadingMy = false;
    if (res.ok) {
      mState.myData = {
        profile: res.data.profile || null,
        receipts: Array.isArray(res.data.receipts) ? res.data.receipts : []
      };
      saveCache(MY_REC_CACHE_KEY, mState.myData);
      if (res.data.profile && window.STATE && window.STATE.user) {
        window.STATE.user.isPro = Boolean(res.data.profile.isPro);
        window.STATE.user.isPremium = Boolean(res.data.profile.isPro);
        if (res.data.profile.isPro) {
          window.__egdStudentIsProActive = true;
          try { localStorage.setItem('egd_pro_verified_' + window.STATE.user.uid, JSON.stringify({ isPro: true, proExpiry: res.data.profile.proExpiry || '' })); } catch (_) {}
        }
      }
      if (notify) toast('✅ Profile & receipts updated!');
    } else {
      const foundPro = await syncProFromFirestoreFallback();
      if (notify) toast(foundPro ? '✅ Legacy Pro status verified!' : 'Showing cached receipt data.');
    }
    const hub = window.GTU_SUBJECTS_HUB;
    if (hub && hub.getState().view === 'PROFILE') renderStudentProfile();
  }

  function renderBottomNav(activeKey) {
    const isDev = isVerifiedDeveloper();
    return `
      <div style="position:fixed;bottom:0;left:0;right:0;z-index:99990;background:rgba(7,13,25,0.95);backdrop-filter:blur(16px);border-top:1px solid rgba(148,163,184,0.18);padding:8px 8px calc(8px + env(safe-area-inset-bottom,0px));">
        <div style="max-width:980px;margin:0 auto;display:grid;grid-template-columns:repeat(${isDev ? 5 : 4},1fr);gap:4px;">
          <button type="button" class="gtu-nav-btn" data-gnav="subjects" style="border:none;border-radius:12px;padding:7px 2px;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:2px;background:${activeKey === 'subjects' ? 'rgba(56,189,248,0.18)' : 'transparent'};color:${activeKey === 'subjects' ? '#38BDF8' : '#94A3B8'};font-size:10px;font-weight:800;">
            <span style="font-size:17px;">📚</span><span>Subjects</span>
          </button>
          <button type="button" class="gtu-nav-btn" data-gnav="quiz" style="border:none;border-radius:12px;padding:7px 2px;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:2px;background:${activeKey === 'quiz' ? 'rgba(236,72,153,0.22)' : 'transparent'};color:${activeKey === 'quiz' ? '#F9A8D4' : '#94A3B8'};font-size:10px;font-weight:800;">
            <span style="font-size:17px;">🧠</span><span>Quiz</span>
          </button>
          <button type="button" class="gtu-nav-btn" data-gnav="egd" style="border:none;border-radius:12px;padding:7px 2px;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:2px;background:${activeKey === 'egd' ? 'rgba(56,189,248,0.18)' : 'transparent'};color:${activeKey === 'egd' ? '#38BDF8' : '#94A3B8'};font-size:10px;font-weight:800;">
            <span style="font-size:17px;">📐</span><span>EGD</span>
          </button>
          <button type="button" class="gtu-nav-btn" data-gnav="profile" style="border:none;border-radius:12px;padding:7px 2px;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:2px;background:${activeKey === 'profile' ? 'rgba(16,185,129,0.18)' : 'transparent'};color:${activeKey === 'profile' ? '#6EE7B7' : '#94A3B8'};font-size:10px;font-weight:800;">
            <span style="font-size:17px;">👤</span><span>Profile</span>
          </button>
          ${isDev ? `
          <button type="button" class="gtu-nav-btn" data-gnav="admin" style="border:none;border-radius:12px;padding:7px 2px;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:2px;background:${activeKey === 'admin' ? 'rgba(245,158,11,0.22)' : 'transparent'};color:${activeKey === 'admin' ? '#FCD34D' : '#94A3B8'};font-size:10px;font-weight:800;">
            <span style="font-size:17px;">🛠️</span><span>Admin</span>
          </button>` : ''}
        </div>
      </div>
    `;
  }

  function bindBottomNav(rootEl) {
    if (!rootEl) return;
    rootEl.querySelectorAll('[data-gnav]').forEach((btn) => {
      btn.onclick = (e) => {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        const k = btn.dataset.gnav;
        const hub = window.GTU_SUBJECTS_HUB;
        if (k !== 'subjects' && hub && typeof hub.pauseBannerCarousel === 'function') {
          hub.pauseBannerCarousel();
        }
        if (k === 'subjects') hub.openSubjectsHomeScreen();
        else if (k === 'quiz') {
          if (hub && typeof hub.setExternalView === 'function') hub.setExternalView('QUIZ');
          else if (hub && hub.getState) hub.getState().view = 'QUIZ';
          if (window.GTU_MATHS1_QUIZ && typeof window.GTU_MATHS1_QUIZ.openMaths1QuizHub === 'function') {
            window.GTU_MATHS1_QUIZ.openMaths1QuizHub();
          } else {
            toast('Maths 1 Quiz loading...');
          }
        }
        else if (k === 'egd') hub.openEgdWorkspace();
        else if (k === 'profile') openStudentProfile();
        else if (k === 'admin' && isVerifiedDeveloper()) openDeveloperDashboard();
      };
    });
  }

  // ---- OFFICIAL PRO ACTIVATION RECEIPT MODAL (NEW DARK CARD + GOLD/CYAN BORDER) ----
  function openReceiptCardModal(rec, isDevView = false) {
    document.getElementById('gtuOfficialReceiptModal')?.remove();
    const bg = document.createElement('div');
    bg.id = 'gtuOfficialReceiptModal';
    bg.className = 'gtu-modal-bg';
    const isActive = rec.isActive !== false && String(rec.status).toUpperCase() !== 'REVOKED';
    bg.innerHTML = `
      <div class="gtu-modal" style="max-width:460px;background:linear-gradient(165deg,#0B1426 0%,#070D19 60%,#0F1D38 100%);border:1.5px solid ${isActive ? 'rgba(250,204,21,0.65)' : 'rgba(239,68,68,0.55)'};box-shadow:0 0 0 1px rgba(56,189,248,0.22),0 24px 60px rgba(0,0,0,0.72);">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding-bottom:12px;border-bottom:1px solid rgba(148,163,184,0.2);">
          <div style="display:flex;align-items:center;gap:10px;">
            <img src="${esc(getLogoSrc())}" alt="Logo" style="width:40px;height:40px;border-radius:10px;border:1px solid rgba(56,189,248,0.35);" onerror="this.style.display='none'" />
            <div>
              <div style="font-size:15px;font-weight:900;color:#F8FAFC;">GTU STUDY SEM 1</div>
              <div style="font-size:10.5px;color:#FACC15;font-weight:800;letter-spacing:0.6px;">OFFICIAL PRO ACTIVATION RECEIPT</div>
            </div>
          </div>
          <button class="gtu-mini-btn" id="gtuRecClose">✕</button>
        </div>

        <div style="margin:14px 0;padding:12px;border-radius:14px;background:rgba(15,23,42,0.85);border:1px solid rgba(56,189,248,0.25);display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <div>
            <div style="font-size:10px;color:#94A3B8;font-weight:800;">RECEIPT ID</div>
            <div style="font-size:14px;font-weight:900;color:#38BDF8;">${esc(rec.receiptId || rec.receiptNumber)}</div>
          </div>
          <span class="gtu-badge ${isActive ? 'gtu-free' : 'gtu-draft'}">${esc(isActive ? 'VERIFIED / ACTIVE' : 'REVOKED')}</span>
        </div>

        <div style="display:grid;grid-template-columns:1fr;gap:8px;font-size:12.5px;">
          <div style="display:flex;justify-content:space-between;gap:10px;"><span style="color:#94A3B8;">Student Name</span><strong style="color:#F8FAFC;text-align:right;">${esc(rec.studentName || 'Student')}</strong></div>
          <div style="display:flex;justify-content:space-between;gap:10px;"><span style="color:#94A3B8;">Email</span><strong style="color:#E2E8F0;text-align:right;word-break:break-all;">${esc(rec.studentEmail || '—')}</strong></div>
          <div style="display:flex;justify-content:space-between;gap:10px;"><span style="color:#94A3B8;">UID</span><strong style="color:#CBD5E1;text-align:right;font-size:11px;">${esc(rec.uid || '—')}</strong></div>
          <div style="display:flex;justify-content:space-between;gap:10px;"><span style="color:#94A3B8;">Plan</span><strong style="color:#FCD34D;text-align:right;">${esc(rec.plan || 'GTU STUDY SEM 1 Pro (₹20)')}</strong></div>
          <div style="display:flex;justify-content:space-between;gap:10px;"><span style="color:#94A3B8;">Amount Paid</span><strong style="color:#6EE7B7;text-align:right;font-size:15px;">₹${esc(rec.amountInr ?? 20)}</strong></div>
          <div style="display:flex;justify-content:space-between;gap:10px;"><span style="color:#94A3B8;">Pro Code / UTR</span><strong style="color:#BAE6FD;text-align:right;">${esc(rec.codeOrUtr || '—')}</strong></div>
          <div style="display:flex;justify-content:space-between;gap:10px;"><span style="color:#94A3B8;">Date &amp; Time</span><strong style="color:#E2E8F0;text-align:right;">${esc(fmtDate(rec.createdAt))}</strong></div>
          <div style="display:flex;justify-content:space-between;gap:10px;"><span style="color:#94A3B8;">Valid Until</span><strong style="color:#E2E8F0;text-align:right;">${esc(rec.proExpiry ? fmtDate(rec.proExpiry) : 'Active')}</strong></div>
        </div>

        <div style="font-size:10.5px;color:#94A3B8;margin-top:14px;padding-top:10px;border-top:1px dashed rgba(148,163,184,0.22);line-height:1.4;">
          Unlocks full <strong style="color:#E2E8F0;">EGD Drafting Studio Pro</strong> tools &amp; all locked Pro content across all 6 GTU Sem 1 subjects (EGD, PPS, PHYSICS, IPDC, BEE, MATHS).
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:14px;">
          <button class="gtu-mini-btn primary" style="flex:1;padding:10px;font-size:12.5px;" id="gtuRecShareBtn">↗ Share Receipt</button>
          <button class="gtu-mini-btn" style="flex:1;padding:10px;font-size:12.5px;" id="gtuRecDlBtn">⬇ Download</button>
          ${isDevView && isActive ? `<button class="gtu-mini-btn danger" style="padding:10px 12px;font-size:12.5px;" id="gtuRecRevokeBtn">Revoke</button>` : ''}
        </div>
      </div>
    `;
    document.body.appendChild(bg);
    bg.querySelector('#gtuRecClose').onclick = () => bg.remove();
    const summaryText = `GTU STUDY SEM 1 — Official Pro Activation Receipt\nReceipt ID: ${rec.receiptId}\nStudent: ${rec.studentName} (${rec.studentEmail})\nPlan: ${rec.plan}\nAmount: ₹${rec.amountInr ?? 20}\nCode / UTR: ${rec.codeOrUtr}\nStatus: ${rec.status}\nDate: ${fmtDate(rec.createdAt)}`;
    bg.querySelector('#gtuRecShareBtn').onclick = () => {
      if (navigator.share) navigator.share({ title: `Receipt ${rec.receiptId}`, text: summaryText }).catch(() => {});
      else if (navigator.clipboard) navigator.clipboard.writeText(summaryText).then(() => toast('📋 Receipt copied to clipboard!')).catch(() => toast(summaryText));
      else toast(summaryText);
    };
    bg.querySelector('#gtuRecDlBtn').onclick = () => {
      try {
        const html = `<!doctype html><html><head><meta charset="utf-8"><title>Receipt ${esc(rec.receiptId)}</title></head><body style="font-family:system-ui,sans-serif;background:#070d19;color:#f8fafc;padding:28px;"><div style="max-width:480px;margin:auto;background:#0f172a;border:2px solid #facc15;border-radius:16px;padding:24px;"><h2 style="margin:0;color:#38bdf8;">GTU STUDY SEM 1</h2><p style="margin:4px 0 16px;color:#facc15;font-weight:700;">Official Pro Activation Receipt</p><pre style="white-space:pre-wrap;font-family:inherit;line-height:1.7;">${esc(summaryText)}</pre></div></body></html>`;
        const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${String(rec.receiptId || 'receipt').replace(/[^A-Za-z0-9_-]/g, '_')}.html`;
        document.body.appendChild(a); a.click(); a.remove();
        toast('⬇ Receipt downloaded!');
      } catch (_) {
        toast('Unable to download on this WebView; copied instead.');
        navigator.clipboard?.writeText(summaryText).catch(() => {});
      }
    };
    bg.querySelector('#gtuRecRevokeBtn')?.addEventListener('click', async () => {
      if (!window.confirm(`Revoke receipt ${rec.receiptId} and disable Pro for ${rec.studentName}?`)) return;
      const res = await apiReq('/api/admin/gtu/receipts/revoke', 'POST', { receiptId: rec.receiptId, uid: rec.uid, revokeStudentPro: true });
      if (res.ok) {
        toast('Receipt revoked & Pro access removed.');
        bg.remove();
        await syncAdminDashboard(false);
      } else toast('❌ ' + (res.data?.error || 'Revoke failed.'));
    });
  }

  // ---- MODULE 1, 2, 3: DEVELOPER DASHBOARD ----
  function openDeveloperDashboard(initialTab = '') {
    if (!isVerifiedDeveloper()) { toast('Developer access required.'); return; }
    if (initialTab) mState.adminTab = initialTab;
    const hub = window.GTU_SUBJECTS_HUB;
    if (hub && typeof hub.pauseBannerCarousel === 'function') hub.pauseBannerCarousel();
    hub.getState().view = 'DEVELOPER';
    const ov = ensureOverlay();
    ov.classList.add('gtu-open');
    document.body.style.overflow = 'hidden';
    renderDeveloperDashboard();
    syncAdminDashboard(false);
    hub.syncCatalogAndContent(false);
  }

  function renderDeveloperDashboard() {
    if (!isVerifiedDeveloper()) return;
    const ov = ensureOverlay();
    const st = mState.dash.stats || {};
    const hubState = window.GTU_SUBJECTS_HUB.getState();

    let tabBody = '';
    if (mState.adminTab === 'pro_control') {
      const q = mState.studentSearch.trim().toLowerCase();
      const filteredStudents = (mState.dash.students || []).filter((u) => {
        if (mState.studentFilter === 'pro' && !u.isPro) return false;
        if (mState.studentFilter === 'free' && u.isPro) return false;
        if (mState.studentFilter === 'device_locked' && !u.deviceLocked) return false;
        if (!q) return true;
        return [u.name, u.email, u.uid, u.phone, u.proCodeUsed].join(' ').toLowerCase().includes(q);
      });
      const studentCards = filteredStudents.map((u) => `
        <div class="gtu-res-card" style="border-left:4px solid ${u.isPro ? '#10B981' : '#334155'};">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;">
            <div style="min-width:0;flex:1;">
              <div style="font-size:14.5px;font-weight:900;color:#F8FAFC;">${esc(u.name || 'Student')}</div>
              <div style="font-size:12px;color:#CBD5E1;word-break:break-all;">${esc(u.email || 'No email')} ${u.phone ? '• ' + esc(u.phone) : ''}</div>
              <div style="font-size:10.5px;color:#64748B;margin-top:2px;">UID: ${esc(u.uid)}</div>
              ${u.isPro ? `<div style="font-size:11px;color:#6EE7B7;margin-top:4px;">Code: ${esc(u.proCodeUsed || 'PRO')} • Exp: ${esc(u.proExpiry ? fmtDate(u.proExpiry) : 'Active')}</div>` : ''}
              ${u.deviceLocked ? `<div style="font-size:11px;color:#FCD34D;margin-top:2px;">📱 Locked: ${esc(u.boundDeviceModel || u.deviceId.slice(0, 18))}</div>` : ''}
            </div>
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              <span class="gtu-badge ${u.isPro ? 'gtu-pro' : 'gtu-code'}">${u.isPro ? '★ PRO ACTIVE' : 'FREE'}</span>
              ${u.deviceLocked ? `<span class="gtu-badge gtu-draft">LOCKED</span>` : ''}
            </div>
          </div>
          <div class="gtu-admin-row" style="margin-top:10px;">
            <button class="gtu-mini-btn ${u.isPro ? 'danger' : 'primary'}" data-stu-pro="${esc(u.uid)}" data-stu-act="${u.isPro ? 'revoke' : 'grant'}" data-stu-name="${esc(u.name)}" data-stu-email="${esc(u.email)}">
              ${u.isPro ? 'Revoke Pro' : '★ Activate Pro (₹20 Receipt)'}
            </button>
            ${u.deviceLocked ? `<button class="gtu-mini-btn" data-stu-reset="${esc(u.uid)}">🔓 Unlock Device</button>` : ''}
          </div>
        </div>
      `).join('') || `<div class="gtu-res-card" style="text-align:center;color:#94A3B8;padding:24px;">No students match current filter.</div>`;

      const codesList = (mState.dash.codes || []).map((c) => `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 12px;border-radius:12px;background:rgba(7,13,25,0.85);border:1px solid rgba(148,163,184,0.2);margin-top:8px;flex-wrap:wrap;">
          <div>
            <div style="font-size:14px;font-weight:900;color:#38BDF8;letter-spacing:0.6px;">${esc(c.code)}</div>
            <div style="font-size:10.5px;color:#94A3B8;">₹${esc(c.amountInr)} • ${esc(c.validityDays)}d • Uses: ${esc(c.usedCount)}/${esc(c.maxUses)}</div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;">
            <span class="gtu-badge ${c.status === 'AVAILABLE' ? 'gtu-free' : 'gtu-draft'}">${esc(c.status)}</span>
            <button class="gtu-mini-btn" data-copy-code="${esc(c.code)}">Copy</button>
            ${c.status === 'AVAILABLE' ? `<button class="gtu-mini-btn danger" data-del-code="${esc(c.codeId)}">🗑️</button>` : ''}
          </div>
        </div>
      `).join('') || `<div style="font-size:12px;color:#64748B;margin-top:8px;">No Pro codes generated yet.</div>`;

      tabBody = `
        <div class="gtu-res-card" style="border-color:rgba(245,158,11,0.4);">
          <div style="font-size:14px;font-weight:900;color:#FCD34D;margin-bottom:8px;">🎟️ Pro Activation Code Generator (₹20)</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <div><label class="gtu-lbl" style="margin-top:0;">Prefix</label><input id="gtuGenPrefix" class="gtu-inp" value="GTU20" /></div>
            <div><label class="gtu-lbl" style="margin-top:0;">Max Uses (1=Single)</label><input id="gtuGenUses" type="number" min="1" max="500" class="gtu-inp" value="1" /></div>
            <div><label class="gtu-lbl" style="margin-top:4px;">Validity (Days)</label><input id="gtuGenDays" type="number" min="1" max="3650" class="gtu-inp" value="180" /></div>
            <div><label class="gtu-lbl" style="margin-top:4px;">Amount (₹)</label><input id="gtuGenAmt" type="number" min="0" class="gtu-inp" value="20" /></div>
          </div>
          <button class="gtu-mini-btn primary" id="gtuGenCodeBtn" style="width:100%;margin-top:10px;padding:10px;font-size:13px;">+ Generate GTU20 Pro Code</button>
          <div style="margin-top:10px;max-height:220px;overflow-y:auto;">${codesList}</div>
        </div>

        <div style="position:relative;margin:12px 0 8px;">
          <span style="position:absolute;left:14px;top:50%;transform:translateY(-50%);opacity:0.75;">🔍</span>
          <input id="gtuAdmStuSearch" class="gtu-search" placeholder="Search student by Name, Email, UID, or Phone..." value="${esc(mState.studentSearch)}" />
        </div>
        <div class="gtu-tabs">
          ${[['all', 'All'], ['pro', 'PRO Active'], ['free', 'Free Users'], ['device_locked', 'Device Locked']].map(([id, label]) =>
            `<button class="gtu-tab ${mState.studentFilter === id ? 'active' : ''}" data-stu-filter="${id}">${label}</button>`
          ).join('')}
        </div>
        ${studentCards}
      `;
    } else if (mState.adminTab === 'receipts') {
      const rq = mState.receiptSearch.trim().toLowerCase();
      const recs = (mState.dash.receipts || []).filter((r) => {
        if (!rq) return true;
        return [r.receiptId, r.studentName, r.studentEmail, r.codeOrUtr, r.uid].join(' ').toLowerCase().includes(rq);
      });
      tabBody = `
        <div style="position:relative;margin:4px 0 12px;">
          <span style="position:absolute;left:14px;top:50%;transform:translateY(-50%);opacity:0.75;">🔍</span>
          <input id="gtuAdmRecSearch" class="gtu-search" placeholder="Search by Name, Email, Receipt ID, or Pro Code..." value="${esc(mState.receiptSearch)}" />
        </div>
        ${recs.map((r) => `
          <div class="gtu-res-card" style="cursor:pointer;border-left:4px solid ${r.isActive ? '#FACC15' : '#EF4444'};" data-open-rec="${esc(r.receiptId)}">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
              <div style="min-width:0;">
                <div style="font-size:13.5px;font-weight:900;color:#38BDF8;">${esc(r.receiptId)}</div>
                <div style="font-size:13.5px;font-weight:800;color:#F8FAFC;margin-top:2px;">${esc(r.studentName)}</div>
                <div style="font-size:11.5px;color:#94A3B8;word-break:break-all;">${esc(r.studentEmail || r.uid)}</div>
              </div>
              <div style="text-align:right;flex-shrink:0;">
                <div style="font-size:15px;font-weight:900;color:#6EE7B7;">₹${esc(r.amountInr)}</div>
                <span class="gtu-badge ${r.isActive ? 'gtu-free' : 'gtu-draft'}" style="margin-top:4px;">${esc(r.status)}</span>
              </div>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:11px;color:#CBD5E1;margin-top:8px;padding-top:8px;border-top:1px solid rgba(148,163,184,0.14);flex-wrap:wrap;gap:6px;">
              <span>Plan: ${esc(r.plan)}</span>
              <span>Ref: ${esc(r.codeOrUtr)}</span>
              <span>${esc(fmtDate(r.createdAt))}</span>
            </div>
          </div>
        `).join('') || `<div class="gtu-res-card" style="text-align:center;color:#94A3B8;padding:24px;">No Pro receipts found.</div>`}
      `;
    } else {
      // Tab 3: Content & Subjects Publisher
      const subsHtml = (hubState.subjects || []).map((s) => `
        <div class="gtu-res-card" style="border-left:4px solid ${esc(s.accent || '#38BDF8')};">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <div>
              <div style="font-size:14.5px;font-weight:900;">${esc(s.icon)} ${esc(s.shortName)} <span class="gtu-badge gtu-code">${esc(s.code)}</span></div>
              <div style="font-size:12px;color:#CBD5E1;margin-top:2px;">${esc(s.name)}</div>
            </div>
            <div style="display:flex;gap:5px;">
              ${s.isPublished ? `<span class="gtu-badge gtu-free">PUBLISHED</span>` : `<span class="gtu-badge gtu-draft">DRAFT</span>`}
              ${s.isLocked ? `<span class="gtu-badge gtu-pro">PRO</span>` : `<span class="gtu-badge gtu-code">FREE</span>`}
            </div>
          </div>
          <div class="gtu-admin-row" style="margin-top:10px;">
            <button class="gtu-mini-btn primary" data-pub-open="${esc(s.subjectId)}">${s.subjectId === 'egd' ? 'Open EGD Studio' : 'Manage Chapters'}</button>
            <button class="gtu-mini-btn" data-pub-toggle="${esc(s.subjectId)}">${s.isPublished ? 'Unpublish' : 'Publish'}</button>
            <button class="gtu-mini-btn" data-pub-lock="${esc(s.subjectId)}">${s.isLocked ? 'Unlock Free' : 'Lock Pro'}</button>
          </div>
        </div>
      `).join('');
      tabBody = `
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
          <button class="gtu-mini-btn primary" style="padding:9px 12px;font-size:12px;" id="gtuPubAddSubBtn">+ Add Subject</button>
          <button class="gtu-mini-btn primary" style="padding:9px 12px;font-size:12px;" id="gtuPubAddContentBtn">+ Upload Cloudinary Content</button>
          <button class="gtu-mini-btn" style="padding:9px 12px;font-size:12px;" id="gtuPubSyncLegacyBtn">↻ 1-Tap Legacy EGD Sync &amp; Seed</button>
        </div>
        ${subsHtml}
      `;
    }

    ov.innerHTML = `
      <div class="gtu-shell" style="padding-bottom:110px;">
        <div class="gtu-topbar">
          <div style="display:flex;align-items:center;gap:10px;">
            <img src="${esc(getLogoSrc())}" alt="Logo" style="width:36px;height:36px;border-radius:10px;border:1px solid rgba(245,158,11,0.5);" onerror="this.style.display='none'" />
            <div>
              <div style="font-size:15px;font-weight:900;color:#FCD34D;">Developer Dashboard</div>
              <div style="font-size:10.5px;color:#94A3B8;font-weight:700;">GTU STUDY SEM 1 DEVELOPER</div>
            </div>
          </div>
          <button class="gtu-icon-btn" id="gtuDashRefreshBtn">↻ Sync</button>
        </div>

        <div class="gtu-grid" style="grid-template-columns:repeat(2,minmax(0,1fr));margin-top:0;margin-bottom:14px;">
          <div class="gtu-card" style="--sub-accent:#38BDF8;cursor:default;">
            <div style="font-size:11px;font-weight:800;color:#94A3B8;">TOTAL STUDENTS</div>
            <div style="font-size:26px;font-weight:900;color:#38BDF8;">${esc(st.totalStudents || 0)}</div>
          </div>
          <div class="gtu-card" style="--sub-accent:#10B981;cursor:default;">
            <div style="font-size:11px;font-weight:800;color:#94A3B8;">ACTIVE PRO STUDENTS</div>
            <div style="font-size:26px;font-weight:900;color:#6EE7B7;">${esc(st.activeProStudents || 0)}</div>
          </div>
          <div class="gtu-card" style="--sub-accent:#F59E0B;cursor:default;">
            <div style="font-size:11px;font-weight:800;color:#94A3B8;">RECEIPTS &amp; REVENUE</div>
            <div style="font-size:22px;font-weight:900;color:#FCD34D;">₹${esc(st.totalRevenueInr || 0)}</div>
            <div style="font-size:11px;color:#94A3B8;">${esc(st.totalReceipts || 0)} receipt(s)</div>
          </div>
          <div class="gtu-card" style="--sub-accent:#EC4899;cursor:default;">
            <div style="font-size:11px;font-weight:800;color:#94A3B8;">UNUSED PRO CODES</div>
            <div style="font-size:26px;font-weight:900;color:#F472B6;">${esc(st.activeUnusedCodes || 0)}</div>
            <div style="font-size:11px;color:#94A3B8;">of ${esc(st.totalCodes || 0)} total</div>
          </div>
        </div>

        <div class="gtu-tabs">
          <button class="gtu-tab ${mState.adminTab === 'pro_control' ? 'active' : ''}" data-atab="pro_control">Student Pro Control</button>
          <button class="gtu-tab ${mState.adminTab === 'receipts' ? 'active' : ''}" data-atab="receipts">Pro Receipt List</button>
          <button class="gtu-tab ${mState.adminTab === 'publisher' ? 'active' : ''}" data-atab="publisher">Content &amp; Subjects</button>
        </div>

        ${tabBody}
      </div>
      ${renderBottomNav('admin')}
    `;

    bindBottomNav(ov);
    ov.querySelector('#gtuDashRefreshBtn').onclick = () => {
      syncAdminDashboard(true);
      window.GTU_SUBJECTS_HUB.syncCatalogAndContent(false);
    };
    ov.querySelectorAll('[data-atab]').forEach((b) => {
      b.onclick = () => { mState.adminTab = b.dataset.atab; renderDeveloperDashboard(); };
    });

    // Tab 1 handlers
    ov.querySelector('#gtuGenCodeBtn')?.addEventListener('click', async () => {
      const res = await apiReq('/api/admin/gtu/codes/generate', 'POST', {
        prefix: ov.querySelector('#gtuGenPrefix').value.trim() || 'GTU20',
        maxUses: Number(ov.querySelector('#gtuGenUses').value || 1),
        validityDays: Number(ov.querySelector('#gtuGenDays').value || 180),
        amountInr: Number(ov.querySelector('#gtuGenAmt').value || 20)
      });
      if (res.ok && res.data?.code) {
        toast(`✅ Generated Pro Code: ${res.data.code.code}`);
        mState.dash.codes.unshift(res.data.code);
        mState.dash.stats.activeUnusedCodes = (mState.dash.stats.activeUnusedCodes || 0) + 1;
        mState.dash.stats.totalCodes = (mState.dash.stats.totalCodes || 0) + 1;
        saveCache(DASH_CACHE_KEY, mState.dash);
        renderDeveloperDashboard();
      } else toast('❌ ' + (res.data?.error || 'Code generation failed.'));
    });
    ov.querySelectorAll('[data-copy-code]').forEach((b) => {
      b.onclick = () => {
        navigator.clipboard?.writeText(b.dataset.copyCode).then(() => toast('📋 Copied ' + b.dataset.copyCode)).catch(() => toast(b.dataset.copyCode));
      };
    });
    ov.querySelectorAll('[data-del-code]').forEach((b) => {
      b.onclick = async () => {
        if (!window.confirm(`Delete unused Pro code ${b.dataset.delCode}?`)) return;
        const res = await apiReq('/api/admin/gtu/codes/delete', 'POST', { codeId: b.dataset.delCode });
        if (res.ok) {
          toast('Code deleted.');
          await syncAdminDashboard(false);
        } else toast('❌ ' + (res.data?.error || 'Delete failed.'));
      };
    });
    const stuSearchEl = ov.querySelector('#gtuAdmStuSearch');
    if (stuSearchEl) {
      stuSearchEl.oninput = () => {
        mState.studentSearch = stuSearchEl.value;
        const pos = stuSearchEl.selectionStart;
        renderDeveloperDashboard();
        const next = document.getElementById('gtuAdmStuSearch');
        if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch (_) {} }
      };
    }
    ov.querySelectorAll('[data-stu-filter]').forEach((b) => {
      b.onclick = () => { mState.studentFilter = b.dataset.stuFilter; renderDeveloperDashboard(); };
    });
    ov.querySelectorAll('[data-stu-pro]').forEach((b) => {
      b.onclick = async () => {
        const uid = b.dataset.stuPro;
        const act = b.dataset.stuAct;
        const name = b.dataset.stuName || 'Student';
        if (act === 'revoke' && !window.confirm(`Revoke Pro access for ${name}?`)) return;
        const res = await apiReq('/api/admin/gtu/student-pro', 'POST', {
          uid, action: act, studentName: name, studentEmail: b.dataset.stuEmail || '',
          validityDays: 180, amountInr: 20, proCodeUsed: 'ADMIN-GRANT'
        });
        if (res.ok) {
          toast(act === 'grant' ? `★ Pro activated & Receipt ${res.data.receipt?.receiptId || ''} created!` : 'Pro access revoked.');
          if (act === 'grant' && res.data.receipt) openReceiptCardModal(res.data.receipt, true);
          await syncAdminDashboard(false);
        } else toast('❌ ' + (res.data?.error || 'Update failed.'));
      };
    });
    ov.querySelectorAll('[data-stu-reset]').forEach((b) => {
      b.onclick = async () => {
        if (!window.confirm('Clear bound device ID so this student can sign in on a new phone?')) return;
        const res = await apiReq('/api/admin/gtu/student-pro', 'POST', { uid: b.dataset.stuReset, action: 'reset_device' });
        if (res.ok) {
          toast('🔓 Device binding reset!');
          await syncAdminDashboard(false);
        } else toast('❌ ' + (res.data?.error || 'Reset failed.'));
      };
    });

    // Tab 2 handlers
    const recSearchEl = ov.querySelector('#gtuAdmRecSearch');
    if (recSearchEl) {
      recSearchEl.oninput = () => {
        mState.receiptSearch = recSearchEl.value;
        const pos = recSearchEl.selectionStart;
        renderDeveloperDashboard();
        const next = document.getElementById('gtuAdmRecSearch');
        if (next) { next.focus(); try { next.setSelectionRange(pos, pos); } catch (_) {} }
      };
    }
    ov.querySelectorAll('[data-open-rec]').forEach((el) => {
      el.onclick = () => {
        const found = (mState.dash.receipts || []).find((r) => r.receiptId === el.dataset.openRec);
        if (found) openReceiptCardModal(found, true);
      };
    });

    // Tab 3 handlers
    ov.querySelector('#gtuPubAddSubBtn')?.addEventListener('click', () => {
      if (window.GTU_SUBJECTS_HUB.openSubjectModal) window.GTU_SUBJECTS_HUB.openSubjectModal(null);
    });
    ov.querySelector('#gtuPubAddContentBtn')?.addEventListener('click', () => {
      if (window.GTU_SUBJECTS_HUB.openContentModal) window.GTU_SUBJECTS_HUB.openContentModal(null, 'pps', 'pps_ch1');
    });
    ov.querySelector('#gtuPubSyncLegacyBtn')?.addEventListener('click', async () => {
      const r = await apiReq('/api/admin/subjects/seed', 'POST', { force: true });
      await window.GTU_SUBJECTS_HUB.syncCatalogAndContent(true);
      toast(r.ok ? `✅ Synced! Seeded ${r.data.subjectsSeeded} subject(s), ${r.data.chaptersSeeded} chapter(s).` : 'Synced cached catalog.');
      renderDeveloperDashboard();
    });
    ov.querySelectorAll('[data-pub-open]').forEach((b) => {
      b.onclick = () => window.GTU_SUBJECTS_HUB.openSubject(b.dataset.pubOpen);
    });
    ov.querySelectorAll('[data-pub-toggle]').forEach((b) => {
      b.onclick = async () => {
        if (window.GTU_SUBJECTS_HUB.toggleSubjectFlag) {
          await window.GTU_SUBJECTS_HUB.toggleSubjectFlag(b.dataset.pubToggle, 'isPublished');
          renderDeveloperDashboard();
        }
      };
    });
    ov.querySelectorAll('[data-pub-lock]').forEach((b) => {
      b.onclick = async () => {
        if (window.GTU_SUBJECTS_HUB.toggleSubjectFlag) {
          await window.GTU_SUBJECTS_HUB.toggleSubjectFlag(b.dataset.pubLock, 'isLocked');
          renderDeveloperDashboard();
        }
      };
    });
  }

  // ---- STUDENT PROFILE + "MY PRO RECEIPT" + PRO CODE REDEMPTION ----
  function openStudentProfile() {
    const hub = window.GTU_SUBJECTS_HUB;
    if (hub && typeof hub.pauseBannerCarousel === 'function') hub.pauseBannerCarousel();
    hub.getState().view = 'PROFILE';
    const ov = ensureOverlay();
    ov.classList.add('gtu-open');
    document.body.style.overflow = 'hidden';
    renderStudentProfile();
    syncMyReceipts(false);
  }

  function renderStudentProfile() {
    const ov = ensureOverlay();
    const u = (window.STATE && window.STATE.user) || {};
    const p = mState.myData.profile || {};
    const isPro = hasProAccess();
    const isDev = isVerifiedDeveloper();
    const recs = mState.myData.receipts || [];
    const displayName = p.name || u.displayName || u.name || (u.email ? u.email.split('@')[0] : 'GTU Student');
    const displayEmail = p.email || u.email || '—';

    ov.innerHTML = `
      <div class="gtu-shell" style="padding-bottom:110px;">
        <div class="gtu-topbar">
          <div style="display:flex;align-items:center;gap:10px;">
            <img src="${esc(getLogoSrc())}" alt="Logo" style="width:36px;height:36px;border-radius:10px;" onerror="this.style.display='none'" />
            <div>
              <div style="font-size:15.5px;font-weight:900;">My Profile</div>
              <div style="font-size:10.5px;color:#94A3B8;font-weight:700;">${isDev ? 'GTU STUDY SEM 1 DEVELOPER' : 'GTU STUDY SEM 1'}</div>
            </div>
          </div>
          <button class="gtu-icon-btn" id="gtuProfSyncBtn">↻</button>
        </div>

        <div class="gtu-card" style="--sub-accent:${isPro ? '#F59E0B' : '#38BDF8'};cursor:default;">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;">
            <div>
              <div style="font-size:18px;font-weight:900;color:#F8FAFC;">${esc(displayName)}</div>
              <div style="font-size:12.5px;color:#CBD5E1;word-break:break-all;">${esc(displayEmail)}</div>
              <div style="font-size:10.5px;color:#64748B;margin-top:4px;">UID: ${esc(u.uid || p.uid || 'Not signed in')}</div>
            </div>
            <span class="gtu-badge ${isPro ? 'gtu-pro' : 'gtu-free'}">${isPro ? '★ PRO ACTIVE' : 'FREE PLAN'}</span>
          </div>
          ${isPro && p.proExpiry ? `<div style="font-size:12px;color:#6EE7B7;margin-top:6px;">Valid until: ${esc(fmtDate(p.proExpiry))}</div>` : ''}
        </div>

        ${isDev ? `
          <button type="button" class="gtu-card" id="gtuProfOpenDevBtn" style="--sub-accent:#F59E0B;width:100%;margin-top:12px;text-align:left;background:linear-gradient(135deg,rgba(245,158,11,0.2) 0%,rgba(15,23,42,0.95) 100%);">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <div>
                <div style="font-size:15px;font-weight:900;color:#FCD34D;">🛠️ Open Developer Dashboard</div>
                <div style="font-size:12px;color:#CBD5E1;margin-top:3px;">Student Pro Control • Receipts • 6-Subject Publisher</div>
              </div>
              <span style="font-size:20px;color:#FCD34D;">→</span>
            </div>
          </button>
        ` : ''}

        <div class="gtu-res-card" style="margin-top:12px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            <div style="font-size:14.5px;font-weight:900;color:#F8FAFC;">🧾 My Pro Receipt (${recs.length})</div>
            <button class="gtu-mini-btn primary" id="gtuProfOldRecBtn" style="padding:6px 10px;font-size:11px;">EGD Receipts →</button>
          </div>
          ${recs.length ? recs.map((r) => `
            <div style="padding:11px 12px;border-radius:12px;background:rgba(7,13,25,0.85);border:1px solid rgba(250,204,21,0.4);margin-top:8px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:8px;" data-my-rec="${esc(r.receiptId)}">
              <div>
                <div style="font-size:13px;font-weight:900;color:#38BDF8;">${esc(r.receiptId)}</div>
                <div style="font-size:11px;color:#CBD5E1;">${esc(r.plan)} • ${esc(fmtDate(r.createdAt))}</div>
              </div>
              <span class="gtu-badge ${r.isActive ? 'gtu-free' : 'gtu-draft'}">${esc(r.isActive ? 'VIEW →' : 'REVOKED')}</span>
            </div>
          `).join('') : `<div style="font-size:12.5px;color:#94A3B8;">${isPro ? 'Your Pro membership is active! Tap "EGD Receipts →" to view historical payment receipts.' : 'No Pro activation receipt on this account yet.'}</div>`}
        </div>

        ${!isPro ? `
        <div class="gtu-res-card" style="margin-top:12px;border:1.5px solid rgba(250,204,21,0.45);background:linear-gradient(135deg,rgba(245,158,11,0.12) 0%,rgba(15,23,42,0.95) 100%);">
          <div style="font-size:14.5px;font-weight:900;color:#FCD34D;margin-bottom:4px;">💳 Upgrade to GTU STUDY SEM 1 PRO (₹20)</div>
          <div style="font-size:12px;color:#CBD5E1;line-height:1.5;margin-bottom:12px;">Pay securely via the official EGD Payment Gateway (Razorpay / UPI • ₹20 for 180 Days) to unlock AutoCAD Studio Pro, Interactive Orthographic Drawing &amp; all Pro content across all 6 GTU subjects.</div>
          <button class="gtu-mini-btn primary" id="gtuProfPayBtn" style="width:100%;padding:12px;font-size:13.5px;font-weight:900;background:linear-gradient(135deg,#0B3EA8,#2563EB);color:#FFFFFF;border:none;">
            Pay ₹20 — Open Payment Gateway →
          </button>
          <div style="text-align:right;margin-top:8px;">
            <button type="button" id="gtuToggleLegacyCode" style="background:none;border:none;color:#94A3B8;font-size:11px;text-decoration:underline;cursor:pointer;">Have a developer-issued code?</button>
          </div>
          <div id="gtuLegacyCodeBox" style="display:none;margin-top:8px;">
            <div style="display:flex;gap:8px;">
              <input id="gtuRedeemInp" class="gtu-inp" placeholder="e.g. GTU20-XXXX" style="text-transform:uppercase;" />
              <button class="gtu-mini-btn primary" id="gtuRedeemBtn" style="padding:0 16px;font-size:12.5px;white-space:nowrap;">Apply</button>
            </div>
          </div>
        </div>
        ` : `
        <div class="gtu-res-card" style="margin-top:12px;border:1px solid rgba(16,185,129,0.45);">
          <div style="font-size:13.5px;font-weight:900;color:#6EE7B7;">✅ Pro Membership Active</div>
          <div style="font-size:12px;color:#CBD5E1;margin-top:4px;">You have full access to AutoCAD Studio Pro, Interactive Orthographic Drawing &amp; all Pro content across all 6 subjects.</div>
        </div>
        `}
        <div class="gtu-res-card" style="margin-top:12px;border-color:rgba(148,163,184,0.28);">
          <div style="font-size:14px;font-weight:900;color:#F8FAFC;margin-bottom:4px;">⚙️ Account &amp; AI Tutor</div>
          <div style="font-size:11.5px;color:#94A3B8;margin-bottom:10px;">Manage your session, AI doubts, or permanently delete your account.</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">
            <button type="button" class="gtu-mini-btn primary" id="gtuProfOpenAiBtn" style="padding:10px;font-size:12.5px;font-weight:900;">🤖 AI Doubt Solver</button>
            <button type="button" class="gtu-mini-btn" id="gtuProfClearAiBtn" style="padding:10px;font-size:12.5px;font-weight:800;">🧹 Clear AI History</button>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <button type="button" class="gtu-mini-btn" id="gtuProfLogoutBtn" style="padding:10px;font-size:12.5px;font-weight:900;border-color:rgba(56,189,248,0.45);color:#BAE6FD;">🚪 Log Out</button>
            <button type="button" class="gtu-mini-btn danger" id="gtuProfDeleteAccBtn" style="padding:10px;font-size:12.5px;font-weight:900;">🗑️ Delete Account</button>
          </div>
        </div>
      </div>
      ${renderBottomNav('profile')}
    `;

    bindBottomNav(ov);
    ov.querySelector('#gtuProfSyncBtn').onclick = () => syncMyReceipts(true);
    ov.querySelector('#gtuProfOpenDevBtn')?.addEventListener('click', () => openDeveloperDashboard('pro_control'));
    ov.querySelector('#gtuProfOpenAiBtn')?.addEventListener('click', () => {
      if (window.GTU_AI_TUTOR && typeof window.GTU_AI_TUTOR.open === 'function') window.GTU_AI_TUTOR.open({});
      else if (typeof window.openEgdAiModal === 'function') window.openEgdAiModal();
    });
    ov.querySelector('#gtuProfClearAiBtn')?.addEventListener('click', () => {
      if (window.GTU_AI_TUTOR && typeof window.GTU_AI_TUTOR.clearHistory === 'function') window.GTU_AI_TUTOR.clearHistory();
      else toast('AI Tutor module loading...');
    });
    ov.querySelector('#gtuProfLogoutBtn')?.addEventListener('click', handleAccountLogout);
    ov.querySelector('#gtuProfDeleteAccBtn')?.addEventListener('click', handleAccountDelete);
    ov.querySelector('#gtuProfOldRecBtn')?.addEventListener('click', () => {
      if (window.EGD_MASTER_V460 && typeof window.EGD_MASTER_V460.openPaymentReceipts === 'function') {
        window.EGD_MASTER_V460.openPaymentReceipts();
      } else {
        toast('Opening receipts...');
      }
    });
    ov.querySelectorAll('[data-my-rec]').forEach((el) => {
      el.onclick = () => {
        const rec = recs.find((x) => x.receiptId === el.dataset.myRec);
        if (rec) openReceiptCardModal(rec, false);
      };
    });
    ov.querySelector('#gtuProfPayBtn')?.addEventListener('click', () => {
      if (window.EGD_MASTER_V460 && typeof window.EGD_MASTER_V460.startRazorpayProCheckout === 'function') {
        window.EGD_MASTER_V460.startRazorpayProCheckout();
      } else if (window.EGD_UPI_PAYMENT && typeof window.EGD_UPI_PAYMENT.openPaymentFlow === 'function') {
        window.EGD_UPI_PAYMENT.openPaymentFlow({
          productId: 'egd_pro_180d',
          productType: 'PRO_SUBSCRIPTION',
          productTitle: 'GTU STUDY SEM 1 PRO (₹20)',
          onUnlocked: async () => {
            if (window.STATE && window.STATE.user) { window.STATE.user.isPro = true; window.STATE.user.isPremium = true; }
            window.__egdStudentIsProActive = true;
            await syncMyReceipts(false);
          }
        });
      } else {
        toast('Payment gateway is loading. Please try again in a moment.');
      }
    });
    ov.querySelector('#gtuToggleLegacyCode')?.addEventListener('click', () => {
      const box = ov.querySelector('#gtuLegacyCodeBox');
      if (box) box.style.display = box.style.display === 'none' ? 'block' : 'none';
    });
    ov.querySelector('#gtuRedeemBtn')?.addEventListener('click', async () => {
      const code = (ov.querySelector('#gtuRedeemInp')?.value || '').trim().toUpperCase();
      if (!code) { toast('Enter your Pro activation code.'); return; }
      const devId = localStorage.getItem('egd_device_id') || '';
      const res = await apiReq('/api/gtu/pro/redeem', 'POST', { code, deviceId: devId, studentName: displayName });
      if (res.ok) {
        toast('🎉 GTU STUDY SEM 1 Pro Activated!');
        if (window.STATE && window.STATE.user) { window.STATE.user.isPro = true; window.STATE.user.isPremium = true; }
        window.__egdStudentIsProActive = true;
        if (res.data?.receipt) openReceiptCardModal(res.data.receipt, false);
        await syncMyReceipts(false);
      } else {
        toast('❌ ' + (res.data?.error || 'Invalid or already used code.'));
      }
    });
  }

  function clearLocalAuthAndShowLogin() {
    try {
      if (window.GTU_AI_TUTOR && typeof window.GTU_AI_TUTOR.close === 'function') window.GTU_AI_TUTOR.close();
      localStorage.removeItem('egd_auth_active');
      localStorage.removeItem('egd_fb_id_token');
      localStorage.removeItem('egd_fb_refresh_token');
      localStorage.removeItem('egd_refresh_token');
      localStorage.removeItem('egd_id_token');
      localStorage.removeItem('egd_secure_session_id');
      localStorage.removeItem('egd_session_user');
    } catch (_) {}
    if (window.STATE) {
      window.STATE.isAuthenticated = false;
      window.STATE.user = { uid: '', email: '', name: '', role: 'student', loggedIn: false, isPro: false };
    }
    const ov = document.getElementById('gtuSubjectsOverlay');
    if (ov) { ov.style.display = ''; ov.classList.remove('gtu-open'); }
    document.body.classList.remove('gtu-subjects-open', 'gtu-egd-tool-active');
    document.body.style.overflow = '';
    const hub = window.GTU_SUBJECTS_HUB;
    if (hub && hub.getState) hub.getState().view = 'HIDDEN';
    if (window.EGDWeb && typeof window.EGDWeb.renderAuthPage === 'function') {
      window.EGDWeb.renderAuthPage();
    } else if (typeof window.openAuthScreen === 'function') {
      window.openAuthScreen('MAIN');
    } else {
      window.location.reload();
    }
  }

  async function handleAccountLogout() {
    if (!window.confirm('Log out from GTU STUDY SEM 1?')) return;
    try {
      if (window.firebase && typeof window.firebase.auth === 'function') {
        await window.firebase.auth().signOut();
      }
    } catch (err) {
      console.warn('[GTU Auth] Sign out warning:', err);
    }
    toast('Logged out successfully.');
    clearLocalAuthAndShowLogin();
  }

  function handleAccountDelete() {
    document.getElementById('gtuDeleteAccModal')?.remove();
    const bg = document.createElement('div');
    bg.id = 'gtuDeleteAccModal';
    bg.className = 'gtu-modal-bg';
    bg.innerHTML = `
      <div class="gtu-modal" style="max-width:420px;border-color:rgba(239,68,68,0.55);">
        <div style="font-size:16px;font-weight:900;color:#FCA5A5;margin-bottom:6px;">🗑️ Delete Account Permanently?</div>
        <div style="font-size:12.5px;color:#CBD5E1;line-height:1.5;margin-bottom:12px;">
          This removes your Firebase login account permanently. Type <strong style="color:#FDE047;">DELETE</strong> below to confirm.
        </div>
        <input id="gtuDelAccConfirmInp" class="gtu-inp" placeholder="Type DELETE to confirm" autocomplete="off" />
        <div id="gtuDelAccErr" style="font-size:11.5px;color:#FCA5A5;margin-top:6px;"></div>
        <div style="display:flex;gap:8px;margin-top:12px;">
          <button type="button" class="gtu-mini-btn" id="gtuDelAccCancelBtn" style="flex:1;padding:10px;">Cancel</button>
          <button type="button" class="gtu-mini-btn danger" id="gtuDelAccDoBtn" style="flex:1;padding:10px;background:rgba(239,68,68,0.22);font-weight:900;">Delete Permanently</button>
        </div>
      </div>
    `;
    bg.onclick = (e) => { if (e.target === bg) bg.remove(); };
    document.body.appendChild(bg);
    bg.querySelector('#gtuDelAccCancelBtn').onclick = () => bg.remove();
    bg.querySelector('#gtuDelAccDoBtn').onclick = async () => {
      const val = (bg.querySelector('#gtuDelAccConfirmInp').value || '').trim().toUpperCase();
      const errEl = bg.querySelector('#gtuDelAccErr');
      if (val !== 'DELETE') { errEl.textContent = 'Please type DELETE exactly to confirm.'; return; }
      const btn = bg.querySelector('#gtuDelAccDoBtn');
      btn.disabled = true;
      btn.textContent = 'Deleting...';
      try {
        const cur = window.firebase && window.firebase.auth && window.firebase.auth().currentUser;
        if (!cur) throw new Error('Please sign in again before deleting your account.');
        await cur.delete();
        bg.remove();
        toast('Account deleted permanently.');
        clearLocalAuthAndShowLogin();
      } catch (err) {
        const code = String(err?.code || '');
        errEl.textContent = code === 'auth/requires-recent-login'
          ? 'For security, please Log Out, sign back in, and then try Delete Account.'
          : (err?.message || 'Could not delete account.');
        btn.disabled = false;
        btn.textContent = 'Delete Permanently';
      }
    };
  }

  window.GTU_ADMIN_MONETIZATION = {
    openDeveloperDashboard,
    renderDeveloperDashboard,
    openStudentProfile,
    renderStudentProfile,
    openReceiptCardModal,
    renderBottomNav,
    bindBottomNav,
    syncAdminDashboard,
    syncMyReceipts,
    handleAccountLogout,
    handleAccountDelete,
    getLogoSrc
  };
})();
