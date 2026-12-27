/**
 * EGD Drafting Studio — Unified Free Education + Pro Interactive Sheets UI Controller (v4.4.1)
 * - Keeps GTU Papers, GTU Text Solutions, All Chapters Questions & Text Solutions,
 *   Chapter-wise Theory, PYQ Questions & Text Solutions, and AI Assistant TEXT answers 100% FREE.
 * - Hooks Interactive Sheet entrypoints (`openWorkspace`, AI `'SHEET'` choice):
 *   * On Website: blocks Pro Interactive Sheets with exact English + Gujarati modal + APK link.
 *   * On Student Android App: verifies Pro via `AndroidProBridge.verifyOrPromptPro()` (opens `ProActivationActivity` ₹20 / 6 Months if not Pro).
 *   * On Developer Android App: provides 1-tap `🛡️ Admin Pro` dashboard button (`DeveloperAdminDashboardActivity`).
 */
(function initEgdWebsiteProPolicy() {
  'use strict';

  const OFFICIAL_ANDROID_APK_URL =
    'https://github.com/shivangmanvar337-design/EGD360DRAWING/releases/latest/download/EGD-PRO-RELEASE.apk';

  const NOTICE_EN =
    '🔒 Pro Content is Protected! Please download our official Android Application and log in to your account to access Pro version content.';
  const NOTICE_GU =
    'પ્રો વર્ઝનનું કન્ટેન્ટ સુરક્ષિત છે! પ્રો કન્ટેન્ટ જોવા માટે અમારી ઓફિશિયલ Android એપ્લિકેશન ડાઉનલોડ કરો અને તમારા એકાઉન્ટથી લોગીન કરો.';

  let pendingAuthorizedCallback = null;

  function isAndroidAppWebView() {
    return Boolean(window.AndroidDrmBridge || window.AndroidFileBridge || window.AndroidProBridge || window.AndroidAdminProBridge);
  }

  function isDeveloperApp() {
    return Boolean(window.AndroidAdminProBridge && typeof window.AndroidAdminProBridge.openAdminProDashboard === 'function');
  }

  function showWebsiteProInteractiveModal() {
    const existing = document.getElementById('egd-website-pro-modal');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.id = 'egd-website-pro-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.style.cssText =
      'position:fixed;inset:0;z-index:2147483645;background:rgba(15,23,42,0.7);display:flex;align-items:center;justify-content:center;padding:16px;';

    const card = document.createElement('div');
    card.style.cssText =
      'width:100%;max-width:440px;background:#FFFFFF;border-radius:18px;padding:22px;box-shadow:0 20px 50px rgba(0,0,0,0.3);font-family:system-ui,-apple-system,sans-serif;color:#0F172A;';

    card.innerHTML = `
      <div style="font-size:17px;font-weight:900;color:#0B3EA8;margin-bottom:10px;">EGD PRO — ₹20 / 6 Months</div>
      <p style="font-size:14px;line-height:1.55;margin:0 0 12px;color:#0F172A;font-weight:600;">${NOTICE_EN}</p>
      <p style="font-size:13.5px;line-height:1.6;margin:0 0 18px;color:#334155;">${NOTICE_GU}</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        <button type="button" id="egdWebsiteBuyProRzpBtn"
           style="flex:1;min-width:170px;border:0;background:linear-gradient(135deg,#0B3EA8,#2563EB);color:#FFFFFF;padding:12px 14px;border-radius:12px;font-size:13.5px;font-weight:800;cursor:pointer;">
           💳 Buy Pro — ₹20 (Razorpay)
        </button>
        <a href="${OFFICIAL_ANDROID_APK_URL}" target="_blank" rel="noopener noreferrer"
           style="flex:1;min-width:160px;text-align:center;text-decoration:none;background:#0B3EA8;color:#FFFFFF;padding:12px 14px;border-radius:12px;font-size:13.5px;font-weight:800;">
           Download Android App
        </a>
        <button type="button" id="egdWebsiteProCloseBtn"
           style="border:1px solid #CBD5E1;background:#F8FAFC;color:#0F172A;padding:12px 16px;border-radius:12px;font-size:13.5px;font-weight:700;cursor:pointer;">
           Close
        </button>
      </div>
    `;

    overlay.appendChild(card);
    document.body.appendChild(overlay);
    const buyBtn = document.getElementById('egdWebsiteBuyProRzpBtn');
    if (buyBtn) buyBtn.onclick = () => { overlay.remove(); if (window.EGD_MASTER_V460 && window.EGD_MASTER_V460.startRazorpayProCheckout) window.EGD_MASTER_V460.startRazorpayProCheckout(); };
    const closeBtn = document.getElementById('egdWebsiteProCloseBtn');
    if (closeBtn) closeBtn.onclick = () => overlay.remove();
    overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
  }

  function detectSourceType(qid) {
    const s = String(qid || '').toUpperCase();
    if (s.includes('GTU') || s.includes('PAPER')) return 'GTU_PAPER';
    if (s.includes('PYQ')) return 'PYQ';
    if (s.includes('AI')) return 'AI_ASSISTANT';
    return 'CHAPTER';
  }

  function guardInteractiveSheetAction(sourceType, questionId, onAuthorized) {
    if (isDeveloperApp()) {
      if (typeof onAuthorized === 'function') onAuthorized();
      return true;
    }
    if (!isAndroidAppWebView()) {
      showWebsiteProInteractiveModal();
      return false;
    }
    if (window.AndroidProBridge && typeof window.AndroidProBridge.verifyOrPromptPro === 'function') {
      pendingAuthorizedCallback = typeof onAuthorized === 'function' ? onAuthorized : null;
      window.AndroidProBridge.verifyOrPromptPro(String(sourceType || 'CHAPTER'), String(questionId || ''));
      return true;
    }
    if (typeof onAuthorized === 'function') onAuthorized();
    return true;
  }

  window.addEventListener('egd-pro-interactive-authorized', () => {
    const cb = pendingAuthorizedCallback;
    pendingAuthorizedCallback = null;
    if (typeof cb === 'function') cb();
  });

  function installInteractiveSheetWrappers() {
    // 1. Wrap openWorkspace(qid, step) -> guards ONLY Interactive Sheet studio (never Free questions/text/theory!)
    if (typeof window.openWorkspace === 'function' && !window.openWorkspace.__egdProWrapped) {
      const origOpenWorkspace = window.openWorkspace;
      const wrapped = function (qid, step) {
        return guardInteractiveSheetAction(detectSourceType(qid), String(qid || 'sheet'), () => {
          origOpenWorkspace.call(window, qid, step);
        });
      };
      wrapped.__egdProWrapped = true;
      window.openWorkspace = wrapped;
    }

    // 2. Wrap AI Assistant view chooser -> 'TEXT' stays 100% FREE, ONLY 'SHEET' requires Pro!
    if (typeof window.__egdAiChooseView === 'function' && !window.__egdAiChooseView.__egdProWrapped) {
      const origChoose = window.__egdAiChooseView;
      const wrappedAi = function (turnIdx, mode) {
        if (String(mode || '').toUpperCase() === 'SHEET') {
          return guardInteractiveSheetAction('AI_ASSISTANT', `AI_TURN_${turnIdx}`, () => {
            origChoose.call(window, turnIdx, mode);
          });
        }
        return origChoose.call(window, turnIdx, mode);
      };
      wrappedAi.__egdProWrapped = true;
      window.__egdAiChooseView = wrappedAi;
    }
  }

  function syncAuthScopedButtons() {
    const user = (function () {
      try {
        if (window.STATE && window.STATE.isAuthenticated === true) return { uid: window.STATE.uid || 'native_auth' };
        if (typeof localStorage !== 'undefined' && localStorage.getItem('egd_auth_active') === '1') return { uid: 'local_auth' };
        return window.firebase?.auth?.()?.currentUser || null;
      } catch (_) {
        return null;
      }
    })();
    const offlineBtn = document.getElementById('egd-offline-fab');
    if (offlineBtn) offlineBtn.style.display = user ? '' : 'none';

    const existingPro = document.getElementById('egd-pro-quick-fab');
    const existingDevFab = document.getElementById('egd-dev-admin-pro-fab');
    if (!user) {
      if (existingPro) existingPro.remove();
      if (existingDevFab) existingDevFab.remove();
      return;
    }
    if (isDeveloperApp()) {
      // Render Admin Pro Code Generator button inside Developer Dashboard AND as quick-access pill when signed in
      if (existingPro) existingPro.remove();
      const dashHost = document.querySelector('#devOnlyRegisteredStudentsCard, #devDashboard, .dev-dashboard, [data-dev-dashboard]');
      if (dashHost && !document.getElementById('egd-dev-dash-admin-pro-btn')) {
        const b = document.createElement('button');
        b.id = 'egd-dev-dash-admin-pro-btn';
        b.type = 'button';
        b.textContent = '🛡️ Admin Pro Codes & Dashboard (₹20 / 180 Days)';
        b.style.cssText = 'width:100%;margin:10px 0;border:0;border-radius:12px;padding:13px 16px;background:linear-gradient(135deg,#0B3EA8,#2563EB);color:#FFFFFF;font-size:13.5px;font-weight:800;cursor:pointer;';
        b.onclick = () => window.AndroidAdminProBridge.openAdminProDashboard();
        dashHost.prepend(b);
      }
      if (false && !existingDevFab && document.body) { // v4.6.2: duplicate floating button removed
        const fab = document.createElement('button');
        fab.id = 'egd-dev-admin-pro-fab';
        fab.type = 'button';
        fab.textContent = '🛡️ Pro Codes';
        fab.style.cssText = 'position:fixed;left:14px;bottom:122px;z-index:2147483000;border:0;border-radius:999px;padding:9px 14px;background:linear-gradient(135deg,#0B3EA8,#2563EB);color:#FFFFFF;font-size:12px;font-weight:800;box-shadow:0 6px 16px rgba(11,62,168,0.35);cursor:pointer;';
        fab.onclick = () => window.AndroidAdminProBridge.openAdminProDashboard();
        document.body.appendChild(fab);
      }
      return;
    }
    if (window.AndroidProBridge && typeof window.AndroidProBridge.openProActivation === 'function') {
      // Hide Pro ₹20 button automatically once Pro is active
      if (window.__egdStudentIsProActive === true) {
        if (existingPro) existingPro.remove();
        return;
      }
      if (false && !existingPro && document.body) { // v4.6.2: duplicate floating Pro button removed
        const btn = document.createElement('button');
        btn.id = 'egd-pro-quick-fab';
        btn.type = 'button';
        btn.textContent = '👑 Pro ₹20';
        btn.style.cssText = 'position:fixed;left:14px;bottom:122px;z-index:2147483000;border:0;border-radius:999px;padding:9px 14px;background:linear-gradient(135deg,#D97706,#F59E0B);color:#FFFFFF;font-size:12px;font-weight:800;box-shadow:0 6px 16px rgba(217,119,6,0.35);cursor:pointer;';
        btn.onclick = () => { if (window.EGD_MASTER_V460 && typeof window.EGD_MASTER_V460.openProCodeEntryWithPolicy === 'function') { window.EGD_MASTER_V460.startRazorpayProCheckout(); } else { (window.EGD_MASTER_V460 && window.EGD_MASTER_V460.openProCodeEntryWithPolicy ? window.EGD_MASTER_V460.startRazorpayProCheckout() : null); } };
        document.body.appendChild(btn);
      }
    }
  }

  function installProQuickAccessButton() {
    syncAuthScopedButtons();
    setInterval(syncAuthScopedButtons, 1500);
    window.addEventListener('egd-pro-interactive-authorized', () => {
      window.__egdStudentIsProActive = true;
      syncAuthScopedButtons();
    });
  }

  window.EGD_PRO_POLICY = {
    version: '4.4.2',
    priceInr: 20,
    durationDays: 180,
    officialAndroidApkUrl: OFFICIAL_ANDROID_APK_URL,
    noticeEn: NOTICE_EN,
    noticeGu: NOTICE_GU,
    isAndroidAppWebView,
    showWebsiteProInteractiveModal,
    guardInteractiveSheetAction
  };

  function boot() {
    installInteractiveSheetWrappers();
    installProQuickAccessButton();
    setTimeout(installInteractiveSheetWrappers, 1200);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
