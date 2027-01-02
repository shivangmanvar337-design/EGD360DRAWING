/* ============================================================================
 * EGD DRAFTING STUDI — UNIFIED AUTHENTICATION, USER SYNC & SECURITY (v415)
 * Shared across Website (https://egd360drawing.web.app) & Android APK
 * - One Firebase Account (UID) across Website + Android
 * - Optional Email Verification (never mandatory, never blocks login)
 * - Direct Email+Password Login (no mandatory Email OTP for normal login)
 * - Centralized 4-Wrong-Attempt -> 15-Minute Server Lockout + Live Countdown
 * - Persistent Random Device ID + New Device Security Email Alert
 * ============================================================================ */
(function initEgdUnifiedAuthV415() {
  if (window.__egdUnifiedAuthV415Loaded) return;
  window.__egdUnifiedAuthV415Loaded = true;

  const WORKER_BASE = 'https://egd-pro-fcm-backend.shivangmanvar337.workers.dev';
  const PRIMARY_ADMIN_UID = 'wndMxxj8LmOGBYkJX7gklU9J9ty1';
  const DEVICE_ID_KEY = 'egd_trusted_device_id';
  const VERIFY_DISMISS_KEY = 'egd_email_verify_banner_dismissed';
  const DEFAULT_RECAPTCHA_V3_SITE_KEY = '6LfOSlMuAAAAAHUlDHDPPnyK3x-TIqZSezHs2L6o';
  const IGNORED_RECAPTCHA_KEYS = new Set([
    '6LcdrT8uAAAAADU1IZYoeXuTVgr65emWpzuJQij8',
    '6LfOSIMuAAAAAHUIDHDPPnyK3x-TIqZSezHs2L60'
  ]);

  const MSG_LOCK_1 = 'YOU ENTERED AN INCORRECT PASSWORD/OTP 4 TIMES. YOUR ACCOUNT IS BLOCKED FOR 15 MINUTES.';
  const MSG_LOCK_2 = 'PLEASE TRY AGAIN AFTER THE BLOCK PERIOD EXPIRES.';

  let lockCountdownTimer = null;
  let rcScriptPromise = null;

  function getRecaptchaV3SiteKey() {
    const fromWin = String((typeof window !== 'undefined' && window.EGD_RECAPTCHA_V3_SITE_KEY) || '').trim();
    if (fromWin && !IGNORED_RECAPTCHA_KEYS.has(fromWin)) return fromWin;
    try {
      const fromLs = String(localStorage.getItem('gtu_recaptcha_v3_site_key') || '').trim();
      if (fromLs && !IGNORED_RECAPTCHA_KEYS.has(fromLs)) return fromLs;
    } catch (_) {}
    return DEFAULT_RECAPTCHA_V3_SITE_KEY;
  }

  function isWebHttpOrigin() {
    try {
      return typeof location !== 'undefined' && (location.protocol === 'https:' || location.protocol === 'http:');
    } catch (_) {
      return false;
    }
  }

  function loadRecaptchaV3Script() {
    if (typeof window === 'undefined' || !isWebHttpOrigin()) return Promise.resolve(false);
    const siteKey = getRecaptchaV3SiteKey();
    if (!siteKey) return Promise.resolve(false);
    if (window.grecaptcha && window.grecaptcha.enterprise && typeof window.grecaptcha.enterprise.execute === 'function') {
      return Promise.resolve(true);
    }
    if (rcScriptPromise) return rcScriptPromise;
    rcScriptPromise = new Promise((resolve) => {
      const existing = document.querySelector('script[src*="recaptcha/enterprise.js"]');
      const waitReady = () => {
        const started = Date.now();
        const poll = () => {
          const gre = window.grecaptcha && window.grecaptcha.enterprise;
          if (gre && typeof gre.ready === 'function') {
            try { gre.ready(() => resolve(true)); } catch (_) { resolve(true); }
            return;
          }
          if (Date.now() - started > 7000) {
            resolve(false);
            return;
          }
          setTimeout(poll, 120);
        };
        poll();
      };
      if (existing) {
        existing.addEventListener('load', waitReady, { once: true });
        existing.addEventListener('error', () => resolve(false), { once: true });
        waitReady();
        return;
      }
      const s = document.createElement('script');
      s.src = `https://www.google.com/recaptcha/enterprise.js?render=${encodeURIComponent(siteKey)}`;
      s.async = true;
      s.defer = true;
      s.onload = waitReady;
      s.onerror = () => {
        rcScriptPromise = null;
        resolve(false);
      };
      document.head.appendChild(s);
    });
    return rcScriptPromise;
  }

  async function getRecaptchaV3Token(action = 'auth_login', timeoutMs = 6000) {
    if (detectPlatform() !== 'website' || !isWebHttpOrigin()) return '';
    const siteKey = getRecaptchaV3SiteKey();
    if (!siteKey) return '';
    const ok = await loadRecaptchaV3Script();
    if (!ok) return '';
    return await new Promise((resolve) => {
      const gre = window.grecaptcha && window.grecaptcha.enterprise;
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
        const execNow = () => {
          Promise.resolve(gre.execute(siteKey, { action }))
            .then((tok) => finish(tok))
            .catch(() => finish(''));
        };
        if (typeof gre.ready === 'function') gre.ready(execNow);
        else execNow();
      } catch (_) {
        finish('');
      }
    });
  }

  function showAuthInlineError(msg) {
    const errEl = document.getElementById('egdwAuthError');
    const okEl = document.getElementById('egdwAuthSuccess');
    if (okEl) { okEl.style.display = 'none'; okEl.textContent = ''; }
    if (errEl) {
      errEl.textContent = msg;
      errEl.style.display = msg ? 'block' : 'none';
    }
  }

  function updateRecaptchaBadgeText(text, color = '#6EE7B7') {
    const el = document.getElementById('egdwRecaptchaV3Status');
    if (!el) return;
    el.textContent = text;
    el.style.color = color;
  }

  function detectPlatform() {
    try {
      if (
        window.AndroidGoogleAuthBridge ||
        window.AndroidEmailMfaAuthBridge ||
        window.AndroidNativeBridge ||
        window.AndroidGoogleAuth ||
        /EGD360App|wv\)/i.test(navigator.userAgent || '') ||
        (location && location.protocol === 'file:')
      ) {
        return 'android';
      }
    } catch (_) {}
    return 'website';
  }

  function detectDeviceLabel() {
    const plat = detectPlatform();
    const ua = String((navigator && navigator.userAgent) || '');
    if (plat === 'android') {
      const m = ua.match(/Android\s[\d.]+;\s*([^;)]+)/i);
      const model = m && m[1] ? m[1].trim() : 'Android Device';
      return `Android App (${model})`;
    }
    let browser = 'Web Browser';
    if (/Edg\//i.test(ua)) browser = 'Edge';
    else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = 'Chrome';
    else if (/Firefox\//i.test(ua)) browser = 'Firefox';
    else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';

    let os = 'Desktop';
    if (/Android/i.test(ua)) os = 'Android Mobile';
    else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
    else if (/Windows/i.test(ua)) os = 'Windows';
    else if (/Mac OS X/i.test(ua)) os = 'macOS';
    else if (/Linux/i.test(ua)) os = 'Linux';
    return `${browser} on ${os}`;
  }

  function readCookie(name) {
    try {
      const m = document.cookie.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
      return m ? decodeURIComponent(m[1]) : '';
    } catch (_) {
      return '';
    }
  }

  function writeCookie(name, value) {
    try {
      if (location && (location.protocol === 'https:' || location.protocol === 'http:')) {
        document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=31536000; SameSite=Lax`;
      }
    } catch (_) {}
  }

  function generateRandomDeviceId() {
    try {
      if (window.crypto && window.crypto.getRandomValues) {
        const bytes = new Uint8Array(16);
        window.crypto.getRandomValues(bytes);
        const hex = Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
        return `egd_dev_${hex}`;
      }
    } catch (_) {}
    return `egd_dev_${Date.now().toString(16)}_${Math.random().toString(16).slice(2, 14)}`;
  }

  function getOrCreateDeviceId() {
    let id = '';
    try { id = localStorage.getItem(DEVICE_ID_KEY) || ''; } catch (_) {}
    if (!id) id = readCookie(DEVICE_ID_KEY) || '';
    if (!id || id.length < 12) {
      id = generateRandomDeviceId();
    }
    try { localStorage.setItem(DEVICE_ID_KEY, id); } catch (_) {}
    writeCookie(DEVICE_ID_KEY, id);
    return id;
  }

  function formatMMSS(sec) {
    const s = Math.max(0, Math.floor(Number(sec || 0)));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function notifyToast(msg) {
    if (typeof window.showToast === 'function') {
      window.showToast(msg);
    } else {
      const st = document.getElementById('egdwStatusBox');
      if (st) {
        st.style.display = 'block';
        st.textContent = msg;
      }
    }
  }

  function clearAccountBlockedBanner() {
    if (lockCountdownTimer) {
      clearInterval(lockCountdownTimer);
      lockCountdownTimer = null;
    }
    const existing = document.getElementById('egdUnifiedLockBanner');
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
  }

  function showAccountBlockedBanner(remainingSeconds, lockedUntilIso, message1, message2) {
    clearAccountBlockedBanner();
    let targetMs = lockedUntilIso ? Date.parse(lockedUntilIso) : (Date.now() + Math.max(1, Number(remainingSeconds || 900)) * 1000);
    if (!Number.isFinite(targetMs)) targetMs = Date.now() + 900 * 1000;

    const banner = document.createElement('div');
    banner.id = 'egdUnifiedLockBanner';
    banner.setAttribute('role', 'alert');
    banner.style.cssText = 'position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:2147483640;width:min(94vw,460px);background:#FEF2F2;border:2px solid #DC2626;border-radius:14px;padding:14px 16px;box-shadow:0 14px 32px rgba(185,28,28,0.25);font-family:system-ui,-apple-system,sans-serif;color:#7F1D1D;';
    banner.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
        <div style="font-weight:900;font-size:13.5px;color:#991B1B;line-height:1.35;">🔒 ACCOUNT TEMPORARILY BLOCKED</div>
        <button type="button" id="egdLockCloseBtn" style="background:none;border:none;color:#991B1B;font-weight:900;font-size:16px;cursor:pointer;line-height:1;">&times;</button>
      </div>
      <div style="margin-top:6px;font-size:12.5px;font-weight:800;line-height:1.4;">${message1 || MSG_LOCK_1}</div>
      <div style="margin-top:4px;font-size:12px;font-weight:600;color:#991B1B;">${message2 || MSG_LOCK_2}</div>
      <div style="margin-top:10px;display:flex;align-items:center;justify-content:space-between;background:#FEE2E2;border-radius:9px;padding:8px 12px;">
        <span style="font-size:12px;font-weight:700;color:#7F1D1D;">Automatic unblock in:</span>
        <span id="egdLockCountdownVal" style="font-family:monospace;font-size:16px;font-weight:900;color:#B91C1C;">${formatMMSS(remainingSeconds)}</span>
      </div>
    `;
    document.body.appendChild(banner);

    const closeBtn = document.getElementById('egdLockCloseBtn');
    if (closeBtn) closeBtn.onclick = clearAccountBlockedBanner;

    const tick = () => {
      const leftSec = Math.max(0, Math.ceil((targetMs - Date.now()) / 1000));
      const el = document.getElementById('egdLockCountdownVal');
      if (el) el.textContent = formatMMSS(leftSec);
      if (leftSec <= 0) {
        clearAccountBlockedBanner();
        notifyToast('Your 15-minute block period has expired. You may log in now.');
      }
    };
    tick();
    lockCountdownTimer = setInterval(tick, 1000);
  }

  function showOptionalEmailVerifyBanner(user) {
    try {
      if (!user || user.emailVerified || sessionStorage.getItem(VERIFY_DISMISS_KEY) === '1') return;
    } catch (_) {}

    const existing = document.getElementById('egdOptionalEmailVerifyBanner');
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

    const bar = document.createElement('div');
    bar.id = 'egdOptionalEmailVerifyBanner';
    bar.style.cssText = 'position:fixed;bottom:72px;left:50%;transform:translateX(-50%);z-index:2147483000;width:min(94vw,520px);background:#FFFBEB;border:1.5px solid #F59E0B;border-radius:13px;padding:12px 14px;box-shadow:0 10px 26px rgba(15,23,42,0.16);font-family:system-ui,-apple-system,sans-serif;color:#78350F;';
    bar.innerHTML = `
      <div style="font-size:12.5px;font-weight:800;line-height:1.4;color:#92400E;">
        ✉️ Your email address is not verified. Verify your email to improve account security.
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:9px;">
        <button type="button" id="egdOptVerifyBtn" style="padding:6px 11px;border-radius:8px;border:none;background:#D97706;color:#FFFFFF;font-size:11.5px;font-weight:800;cursor:pointer;">Verify Email</button>
        <button type="button" id="egdOptResendBtn" style="padding:6px 11px;border-radius:8px;border:1px solid #D97706;background:#FEF3C7;color:#92400E;font-size:11.5px;font-weight:800;cursor:pointer;">Resend Verification Email</button>
        <button type="button" id="egdOptContinueBtn" style="padding:6px 11px;border-radius:8px;border:1px solid #CBD5E1;background:#FFFFFF;color:#334155;font-size:11.5px;font-weight:700;cursor:pointer;margin-left:auto;">Continue Without Verification</button>
      </div>
    `;
    document.body.appendChild(bar);

    async function sendVerifyEmail(btn) {
      const idToken = (window.STATE && window.STATE.user && window.STATE.user.idToken) || localStorage.getItem('egd_id_token') || '';
      if (!idToken) {
        notifyToast('Please sign in again to send a verification email.');
        return;
      }
      if (btn) { btn.disabled = true; btn.textContent = 'Sending...'; }
      try {
        if (typeof window.fbAuthPost === 'function') {
          await window.fbAuthPost('accounts:sendOobCode', { requestType: 'VERIFY_EMAIL', idToken });
          notifyToast('Verification email sent! You can continue using EGD right away.');
        } else if (window.firebase && firebase.auth && firebase.auth().currentUser) {
          await firebase.auth().currentUser.sendEmailVerification();
          notifyToast('Verification email sent! You can continue using EGD right away.');
        } else {
          notifyToast('Verification email requested. Check your inbox when ready.');
        }
      } catch (e) {
        notifyToast('Could not send verification email right now. You can still use EGD normally.');
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.textContent = btn.id === 'egdOptResendBtn' ? 'Resend Verification Email' : 'Verify Email';
        }
      }
    }

    const vBtn = document.getElementById('egdOptVerifyBtn');
    const rBtn = document.getElementById('egdOptResendBtn');
    const cBtn = document.getElementById('egdOptContinueBtn');
    if (vBtn) vBtn.onclick = () => sendVerifyEmail(vBtn);
    if (rBtn) rBtn.onclick = () => sendVerifyEmail(rBtn);
    if (cBtn) cBtn.onclick = () => {
      try { sessionStorage.setItem(VERIFY_DISMISS_KEY, '1'); } catch (_) {}
      if (bar.parentNode) bar.parentNode.removeChild(bar);
    };
  }

  function applyAuthenticatedSession(data, rawPassword) {
    const uid = String(data.uid || '').trim();
    const email = String(data.email || '').trim().toLowerCase();
    const displayName = String(data.displayName || email.split('@')[0] || 'Student').trim();
    const idToken = String(data.idToken || '').trim();
    const refreshToken = String(data.refreshToken || '').trim();
    const emailVerified = Boolean(data.emailVerified);
    const isDev = uid === PRIMARY_ADMIN_UID || email === 'shivangmanvar2009@gmail.com';

    try {
      if (idToken) {
        localStorage.setItem('egd_id_token', idToken);
        localStorage.setItem('egd_fb_id_token', idToken);
      }
      if (refreshToken) {
        localStorage.setItem('egd_fb_refresh_token', refreshToken);
      }
      localStorage.setItem('egd_auth_active', '1');
      const resolvedSessionId = data.sessionId || (idToken ? ('unified_' + uid + '_' + Date.now()) : '');
      if (resolvedSessionId) localStorage.setItem('egd_secure_session_id', resolvedSessionId);
    } catch (_) {}

    if (window.STATE) {
      window.STATE.isAuthenticated = true;
      window.STATE.user = Object.assign({}, window.STATE.user || {}, {
        uid,
        email,
        name: displayName,
        displayName,
        idToken: idToken || (window.STATE.user && window.STATE.user.idToken) || '',
        refreshToken: refreshToken || (window.STATE.user && window.STATE.user.refreshToken) || '',
        emailVerified,
        role: isDev ? 'Developer' : 'Student',
        isAdmin: isDev,
        customClaimAdmin: isDev,
        accountType: isDev ? 'Developer Account (Firebase)' : 'Firebase Email/Password',
        loggedIn: true,
        platform: detectPlatform()
      });
      if (typeof window.saveState === 'function') {
        try { window.saveState(); } catch (_) {}
      }
    }

    // Best-effort sync with Firebase JS SDK (Website) without ever blocking login
    if (rawPassword && window.firebase && firebase.apps && firebase.apps.length && firebase.auth) {
      try {
        firebase.auth().signInWithEmailAndPassword(email, rawPassword).catch(() => {});
      } catch (_) {}
    }

    if (typeof window.verifyDeveloperRoleWithBackend === 'function') {
      try { window.verifyDeveloperRoleWithBackend({ forceRefresh: true }); } catch (_) {}
    }
    if (typeof window.egdSyncPremiumEntitlement === 'function') {
      try { window.egdSyncPremiumEntitlement({ force: true }); } catch (_) {}
    }

    clearAccountBlockedBanner();
    if (!emailVerified) {
      setTimeout(() => showOptionalEmailVerifyBanner({ uid, email, emailVerified }), 450);
    }
  }

  async function postUnified(path, payload, authToken, recaptchaToken) {
    const headers = { 'Content-Type': 'application/json' };
    if (authToken) headers['Authorization'] = `Bearer ${authToken}`;
    // Send recaptchaToken in the JSON body (read by Worker unified-auth-security.js & ai-egd-tutor-v450.js)
    // instead of a custom X-Recaptcha-Token header, which triggers CORS preflight rejection on Worker v4.2.2.
    const bodyObj = Object.assign({}, payload || {});
    if (recaptchaToken && !bodyObj.recaptchaToken) bodyObj.recaptchaToken = recaptchaToken;
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 15000) : null;
    try {
      const res = await fetch(`${WORKER_BASE}${path}`, {
        method: 'POST',
        headers,
        body: JSON.stringify(bodyObj),
        signal: ctrl ? ctrl.signal : undefined
      });
      const data = await res.json().catch(() => ({ ok: false, error: `Server returned invalid response (HTTP ${res.status}).` }));
      return { status: res.status, data };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function mapAuthFetchError(err, fallbackAction) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { code: 'OFFLINE', msg: 'You appear to be offline. Check your internet connection and try again.' };
    }
    if (err && (err.name === 'AbortError' || /abort|timeout/i.test(String(err.message || '')))) {
      return { code: 'TIMEOUT', msg: 'Authentication server timed out. Please try again in a moment.' };
    }
    const raw = String((err && (err.message || err.code)) || err || '');
    if (/failed to fetch|networkerror|load failed/i.test(raw)) {
      return { code: 'SERVER_UNREACHABLE', msg: `Could not reach the authentication server while ${fallbackAction}. Check your network or try again shortly.` };
    }
    return { code: 'AUTH_ERROR', msg: raw ? raw.slice(0, 220) : `Unable to complete ${fallbackAction}. Please try again.` };
  }

  async function egdUnifiedLogin(emailRaw, password) {
    const email = String(emailRaw || '').trim().toLowerCase();
    if (!email || !password) {
      const msg = 'Please enter your registered email address and password.';
      showAuthInlineError(msg);
      notifyToast(msg);
      return { ok: false, code: 'MISSING_FIELDS' };
    }
    const platform = detectPlatform();
    const deviceId = getOrCreateDeviceId();
    const deviceLabel = detectDeviceLabel();
    const recaptchaToken = platform === 'website' ? await getRecaptchaV3Token('auth_login') : '';
    if (recaptchaToken) updateRecaptchaBadgeText('🛡️ reCAPTCHA v3 verified', '#6EE7B7');

    try {
      const { status, data } = await postUnified('/api/auth/unified-login', {
        email,
        password,
        platform,
        deviceId,
        deviceLabel,
        recaptchaToken,
        recaptchaAction: 'auth_login'
      }, '', recaptchaToken);

      if (status === 423 || data.code === 'ACCOUNT_LOCKED' || data.code === 'ACCOUNT_BLOCKED') {
        showAccountBlockedBanner(data.remainingSec || data.remainingSeconds || 900, data.lockedUntil, data.blockMessage || data.message, data.blockSubMessage || data.secondaryMessage);
        return { ok: false, blocked: true, data };
      }

      if (status >= 500) {
        const msg = data.message || data.error || `Authentication server is temporarily unavailable (HTTP ${status}). Please try again shortly.`;
        showAuthInlineError(msg);
        notifyToast(msg);
        return { ok: false, code: 'SERVER_ERROR', status, data };
      }

      if (!data.ok) {
        const msg = data.message || data.error || 'Invalid email or password.';
        showAuthInlineError(msg);
        notifyToast(msg);
        return { ok: false, code: data.code || 'LOGIN_FAILED', status, data };
      }

      showAuthInlineError('');
      applyAuthenticatedSession(data, password);
      notifyToast(`Welcome back, ${data.displayName || email}!`);

      if (window.EGDWeb && typeof window.EGDWeb.navigate === 'function') {
        window.EGDWeb.navigate('HOME');
      } else if (typeof window.navigateHome === 'function') {
        window.navigateHome();
      }
      return { ok: true, data };
    } catch (err) {
      const mapped = mapAuthFetchError(err, 'signing in');
      showAuthInlineError(mapped.msg);
      notifyToast(mapped.msg);
      return { ok: false, code: mapped.code };
    }
  }

  async function egdUnifiedSignup(nameRaw, emailRaw, password, enrollmentNo) {
    const name = String(nameRaw || '').trim();
    const email = String(emailRaw || '').trim().toLowerCase();
    if (!name || !email || String(password || '').length < 6) {
      const msg = 'Enter your full name, valid email, and a password of at least 6 characters.';
      showAuthInlineError(msg);
      notifyToast(msg);
      return { ok: false, code: 'INVALID_INPUT' };
    }
    const platform = detectPlatform();
    const deviceId = getOrCreateDeviceId();
    const deviceLabel = detectDeviceLabel();
    const recaptchaToken = platform === 'website' ? await getRecaptchaV3Token('auth_signup') : '';
    if (recaptchaToken) updateRecaptchaBadgeText('🛡️ reCAPTCHA v3 verified', '#6EE7B7');

    try {
      const { status, data } = await postUnified('/api/auth/unified-signup', {
        name,
        email,
        password,
        enrollmentNo: String(enrollmentNo || '').trim(),
        platform,
        deviceId,
        deviceLabel,
        recaptchaToken,
        recaptchaAction: 'auth_signup'
      }, '', recaptchaToken);

      if (status >= 500) {
        const msg = data.message || data.error || `Authentication server is temporarily unavailable (HTTP ${status}). Please try again shortly.`;
        showAuthInlineError(msg);
        notifyToast(msg);
        return { ok: false, code: 'SERVER_ERROR', status, data };
      }

      if (!data.ok) {
        const msg = data.message || data.error || 'Could not create account.';
        showAuthInlineError(msg);
        notifyToast(msg);
        return { ok: false, code: data.code || 'SIGNUP_FAILED', status, data };
      }

      showAuthInlineError('');
      applyAuthenticatedSession(data, password);
      notifyToast(`Account created & logged in! Welcome, ${data.displayName || name}.`);

      if (window.EGDWeb && typeof window.EGDWeb.navigate === 'function') {
        window.EGDWeb.navigate('HOME');
      } else if (typeof window.navigateHome === 'function') {
        window.navigateHome();
      }
      return { ok: true, data };
    } catch (err) {
      const mapped = mapAuthFetchError(err, 'creating your account');
      showAuthInlineError(mapped.msg);
      notifyToast(mapped.msg);
      return { ok: false, code: mapped.code };
    }
  }

  async function reportTrustedDeviceLogin(idToken) {
    const tok = idToken || (window.STATE && window.STATE.user && window.STATE.user.idToken) || localStorage.getItem('egd_id_token') || '';
    if (!tok) return null;
    try {
      const { status, data } = await postUnified('/api/auth/device-login', {
        platform: detectPlatform(),
        deviceId: getOrCreateDeviceId(),
        deviceLabel: detectDeviceLabel()
      }, tok);
      if (status === 423 || data.code === 'ACCOUNT_LOCKED' || data.code === 'ACCOUNT_BLOCKED') {
        showAccountBlockedBanner(data.remainingSec || data.remainingSeconds || 900, data.lockedUntil, data.blockMessage || data.message, data.blockSubMessage || data.secondaryMessage);
      }
      return data;
    } catch (_) {
      return null;
    }
  }

  function ensureAuthRecaptchaBadge(anchorBtn) {
    if (!anchorBtn || !isWebHttpOrigin() || detectPlatform() !== 'website') return;
    if (document.getElementById('egdwRecaptchaV3Status')) return;
    const badge = document.createElement('div');
    badge.id = 'egdwRecaptchaV3Status';
    badge.style.cssText = 'margin-top:8px;text-align:center;font-size:11px;font-weight:700;color:#7DD3FC;letter-spacing:0.2px;';
    badge.textContent = '🛡️ Loading reCAPTCHA v3 protection...';
    anchorBtn.insertAdjacentElement('afterend', badge);
    loadRecaptchaV3Script().then((loaded) => {
      updateRecaptchaBadgeText(
        loaded ? '🛡️ Protected by reCAPTCHA v3 (active)' : '🛡️ reCAPTCHA v3 unavailable offline',
        loaded ? '#6EE7B7' : '#FCD34D'
      );
    });
  }

  // Upgrade Website Login & Sign Up UI to Direct Unified Auth + reCAPTCHA v3
  function upgradeWebsiteLoginUI() {
    const sendBtn = document.getElementById('egdwSendOtpBtn');
    if (sendBtn && !sendBtn.dataset.egdUnifiedWired) {
      sendBtn.dataset.egdUnifiedWired = '1';
      sendBtn.innerHTML = '&rarr; Login Now';
      const stepBoxes = document.querySelectorAll('.egdw-step-box');
      if (stepBoxes && stepBoxes.length >= 2) {
        // Hide mandatory Step 2 OTP box for normal login (keep in DOM for compatibility)
        stepBoxes[1].style.display = 'none';
      }
    }
    const signupBtn = document.getElementById('egdwSignupSubmitBtn');
    if (sendBtn || signupBtn) {
      ensureAuthRecaptchaBadge(sendBtn || signupBtn);
    }
  }

  // Capture-phase click handler for Website Login & Signup buttons
  document.addEventListener('click', function onUnifiedClickCapture(ev) {
    const btn = ev.target && ev.target.closest ? ev.target.closest('#egdwSendOtpBtn, #egdwSignupSubmitBtn') : null;
    if (!btn) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();

    if (btn.id === 'egdwSendOtpBtn') {
      const email = (document.getElementById('egdwEmail')?.value || '').trim().toLowerCase();
      const password = document.getElementById('egdwPass')?.value || '';
      const origHtml = btn.innerHTML;
      btn.disabled = true;
      btn.textContent = 'Signing In...';
      egdUnifiedLogin(email, password).finally(() => {
        btn.disabled = false;
        btn.innerHTML = origHtml || '&rarr; Login Now';
      });
    } else if (btn.id === 'egdwSignupSubmitBtn') {
      const name = (document.getElementById('egdwName')?.value || '').trim();
      const email = (document.getElementById('egdwEmail')?.value || '').trim().toLowerCase();
      const password = document.getElementById('egdwPass')?.value || '';
      const origHtml = btn.innerHTML;
      btn.disabled = true;
      btn.textContent = 'Creating Account...';
      egdUnifiedSignup(name, email, password, '').finally(() => {
        btn.disabled = false;
        btn.innerHTML = origHtml || 'Create Account &rarr;';
      });
    }
  }, true);

  // Override Android / Mobile handleAppLogin & handleAppSignUp cleanly
  function installUnifiedHandlers() {
    window.handleAppLogin = async function unifiedHandleAppLogin() {
      const em = (
        document.getElementById('loginEmailInp')?.value ||
        document.getElementById('loginEmailInput')?.value ||
        document.getElementById('egdwEmail')?.value ||
        ''
      ).trim().toLowerCase();
      const pw = (
        document.getElementById('loginPassInp')?.value ||
        document.getElementById('loginPassInput')?.value ||
        document.getElementById('egdwPass')?.value ||
        ''
      );
      await egdUnifiedLogin(em, pw);
    };

    window.handleAppSignUp = async function unifiedHandleAppSignUp() {
      const nm = (
        document.getElementById('suNameInput')?.value ||
        document.getElementById('egdwName')?.value ||
        ''
      ).trim();
      const enr = (document.getElementById('suEnrollInput')?.value || '').trim();
      const em = (
        document.getElementById('suEmailInput')?.value ||
        document.getElementById('egdwEmail')?.value ||
        ''
      ).trim().toLowerCase();
      const pw = (
        document.getElementById('suPassInput')?.value ||
        document.getElementById('egdwPass')?.value ||
        ''
      );
      await egdUnifiedSignup(nm, em, pw, enr);
    };

    // Wrap native Android Google Sign-In callback to enforce lock & track new devices
    if (typeof window.onAndroidGoogleAuthResult === 'function' && !window.onAndroidGoogleAuthResult.__egdUnifiedWrapped) {
      const origGoogleCb = window.onAndroidGoogleAuthResult;
      const wrapped = function(jsonStr) {
        const res = origGoogleCb.apply(this, arguments);
        setTimeout(() => {
          try {
            const parsed = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
            reportTrustedDeviceLogin(parsed && parsed.idToken);
          } catch (_) {
            reportTrustedDeviceLogin();
          }
        }, 350);
        return res;
      };
      wrapped.__egdUnifiedWrapped = true;
      window.onAndroidGoogleAuthResult = wrapped;
    }

    upgradeWebsiteLoginUI();
  }

  // Expose public API
  window.egdUnifiedAuth = {
    version: 'v415',
    getOrCreateDeviceId,
    detectPlatform,
    detectDeviceLabel,
    getRecaptchaV3SiteKey,
    ensureRecaptchaReady: () => {
      upgradeWebsiteLoginUI();
      return loadRecaptchaV3Script();
    },
    getRecaptchaV3Token,
    login: egdUnifiedLogin,
    signup: egdUnifiedSignup,
    reportTrustedDeviceLogin,
    showAccountBlockedBanner,
    clearAccountBlockedBanner,
    showOptionalEmailVerifyBanner
  };

  // Observe dynamic renders of Website login page
  if (typeof MutationObserver !== 'undefined') {
    const obs = new MutationObserver(() => upgradeWebsiteLoginUI());
    const av = document.getElementById('appView') || document.body; if (av) obs.observe(av, { childList: true });
    else document.addEventListener('DOMContentLoaded', () => {
      if (document.body) obs.observe(document.body, { childList: true, subtree: true });
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    installUnifiedHandlers();
    setTimeout(installUnifiedHandlers, 500);
    setTimeout(() => {
      if (window.STATE && window.STATE.isAuthenticated && window.STATE.user && !window.STATE.user.emailVerified) {
        showOptionalEmailVerifyBanner(window.STATE.user);
      }
    }, 1500);
  });
  window.addEventListener('load', () => {
    installUnifiedHandlers();
    setTimeout(installUnifiedHandlers, 400);
  });
})();
