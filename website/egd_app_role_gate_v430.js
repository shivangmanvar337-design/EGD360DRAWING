/**
 * EGD Drafting Studio — Strict Student / Developer App Separation Role Gate (v4.3.0)
 *
 * Enforces server-verified, fail-closed role separation between:
 *  - Student App   (com.egd.app,    window.EGD_APP_CHANNEL = 'student')   -> STUDENT ONLY
 *  - Developer App (com.egd360.app, window.EGD_APP_CHANNEL = 'developer') -> DEVELOPER ONLY
 *
 * Never trusts local storage, email string checks, or client-side flags.
 * Always verifies against Cloudflare Worker /api/auth/verify-role using a live Firebase ID token.
 */
(function initEgdStrictRoleGateV430() {
  'use strict';

  if (window.__EGD_ROLE_GATE_V430_LOADED) return;
  window.__EGD_ROLE_GATE_V430_LOADED = true;

  const WORKER_BASE =
    (typeof window.EGD_WORKER_BASE === 'string' && window.EGD_WORKER_BASE) ||
    'https://egd-pro-fcm-backend.shivangmanvar337.workers.dev';

  const STUDENT_APP_DEV_BLOCK_MSG =
    'Developer accounts cannot access the Student Application. Please use EGD Drafting Studio Developer.';
  const DEV_APP_STUDENT_BLOCK_MSG =
    'This application is restricted to authorized Developer accounts. Please use EGD Drafting Studio Student.';

  function getAppChannel() {
    try {
      const explicit = String(window.EGD_APP_CHANNEL || '').trim().toLowerCase();
      if (explicit === 'student' || explicit === 'developer' || explicit === 'web') return explicit;
      const params = new URLSearchParams(window.location.search || '');
      const fromUrl = String(params.get('app_channel') || '').trim().toLowerCase();
      if (fromUrl === 'student' || fromUrl === 'developer' || fromUrl === 'web') return fromUrl;
    } catch (_) {}
    return 'web';
  }

  const APP_CHANNEL = getAppChannel();
  let verifiedUid = '';
  let verifiedRole = '';
  let verifyInFlight = null;
  let lastRejectionMessage = '';

  // ---------------------------------------------------------------------------
  // 1. Global fetch wrapper: attach X-EGD-App-Channel & block /api/admin/* in Student App
  // ---------------------------------------------------------------------------
  if (typeof window.fetch === 'function' && !window.__EGD_V430_FETCH_WRAPPED) {
    window.__EGD_V430_FETCH_WRAPPED = true;
    const origFetch = window.fetch.bind(window);
    window.fetch = function egdRoleGateFetch(input, init) {
      try {
        const urlStr = typeof input === 'string' ? input : (input && input.url) || '';
        const isWorkerCall =
          urlStr.indexOf('egd-pro-fcm-backend.shivangmanvar337.workers.dev') !== -1 ||
          urlStr.indexOf('/api/') === 0;

        if (isWorkerCall && (APP_CHANNEL === 'student' || APP_CHANNEL === 'developer')) {
          // Defense-in-depth: Student App must never invoke administrative APIs
          if (APP_CHANNEL === 'student' && urlStr.indexOf('/api/admin/') !== -1) {
            return Promise.resolve(
              new Response(
                JSON.stringify({
                  ok: false,
                  allowed: false,
                  code: 'APP_ROLE_MISMATCH',
                  appChannel: 'student',
                  error: STUDENT_APP_DEV_BLOCK_MSG
                }),
                { status: 403, headers: { 'Content-Type': 'application/json' } }
              )
            );
          }

          const nextInit = Object.assign({}, init || {});
          const headers = new Headers(
            nextInit.headers || (input && typeof input !== 'string' ? input.headers : undefined) || {}
          );
          if (!headers.has('X-EGD-App-Channel')) {
            headers.set('X-EGD-App-Channel', APP_CHANNEL);
          }
          nextInit.headers = headers;
          return origFetch(input, nextInit);
        }
      } catch (_) {}
      return origFetch(input, init);
    };
  }

  // ---------------------------------------------------------------------------
  // 2. Overlay & Rejection Banner Helpers
  // ---------------------------------------------------------------------------
  function ensureGateStyles() {
    if (document.getElementById('egd-v430-role-gate-styles')) return;
    const style = document.createElement('style');
    style.id = 'egd-v430-role-gate-styles';
    let css = `
      #egd-v430-role-gate-overlay {
        position: fixed; inset: 0; z-index: 2147483640;
        background: rgba(15, 23, 42, 0.94);
        display: flex; align-items: center; justify-content: center;
        padding: 24px; font-family: system-ui, -apple-system, sans-serif;
      }
      #egd-v430-role-gate-card {
        background: #ffffff; color: #0f172a; border-radius: 16px;
        max-width: 420px; width: 100%; padding: 24px;
        box-shadow: 0 20px 50px rgba(0, 0, 0, 0.35);
        text-align: center;
      }
      #egd-v430-role-gate-card h3 {
        margin: 0 0 10px 0; font-size: 18px; color: #0f172a;
      }
      #egd-v430-role-gate-card p {
        margin: 0 0 18px 0; font-size: 14px; line-height: 1.5; color: #334155;
      }
      .egd-v430-gate-btn {
        display: inline-block; padding: 10px 18px; border-radius: 10px;
        border: none; font-weight: 600; font-size: 14px; cursor: pointer;
        margin: 4px;
      }
      .egd-v430-gate-btn-primary { background: #1d4ed8; color: #fff; }
      .egd-v430-gate-btn-danger { background: #dc2626; color: #fff; }
      #egd-v430-login-rejection-banner {
        position: fixed; top: 16px; left: 50%; transform: translateX(-50%);
        z-index: 2147483645; max-width: 92vw; width: 440px;
        background: #fef2f2; border: 2px solid #dc2626; color: #991b1b;
        border-radius: 12px; padding: 14px 16px;
        box-shadow: 0 12px 32px rgba(220, 38, 38, 0.25);
        font-family: system-ui, -apple-system, sans-serif;
        font-size: 14px; line-height: 1.45;
      }
      #egd-v430-login-rejection-banner .egd-v430-banner-title {
        font-weight: 700; margin-bottom: 4px; color: #7f1d1d;
      }
      #egd-v430-login-rejection-banner .egd-v430-banner-close {
        margin-top: 10px; background: #dc2626; color: #fff; border: none;
        padding: 6px 14px; border-radius: 8px; font-weight: 600; cursor: pointer;
      }
    `;

    // Student App strict UI isolation: never display Developer-only controls or panels
    if (APP_CHANNEL === 'student') {
      css += `
        #admin-panel,
        #dev-dashboard,
        #egd-dev-dashboard,
        #egd-v416-dev-notif-modal,
        #egd-v422-plus-fab,
        .egd-v422-plus-btn,
        .egd-v422-folder-menu-btn,
        .egd-dev-only,
        .dev-only,
        [data-egd-dev-only="true"],
        [onclick*="openAdminPanel"],
        [onclick*="openDeveloperNotificationManagement"],
        [onclick*="openEgdV421CreateFolderDialog"] {
          display: none !important;
          visibility: hidden !important;
          pointer-events: none !important;
        }
      `;
    }

    style.textContent = css;
    (document.head || document.documentElement).appendChild(style);
  }

  function showBlockingOverlay(title, message, options) {
    ensureGateStyles();
    let overlay = document.getElementById('egd-v430-role-gate-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'egd-v430-role-gate-overlay';
      document.body.appendChild(overlay);
    }
    const opts = options || {};
    overlay.innerHTML = '';
    const card = document.createElement('div');
    card.id = 'egd-v430-role-gate-card';
    const h3 = document.createElement('h3');
    h3.textContent = title;
    const p = document.createElement('p');
    p.textContent = message;
    card.appendChild(h3);
    card.appendChild(p);

    if (opts.showRetry) {
      const retryBtn = document.createElement('button');
      retryBtn.className = 'egd-v430-gate-btn egd-v430-gate-btn-primary';
      retryBtn.textContent = 'Retry Verification';
      retryBtn.onclick = function () {
        const u = getCurrentFirebaseUser();
        if (u) verifyCurrentSessionFailClosed(u, { forceRefresh: true });
      };
      card.appendChild(retryBtn);
    }
    if (opts.showSignOut) {
      const outBtn = document.createElement('button');
      outBtn.className = 'egd-v430-gate-btn egd-v430-gate-btn-danger';
      outBtn.textContent = 'Sign Out';
      outBtn.onclick = function () {
        forceSignOutAndReturnToLogin(opts.signOutMessage || '');
      };
      card.appendChild(outBtn);
    }
    overlay.appendChild(card);
  }

  function hideBlockingOverlay() {
    const overlay = document.getElementById('egd-v430-role-gate-overlay');
    if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
  }

  function showRejectionBanner(message) {
    if (!message) return;
    lastRejectionMessage = message;
    ensureGateStyles();
    let banner = document.getElementById('egd-v430-login-rejection-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'egd-v430-login-rejection-banner';
      banner.setAttribute('role', 'alert');
      document.body.appendChild(banner);
    }
    banner.innerHTML = '';
    const title = document.createElement('div');
    title.className = 'egd-v430-banner-title';
    title.textContent = APP_CHANNEL === 'student' ? 'Access Denied — Student App' : 'Access Denied — Developer App';
    const body = document.createElement('div');
    body.className = 'egd-v430-banner-body';
    body.textContent = message;
    const closeBtn = document.createElement('button');
    closeBtn.className = 'egd-v430-banner-close';
    closeBtn.textContent = 'OK';
    closeBtn.onclick = function () {
      if (banner.parentNode) banner.parentNode.removeChild(banner);
    };
    banner.appendChild(title);
    banner.appendChild(body);
    banner.appendChild(closeBtn);
  }

  // ---------------------------------------------------------------------------
  // 3. Session Clearing & Forced Sign-Out
  // ---------------------------------------------------------------------------
  function clearRestrictedSessionState() {
    verifiedUid = '';
    verifiedRole = '';
    try {
      window.isDeveloper = false;
      window.egdIsDeveloper = false;
      window.__egdVerifiedDeveloper = false;
      window.__egdVerifiedRole = '';
      window.currentUser = null;
    } catch (_) {}

    const keysToRemove = [
      'egd_role',
      'egd_user_role',
      'egd_is_dev',
      'egd_is_developer',
      'egd_admin_mode',
      'egd_dev_mode',
      'egd_dev_dashboard',
      'egd_pending_admin_nav',
      'egd_auth_user',
      'egd_current_user',
      'egd_cached_profile',
      'egd_id_token',
      'egd_last_screen'
    ];
    for (const store of [window.localStorage, window.sessionStorage]) {
      try {
        if (!store) continue;
        for (const k of keysToRemove) store.removeItem(k);
        // Also clear any cached Firebase / EGD admin keys
        const allKeys = [];
        for (let i = 0; i < store.length; i++) {
          const k = store.key(i);
          if (k && /^(egd_admin|egd_dev|egd_role|egd_pending_admin)/i.test(k)) {
            allKeys.push(k);
          }
        }
        for (const k of allKeys) store.removeItem(k);
      } catch (_) {}
    }
  }

  async function forceSignOutAndReturnToLogin(message) {
    clearRestrictedSessionState();
    hideBlockingOverlay();

    // Sign out web Firebase Auth
    try {
      if (window.firebase && typeof window.firebase.auth === 'function') {
        const auth = window.firebase.auth();
        if (auth && typeof auth.signOut === 'function') {
          await auth.signOut();
        }
      }
    } catch (_) {}

    // Sign out native Android FirebaseAuth + Biometric lock state
    try {
      if (window.AndroidGoogleAuthBridge && typeof window.AndroidGoogleAuthBridge.signOutGoogle === 'function') {
        window.AndroidGoogleAuthBridge.signOutGoogle();
      }
    } catch (_) {}
    try {
      if (window.AndroidBiometricBridge && typeof window.AndroidBiometricBridge.onUserLoggedOut === 'function') {
        window.AndroidBiometricBridge.onUserLoggedOut();
      }
    } catch (_) {}

    // Return UI to login screen & close any open dashboards
    try {
      const appContainer = document.getElementById('app-container') || document.getElementById('main-app');
      if (appContainer) appContainer.style.display = 'none';
      const adminPanel = document.getElementById('admin-panel');
      if (adminPanel) adminPanel.style.display = 'none';
      const authScreen =
        document.getElementById('auth-screen') ||
        document.getElementById('login-screen') ||
        document.getElementById('egd-auth-overlay');
      if (authScreen) authScreen.style.display = 'flex';
      if (typeof window.showAuthScreen === 'function') {
        window.showAuthScreen();
      }
    } catch (_) {}

    if (message) {
      showRejectionBanner(message);
    }
  }

  function getCurrentFirebaseUser() {
    try {
      if (window.firebase && typeof window.firebase.auth === 'function') {
        return window.firebase.auth().currentUser || null;
      }
    } catch (_) {}
    return null;
  }

  // ---------------------------------------------------------------------------
  // 4. Core Fail-Closed Server Role Verification
  // ---------------------------------------------------------------------------
  async function verifyCurrentSessionFailClosed(user, options) {
    if (APP_CHANNEL !== 'student' && APP_CHANNEL !== 'developer') {
      return { ok: true, allowed: true, channel: 'web' };
    }
    if (!user || !user.uid) {
      clearRestrictedSessionState();
      hideBlockingOverlay();
      return { ok: false, allowed: false, reason: 'NO_USER' };
    }

    const opts = options || {};
    if (!opts.forceRefresh && verifiedUid === user.uid && verifiedRole) {
      hideBlockingOverlay();
      return { ok: true, allowed: true, uid: verifiedUid, role: verifiedRole, channel: APP_CHANNEL };
    }

    if (verifyInFlight) return verifyInFlight;

    verifyInFlight = (async () => {
      showBlockingOverlay(
        'Verifying Account Authorization',
        APP_CHANNEL === 'student'
          ? 'Checking your Student account permissions with the EGD server...'
          : 'Checking your Developer account authorization with the EGD server...',
        { showRetry: false, showSignOut: false }
      );

      let idToken = '';
      try {
        idToken = await user.getIdToken(Boolean(opts.forceRefresh));
      } catch (e) {
        try {
          idToken = await user.getIdToken();
        } catch (_) {}
      }

      if (!idToken) {
        showBlockingOverlay(
          'Authorization Verification Required',
          'Could not retrieve a valid Firebase session token. Access is blocked until verified.',
          { showRetry: true, showSignOut: true }
        );
        return { ok: false, allowed: false, code: 'TOKEN_UNAVAILABLE' };
      }

      try {
        const res = await fetch(
          `${WORKER_BASE}/api/auth/verify-role?appChannel=${encodeURIComponent(APP_CHANNEL)}`,
          {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${idToken}`,
              'X-EGD-App-Channel': APP_CHANNEL
            },
            cache: 'no-store'
          }
        );

        const data = await res.json().catch(() => ({}));

        // Explicit rejection by server (HTTP 403 or mismatched role)
        if (APP_CHANNEL === 'student') {
          if (
            res.status === 403 ||
            data.code === 'DEVELOPER_BLOCKED_IN_STUDENT_APP' ||
            data.role === 'developer' ||
            data.isDeveloper === true
          ) {
            const msg = data.error || STUDENT_APP_DEV_BLOCK_MSG;
            await forceSignOutAndReturnToLogin(msg);
            return { ok: false, allowed: false, code: 'DEVELOPER_BLOCKED_IN_STUDENT_APP', error: msg };
          }
          if (res.ok && data.ok === true && data.allowed === true && data.role === 'student' && !data.isDeveloper) {
            verifiedUid = user.uid;
            verifiedRole = 'student';
            window.isDeveloper = false;
            window.egdIsDeveloper = false;
            window.__egdVerifiedDeveloper = false;
            window.__egdVerifiedRole = 'student';
            hideBlockingOverlay();
            enforceStudentUiIsolation();
            return { ok: true, allowed: true, role: 'student', uid: user.uid };
          }
        }

        if (APP_CHANNEL === 'developer') {
          if (
            res.status === 403 ||
            data.code === 'STUDENT_BLOCKED_IN_DEVELOPER_APP' ||
            (res.ok && (data.role !== 'developer' || data.isDeveloper !== true))
          ) {
            const msg = data.error || DEV_APP_STUDENT_BLOCK_MSG;
            await forceSignOutAndReturnToLogin(msg);
            return { ok: false, allowed: false, code: 'STUDENT_BLOCKED_IN_DEVELOPER_APP', error: msg };
          }
          if (res.ok && data.ok === true && data.allowed === true && data.role === 'developer' && data.isDeveloper === true) {
            verifiedUid = user.uid;
            verifiedRole = 'developer';
            window.isDeveloper = true;
            window.egdIsDeveloper = true;
            window.__egdVerifiedDeveloper = true;
            window.__egdVerifiedRole = 'developer';
            hideBlockingOverlay();
            activateDeveloperAppExperience();
            return { ok: true, allowed: true, role: 'developer', uid: user.uid };
          }
        }

        // Any unexpected status -> FAIL CLOSED
        showBlockingOverlay(
          'Authorization Check Failed',
          'Unable to verify your account role with the server. Access cannot be granted until verification succeeds.',
          { showRetry: true, showSignOut: true }
        );
        return { ok: false, allowed: false, code: 'VERIFICATION_FAILED_CLOSED', status: res.status };
      } catch (err) {
        // Network / offline error -> FAIL CLOSED (never grant access offline or from localStorage)
        showBlockingOverlay(
          'Network Required for Role Verification',
          'Cannot verify your account authorization because the server is unreachable. Please check your internet connection and retry.',
          { showRetry: true, showSignOut: true }
        );
        return { ok: false, allowed: false, code: 'NETWORK_FAIL_CLOSED', error: String(err && err.message ? err.message : err) };
      }
    })();

    try {
      return await verifyInFlight;
    } finally {
      verifyInFlight = null;
    }
  }

  // ---------------------------------------------------------------------------
  // 5. Student App Strict UI Isolation (No Developer UI / Routes / Admin Actions)
  // ---------------------------------------------------------------------------
  function enforceStudentUiIsolation() {
    if (APP_CHANNEL !== 'student') return;
    ensureGateStyles();

    const blockedFns = [
      'openAdminPanel',
      'renderAdminPanel',
      'openDeveloperNotificationManagement',
      'openEgdV421CreateFolderDialog',
      'egdOpenFolderMenu',
      'openDevSettings',
      'openManagePremiumModal',
      'openAdminPaymentsPanel'
    ];
    for (const fnName of blockedFns) {
      try {
        Object.defineProperty(window, fnName, {
          configurable: true,
          writable: true,
          value: function blockedInStudentApp() {
            return false;
          }
        });
      } catch (_) {
        try {
          window[fnName] = function blockedInStudentApp() { return false; };
        } catch (__) {}
      }
    }

    const purgeDevDom = () => {
      try {
        const selectors = [
          '#admin-panel',
          '#dev-dashboard',
          '#egd-dev-dashboard',
          '#egd-v422-plus-fab',
          '.egd-v422-plus-btn',
          '.egd-v422-folder-menu-btn',
          '[data-egd-dev-only="true"]'
        ];
        for (const sel of selectors) {
          document.querySelectorAll(sel).forEach((el) => {
            if (el && el.parentNode) el.parentNode.removeChild(el);
          });
        }
      } catch (_) {}
    };

    purgeDevDom();
    if (!window.__EGD_V430_STUDENT_OBSERVER && document.body) {
      const obs = new MutationObserver(purgeDevDom);
      obs.observe(document.body, { childList: true, subtree: true });
      window.__EGD_V430_STUDENT_OBSERVER = obs;
    }
  }

  // ---------------------------------------------------------------------------
  // 6. Developer App Experience Activation
  // ---------------------------------------------------------------------------
  function activateDeveloperAppExperience() {
    if (APP_CHANNEL !== 'developer') return;
    try {
      document.title = 'EGD Drafting Studio Developer';
      document.documentElement.setAttribute('data-egd-app-channel', 'developer');
      // Auto-open Developer Dashboard on verified Developer login if available
      setTimeout(() => {
        try {
          if (typeof window.openAdminPanel === 'function' && !window.__egdDevDashboardAutoOpened) {
            window.__egdDevDashboardAutoOpened = true;
            window.openAdminPanel();
          }
        } catch (_) {}
      }, 350);
    } catch (_) {}
  }

  // ---------------------------------------------------------------------------
  // 7. Attach to Firebase Auth State & App Lifecycle
  // ---------------------------------------------------------------------------
  function attachAuthHooks() {
    if (APP_CHANNEL === 'student') {
      enforceStudentUiIsolation();
    } else if (APP_CHANNEL === 'developer') {
      document.title = 'EGD Drafting Studio Developer';
      document.documentElement.setAttribute('data-egd-app-channel', 'developer');
    }

    const pollInterval = setInterval(() => {
      try {
        if (window.firebase && typeof window.firebase.auth === 'function') {
          clearInterval(pollInterval);
          const auth = window.firebase.auth();
          auth.onAuthStateChanged((user) => {
            if (user) {
              verifyCurrentSessionFailClosed(user, { forceRefresh: false });
            } else {
              clearRestrictedSessionState();
              hideBlockingOverlay();
            }
          });
        }
      } catch (_) {}
    }, 150);

    // Re-verify on app foreground resume to prevent bypass via closing/reopening
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        const user = getCurrentFirebaseUser();
        if (user) {
          verifyCurrentSessionFailClosed(user, { forceRefresh: true });
        }
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', attachAuthHooks);
  } else {
    attachAuthHooks();
  }

  window.EGD_ROLE_GATE = {
    version: '4.3.0',
    appChannel: APP_CHANNEL,
    STUDENT_APP_DEV_BLOCK_MSG,
    DEV_APP_STUDENT_BLOCK_MSG,
    getAppChannel,
    verifyCurrentSessionFailClosed,
    clearRestrictedSessionState,
    forceSignOutAndReturnToLogin,
    enforceStudentUiIsolation,
    isSessionVerifiedForChannel: function () {
      return Boolean(verifiedUid && verifiedRole);
    },
    getLastRejectionMessage: function () {
      return lastRejectionMessage;
    }
  };
})();
