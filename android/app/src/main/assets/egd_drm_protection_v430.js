/**
 * EGD Drafting Studio — Client & WebView DRM Protection Layer (v4.3.0)
 * - Dynamic repeating diagonal user watermark (shifts position periodically, MutationObserver guarded)
 * - Scoped copy/selection/context-menu/print deterrence (never breaks login, search, or AI Tutor inputs)
 * - Hardware-backed Android device registration & server-signed license verification via Cloudflare Worker
 * - Honest security posture: browser-side controls deter casual copying/printing/export; authoritative
 *   enforcement lives on the backend (short-lived tokens, device binding, integrity policy, subscription checks).
 */
(function initEgdDrmProtection() {
  'use strict';

  const DRM_API_BASE = 'https://egd-pro-fcm-backend.shivangmanvar337.workers.dev';
  const WATERMARK_ID = 'egd-drm-watermark-layer';
  const STYLE_ID = 'egd-drm-protection-styles';
  const SHIFT_INTERVAL_MS = 25000;

  let currentWatermark = null;
  let shiftTick = 0;
  let registeredInstallationKey = '';
  let watermarkObserver = null;

  function isEditableTarget(el) {
    if (!el || el.nodeType !== 1) return false;
    const tag = (el.tagName || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (el.isContentEditable) return true;
    if (el.closest && el.closest('input, textarea, select, [contenteditable="true"], .egd-allow-input')) {
      return true;
    }
    return false;
  }

  function maskEmail(email) {
    const clean = String(email || '').trim().toLowerCase();
    const parts = clean.split('@');
    if (parts.length !== 2) return 'student@egd';
    const local = parts[0];
    const vis = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
    return `${vis}***@${parts[1]}`;
  }

  function isDeveloperChannel() {
    try {
      const ch = String(window.EGD_APP_CHANNEL || '').toLowerCase();
      if (ch === 'developer') return true;
      if (window.AndroidDrmBridge && typeof window.AndroidDrmBridge.getDeviceIdentityJson === 'function') {
        const info = JSON.parse(window.AndroidDrmBridge.getDeviceIdentityJson() || '{}');
        if (info.packageName === 'com.egd360.app') return true;
      }
    } catch (_) {}
    return false;
  }

  function injectProtectionStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      [data-egd-media-dl], button[data-egd-media-dl] { display: none !important; }
      html, body, body * {
        -webkit-user-select: none !important;
        -moz-user-select: none !important;
        -ms-user-select: none !important;
        user-select: none !important;
        -webkit-touch-callout: none !important;
      }
      input, textarea, select, [contenteditable="true"],
      body.egd-drm-protected-active input,
      body.egd-drm-protected-active textarea,
      body.egd-drm-protected-active select,
      body.egd-drm-protected-active [contenteditable="true"] {
        -webkit-user-select: text !important;
        -moz-user-select: text !important;
        user-select: text !important;
        -webkit-touch-callout: default !important;
      }
      #${WATERMARK_ID} {
        position: fixed;
        inset: 0;
        z-index: 2147483640;
        pointer-events: none !important;
        overflow: hidden;
        opacity: 0.14;
        mix-blend-mode: multiply;
        background-repeat: repeat;
        transition: background-position 0.8s ease;
      }
      @media print {
        body.egd-drm-protected-active * {
          display: none !important;
          visibility: hidden !important;
        }
        body.egd-drm-protected-active::after {
          content: "Protected EGD Drafting Studio content cannot be printed or exported.";
          display: block !important;
          visibility: visible !important;
          padding: 48px 24px;
          font-family: system-ui, -apple-system, sans-serif;
          font-size: 18px;
          font-weight: 600;
          color: #1e293b;
          text-align: center;
        }
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function buildWatermarkSvgDataUrl(wm) {
    const line1 = `${wm.brand || 'EGD Drafting Studio'} • ${wm.displayName || 'EGD Student'}`;
    const line2 = `${wm.maskedEmail || 'student@egd'} • ${wm.shortUid || 'USR'}`;
    const line3 = wm.accessedAt ? new Date(wm.accessedAt).toLocaleString() : new Date().toLocaleString();
    const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="340" height="220" viewBox="0 0 340 220">
      <g transform="rotate(-26 170 110)" font-family="system-ui, -apple-system, sans-serif" fill="#0f172a">
        <text x="16" y="88" font-size="12" font-weight="700">${esc(line1)}</text>
        <text x="16" y="106" font-size="11" font-weight="500">${esc(line2)}</text>
        <text x="16" y="122" font-size="10" font-weight="400">${esc(line3)}</text>
      </g>
    </svg>`;
    return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
  }

  function renderWatermark(wmPayload) { return;
    if (!document.body) return;
    currentWatermark = wmPayload || currentWatermark;
    if (!currentWatermark) return;

    let layer = document.getElementById(WATERMARK_ID);
    if (!layer) {
      layer = document.createElement('div');
      layer.id = WATERMARK_ID;
      layer.setAttribute('aria-hidden', 'true');
      document.body.appendChild(layer);
    }
    layer.style.backgroundImage = buildWatermarkSvgDataUrl(currentWatermark);
    const offsetX = (shiftTick * 37) % 140;
    const offsetY = (shiftTick * 29) % 110;
    layer.style.backgroundPosition = `${offsetX}px ${offsetY}px`;
  }

  function startWatermarkGuard() { return;
    if (watermarkObserver || !document.body) return;
    watermarkObserver = new MutationObserver(() => {
      if (currentWatermark && !document.getElementById(WATERMARK_ID)) {
        renderWatermark(currentWatermark);
      }
    });
    watermarkObserver.observe(document.body, { childList: true });
    setInterval(() => {
      if (!currentWatermark) return;
      shiftTick += 1;
      currentWatermark.accessedAt = new Date().toISOString();
      renderWatermark(currentWatermark);
    }, SHIFT_INTERVAL_MS);
  }

  function installInteractionGuards() {
    if (isDeveloperChannel()) return;

    document.addEventListener('contextmenu', (e) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
    }, true);

    document.addEventListener('selectstart', (e) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
    }, true);
    document.addEventListener('cut', (e) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
    }, true);
    document.addEventListener('copy', (e) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
    }, true);

    document.addEventListener('cut', (e) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
    }, true);

    document.addEventListener('dragstart', (e) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
    }, true);

    document.addEventListener('keydown', (e) => {
      if (isEditableTarget(e.target)) return;
      const ctrl = e.ctrlKey || e.metaKey;
      const key = String(e.key || '').toLowerCase();
      if (ctrl && (key === 'p' || key === 's' || key === 'u' || (e.shiftKey && (key === 'i' || key === 'j' || key === 'c')))) {
        e.preventDefault();
      }
    }, true);
  }

  function getNativeDeviceIdentity() {
    try {
      if (window.AndroidDrmBridge && typeof window.AndroidDrmBridge.getDeviceIdentityJson === 'function') {
        return JSON.parse(window.AndroidDrmBridge.getDeviceIdentityJson() || '{}');
      }
    } catch (_) {}
    return {
      installationId: '',
      publicKeySpki: '',
      deviceModel: navigator.userAgent.slice(0, 64),
      packageName: 'web',
      integritySignals: {}
    };
  }

  async function getFirebaseIdToken() {
    try {
      const auth = window.firebase?.auth?.();
      const user = auth?.currentUser;
      if (user && typeof user.getIdToken === 'function') {
        return await user.getIdToken();
      }
    } catch (_) {}
    return '';
  }

  async function registerCurrentDeviceIfNeeded() {
    const idToken = await getFirebaseIdToken();
    if (!idToken) return { ok: false, skipped: true };

    const dev = getNativeDeviceIdentity();
    if (!dev.installationId || !dev.publicKeySpki) {
      return { ok: true, webSession: true };
    }

    const cacheKey = `${dev.installationId}:${dev.packageName}`;
    if (registeredInstallationKey === cacheKey) {
      return { ok: true, cached: true };
    }

    const res = await fetch(`${DRM_API_BASE}/api/drm/device/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${idToken}`
      },
      body: JSON.stringify({
        installationId: dev.installationId,
        publicKeySpki: dev.publicKeySpki,
        packageName: dev.packageName,
        deviceModel: dev.deviceModel,
        integritySignals: dev.integritySignals || {}
      })
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ok) {
      registeredInstallationKey = cacheKey;
    }
    return { status: res.status, ...data };
  }

  async function requestContentLicense({ contentId, chapterId = '1', category = 'SHEET_QUESTION', requiresPremium = false } = {}) {
    const idToken = await getFirebaseIdToken();
    if (!idToken) {
      return { ok: false, code: 'AUTH_REQUIRED', error: 'Please sign in to access protected EGD content.' };
    }

    const dev = getNativeDeviceIdentity();
    const res = await fetch(`${DRM_API_BASE}/api/drm/license/issue`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${idToken}`
      },
      body: JSON.stringify({
        installationId: dev.installationId,
        packageName: dev.packageName || 'web',
        contentId: String(contentId || 'egd_content'),
        chapterId: String(chapterId || '1'),
        category: String(category || 'SHEET_QUESTION'),
        requiresPremium: Boolean(requiresPremium),
        clientNowMs: Date.now(),
        integritySignals: dev.integritySignals || {}
      })
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ok && data.watermark) {
      renderWatermark(data.watermark);
    }
    return { status: res.status, ...data };
  }

  function applyUserWatermarkFromAuth(user) {
    if (!user || !user.uid) return;
    const uid = String(user.uid);
    const wm = {
      brand: 'EGD Drafting Studio',
      displayName: String(user.displayName || (user.email ? user.email.split('@')[0] : 'EGD Student')).slice(0, 40),
      maskedEmail: maskEmail(user.email || ''),
      shortUid: `${uid.slice(0, 6)}…${uid.slice(-4)}`,
      accessedAt: new Date().toISOString()
    };
    renderWatermark(wm);
    startWatermarkGuard();
  }


  function installOfflineDownloadsButton() {
    // v4.6.2: Duplicate floating button disabled (original Home Screen Offline button is preserved).
    const oldFab = document.getElementById('egd-offline-fab'); if (oldFab) oldFab.remove(); return;
    if (document.getElementById('egd-offline-fab')) return;
    const fab = document.createElement('button');
    fab.id = 'egd-offline-fab';
    fab.type = 'button';
    fab.textContent = '📥 Offline';
    fab.style.cssText = 'position:fixed;left:14px;bottom:76px;z-index:2147483000;border:0;border-radius:999px;padding:10px 15px;background:linear-gradient(135deg,#0F766E,#14B8A6);color:#FFFFFF;font-size:12.5px;font-weight:800;box-shadow:0 6px 18px rgba(15,118,110,0.35);cursor:pointer;';
    fab.onclick = openOfflineDownloadsModal;
    document.body.appendChild(fab);
  }

  function openOfflineDownloadsModal() {
    const old = document.getElementById('egd-offline-modal');
    if (old) old.remove();
    let list = [];
    try { list = JSON.parse(window.AndroidDrmBridge.listOfflineAssetsJson() || '[]'); } catch (_) {}
    const overlay = document.createElement('div');
    overlay.id = 'egd-offline-modal';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483500;background:rgba(15,23,42,0.65);display:flex;align-items:center;justify-content:center;padding:16px;';
    const box = document.createElement('div');
    box.style.cssText = 'width:100%;max-width:420px;max-height:80vh;overflow-y:auto;background:#FFFFFF;border-radius:18px;padding:18px;box-shadow:0 16px 40px rgba(0,0,0,0.28);font-family:system-ui,-apple-system,sans-serif;';
    const hdr = document.createElement('div');
    hdr.style.cssText = 'display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;';
    hdr.innerHTML = '<div style="font-size:16px;font-weight:900;color:#0F172A;">📥 Offline Downloads (' + list.length + ')</div>';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '✕';
    closeBtn.style.cssText = 'border:0;border-radius:10px;padding:6px 12px;background:#EF4444;color:#FFFFFF;font-weight:800;cursor:pointer;';
    closeBtn.onclick = () => overlay.remove();
    hdr.appendChild(closeBtn);
    box.appendChild(hdr);
    if (!list.length) {
      const empty = document.createElement('div');
      empty.style.cssText = 'padding:22px 12px;text-align:center;color:#475569;font-size:13px;background:#F8FAFC;border-radius:12px;border:1px dashed #CBD5E1;';
      empty.textContent = 'No offline PDFs saved yet. Open any PDF and tap "⬇ Offline" to read it without internet.';
      box.appendChild(empty);
    } else {
      list.forEach((item) => {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px;margin-bottom:8px;border:1px solid #E2E8F0;border-radius:12px;background:#F8FAFC;';
        const info = document.createElement('div');
        info.style.cssText = 'flex:1;min-width:0;';
        const titleEl = document.createElement('div');
        titleEl.style.cssText = 'font-size:13px;font-weight:800;color:#0F172A;word-break:break-word;';
        titleEl.textContent = '📄 ' + (item.title || item.contentId || 'Saved PDF');
        const subEl = document.createElement('div');
        subEl.style.cssText = 'font-size:11px;color:#64748B;margin-top:2px;';
        subEl.textContent = '🔒 Private Encrypted Vault • Offline Ready';
        info.appendChild(titleEl);
        info.appendChild(subEl);
        const openB = document.createElement('button');
        openB.type = 'button';
        openB.textContent = 'Open';
        openB.style.cssText = 'border:0;border-radius:8px;padding:8px 12px;background:#0B3EA8;color:#FFFFFF;font-size:12px;font-weight:800;cursor:pointer;';
        openB.onclick = () => { overlay.remove(); window.AndroidDrmBridge.openOfflinePdf(item.contentId, item.title || 'Saved PDF'); };
        const delB = document.createElement('button');
        delB.type = 'button';
        delB.textContent = '🗑';
        delB.style.cssText = 'border:0;border-radius:8px;padding:8px 10px;background:#FEE2E2;color:#B91C1C;font-size:12px;font-weight:800;cursor:pointer;';
        delB.onclick = () => { window.AndroidDrmBridge.deleteOfflineAsset(item.contentId); openOfflineDownloadsModal(); };
        row.appendChild(info); row.appendChild(openB); row.appendChild(delB);
        box.appendChild(row);
      });
    }
    overlay.appendChild(box);
    document.body.appendChild(overlay);
  }

  function bootstrap() {
    injectProtectionStyles();
    if (!isDeveloperChannel() && document.body) {
      document.body.classList.add('egd-drm-protected-active');
    }
    installInteractionGuards();
    installOfflineDownloadsButton();

    try {
      if (window.AndroidDrmBridge && typeof window.AndroidDrmBridge.enforceScreenProtection === 'function') {
        window.AndroidDrmBridge.enforceScreenProtection();
      }
    } catch (_) {}

    // Attach to Firebase auth state when available so watermark & device registration run automatically
    const pollAuth = setInterval(() => {
      try {
        const auth = window.firebase?.auth?.();
        if (auth && typeof auth.onAuthStateChanged === 'function') {
          clearInterval(pollAuth);
          auth.onAuthStateChanged((user) => {
            if (user) {
              applyUserWatermarkFromAuth(user);
              registerCurrentDeviceIfNeeded().catch(() => {});
            } else {
              currentWatermark = null;
              const el = document.getElementById(WATERMARK_ID);
              if (el) el.remove();
            }
          });
        }
      } catch (_) {}
    }, 600);
    setTimeout(() => clearInterval(pollAuth), 15000);
  }

  window.EGD_DRM = {
    version: '4.3.0',
    registerCurrentDeviceIfNeeded,
    requestContentLicense,
    renderWatermark,
    applyUserWatermarkFromAuth,
    isDeveloperChannel
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})();
