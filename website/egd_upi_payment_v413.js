// ============================================================================
// EGD DRAFTING STUDIO v4.0.13 — SECURE UPI QR + UTR VERIFICATION UI MODULE
// Shared identically across Website & Android APK WebView.
// Inherits the app's built-in CSS tokens (--bg, --surface, --primary, etc.)
// Never unlocks content from client-side flags, UTR format, or QR scan events.
// ============================================================================
(function initEgdUpiPaymentV413() {
  const WORKER_BASE = 'https://egd-pro-fcm-backend.shivangmanvar337.workers.dev';
  const ENTITLEMENT_SET = new Set();
  let livePaymentsEnabled = false;
  let activeModal = null;
  let countdownTimer = null;
  let activeOrder = null;
  let onUnlockedCallback = null;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function injectStyles() {
    if (document.getElementById('egd-pay-v413-css')) return;
    const style = document.createElement('style');
    style.id = 'egd-pay-v413-css';
    style.textContent = `
      .egdpay-backdrop {
        position: fixed; inset: 0; z-index: 99990;
        background: rgba(15, 23, 42, 0.58); backdrop-filter: blur(4px);
        display: flex; align-items: center; justify-content: center; padding: 14px;
        font-family: 'Plus Jakarta Sans', 'Noto Sans Gujarati', -apple-system, sans-serif;
      }
      .egdpay-card {
        width: 100%; max-width: 440px; max-height: 92vh; overflow-y: auto;
        background: var(--surface, #FFFFFF); color: var(--text, #0F172A);
        border: 1px solid var(--border, #CBD5E1); border-radius: var(--radius, 16px);
        box-shadow: var(--shadow, 0 12px 32px rgba(15,23,42,0.22)); padding: 18px;
      }
      .egdpay-hdr { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; margin-bottom: 12px; }
      .egdpay-title { font-size: 16px; font-weight: 800; color: var(--primary-dark, #1E3A8A); margin: 0; }
      .egdpay-sub { font-size: 12px; color: var(--text-muted, #475569); margin: 2px 0 0; }
      .egdpay-close {
        border: 1px solid var(--border, #CBD5E1); background: var(--surface-2, #EEF3FA);
        color: var(--text, #0F172A); border-radius: 10px; width: 32px; height: 32px;
        font-size: 16px; font-weight: 700; cursor: pointer;
      }
      .egdpay-banner-test {
        padding: 8px 10px; border-radius: 10px; margin-bottom: 12px; font-size: 11.5px; font-weight: 600;
        background: var(--amber-light, #FEF3C7); color: #92400E; border: 1px solid #FCD34D;
      }
      .egdpay-qr-box {
        display: flex; flex-direction: column; align-items: center; gap: 8px;
        padding: 14px; border-radius: 14px; background: var(--bg, #F4F7FB);
        border: 1px solid var(--border, #CBD5E1); margin-bottom: 12px; text-align: center;
      }
      .egdpay-qr-img { width: 200px; height: 200px; object-fit: contain; border-radius: 10px; background: #fff; padding: 6px; border: 1px solid #E2E8F0; }
      .egdpay-price-pill {
        display: inline-flex; align-items: center; gap: 6px; padding: 4px 12px; border-radius: 999px;
        background: var(--primary-light, #DBEAFE); color: var(--primary-dark, #1E3A8A);
        font-weight: 800; font-size: 13px;
      }
      .egdpay-timer { font-family: 'JetBrains Mono', monospace; font-size: 12px; font-weight: 700; color: var(--amber, #D97706); }
      .egdpay-label { display: block; font-size: 12.5px; font-weight: 700; margin: 10px 0 5px; color: var(--text, #0F172A); }
      .egdpay-input {
        width: 100%; box-sizing: border-box; padding: 10px 12px; border-radius: 10px;
        border: 1.5px solid var(--border, #CBD5E1); background: #fff; color: var(--text, #0F172A);
        font-family: 'JetBrains Mono', monospace; font-size: 13.5px; outline: none;
      }
      .egdpay-input:focus { border-color: var(--primary, #1E40AF); box-shadow: 0 0 0 3px rgba(30,64,175,0.12); }
      .egdpay-actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 10px; }
      .egdpay-btn {
        flex: 1; min-width: 130px; padding: 10px 14px; border-radius: 10px; border: none;
        font-weight: 700; font-size: 13px; cursor: pointer;
      }
      .egdpay-btn-primary { background: var(--primary, #1E40AF); color: #fff; }
      .egdpay-btn-primary:disabled { opacity: 0.6; cursor: not-allowed; }
      .egdpay-btn-secondary { background: var(--surface-2, #EEF3FA); color: var(--text, #0F172A); border: 1px solid var(--border, #CBD5E1); }
      .egdpay-status {
        margin-top: 10px; padding: 9px 11px; border-radius: 10px; font-size: 12.5px; font-weight: 600;
      }
      .egdpay-status.info { background: var(--primary-light, #DBEAFE); color: var(--primary-dark, #1E3A8A); }
      .egdpay-status.ok { background: var(--emerald-light, #D1FAE5); color: #065F46; }
      .egdpay-status.err { background: var(--rose-light, #FFE4E6); color: #9F1239; }
      .egdpay-status.warn { background: var(--amber-light, #FEF3C7); color: #92400E; }
      .egdpay-admin-table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
      .egdpay-admin-table th, .egdpay-admin-table td { padding: 7px 8px; border-bottom: 1px solid var(--border, #CBD5E1); text-align: left; }
      .egdpay-admin-table th { background: var(--surface-2, #EEF3FA); font-weight: 800; white-space: nowrap; }
    `;
    document.head.appendChild(style);
  }

  async function getIdToken() {
    // 1. Primary EGD token refresher (works on both Android APK WebView & Website REST/SDK auth)
    try {
      if (typeof window.refreshFirebaseIdTokenForFcm === 'function') {
        const refreshed = await window.refreshFirebaseIdTokenForFcm();
        if (refreshed) return refreshed;
      }
    } catch (_) {}
    // 2. Firebase JS SDK currentUser
    try {
      if (window.firebase && window.firebase.auth && window.firebase.auth().currentUser) {
        const sdkTok = await window.firebase.auth().currentUser.getIdToken();
        if (sdkTok) return sdkTok;
      }
    } catch (_) {}
    // 3. EGD STATE.user.idToken or persisted egd_id_token
    try {
      const stateTok = (window.STATE && window.STATE.user && window.STATE.user.idToken) || '';
      if (stateTok) return stateTok;
      const lsTok = localStorage.getItem('egd_id_token') || '';
      if (lsTok) return lsTok;
    } catch (_) {}
    // 4. Legacy hook fallback
    try {
      if (typeof window.getFreshFirebaseIdToken === 'function') {
        const tok = await window.getFreshFirebaseIdToken();
        if (tok) return tok;
      }
    } catch (_) {}
    return null;
  }

  async function apiCall(path, method = 'GET', bodyObj = null) {
    const token = await getIdToken();
    if (!token) throw new Error('Please sign in with your account to continue.');
    const res = await fetch(`${WORKER_BASE}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: bodyObj ? JSON.stringify(bodyObj) : undefined
    });
    const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
    return { status: res.status, data };
  }

  async function syncEntitlements() {
    try {
      const { status, data } = await apiCall('/api/payment/entitlements', 'GET');
      if (status === 200 && data && data.ok) {
        ENTITLEMENT_SET.clear();
        (data.unlockedProductIds || []).forEach(id => ENTITLEMENT_SET.add(String(id)));
        livePaymentsEnabled = Boolean(data.livePaymentsEnabled);
        return data;
      }
    } catch (_) {}
    return null;
  }

  function isItemUnlocked(productId) {
    return ENTITLEMENT_SET.has(String(productId || ''));
  }

  function closeModal() {
    if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; }
    if (activeModal) { activeModal.remove(); activeModal = null; }
  }

  function setStatus(kind, msg) {
    const el = document.getElementById('egdpay-status-box');
    if (!el) return;
    el.className = `egdpay-status ${kind}`;
    el.textContent = msg;
    el.style.display = 'block';
  }

  function startCountdown(expiryIso) {
    if (countdownTimer) clearInterval(countdownTimer);
    const expiryMs = Date.parse(expiryIso || '');
    const timerEl = document.getElementById('egdpay-timer');
    if (!Number.isFinite(expiryMs) || !timerEl) return;

    function tick() {
      const rem = Math.max(0, Math.floor((expiryMs - Date.now()) / 1000));
      const mm = String(Math.floor(rem / 60)).padStart(2, '0');
      const ss = String(rem % 60).padStart(2, '0');
      if (rem <= 0) {
        clearInterval(countdownTimer);
        countdownTimer = null;
        timerEl.textContent = 'QR Code Expired';
        setStatus('err', 'QR Code Expired — Tap "Generate New QR" to create a fresh ₹10 order.');
        const verifyBtn = document.getElementById('egdpay-verify-btn');
        if (verifyBtn) verifyBtn.disabled = true;
      } else {
        timerEl.textContent = `Expires in ${mm}:${ss}`;
      }
    }
    tick();
    countdownTimer = setInterval(tick, 1000);
  }

  async function openPaymentFlow({ productId, productType, productTitle, onUnlocked }) {
    injectStyles();
    onUnlockedCallback = typeof onUnlocked === 'function' ? onUnlocked : null;

    // Refresh entitlements first so user is never charged twice across Website / Android
    await syncEntitlements();
    if (isItemUnlocked(productId)) {
      if (onUnlockedCallback) onUnlockedCallback(productId);
      return { alreadyUnlocked: true };
    }

    closeModal();
    const wrap = document.createElement('div');
    wrap.className = 'egdpay-backdrop';
    wrap.innerHTML = `
      <div class="egdpay-card" role="dialog" aria-modal="true">
        <div class="egdpay-hdr">
          <div>
            <h3 class="egdpay-title">Scan QR Code to Pay ₹10</h3>
            <p class="egdpay-sub">${esc(productTitle || productId)} (${esc(productType)})</p>
          </div>
          <button type="button" class="egdpay-close" id="egdpay-close-btn" aria-label="Close">×</button>
        </div>
        <div id="egdpay-test-banner" class="egdpay-banner-test" style="display:none;">
          Test Mode Active — Live Payments are not enabled yet. Test transactions do not unlock real paid items.
        </div>
        <div class="egdpay-qr-box" id="egdpay-qr-box">
          <span class="egdpay-price-pill">₹10 • One-Time Item Unlock (INR)</span>
          <div id="egdpay-qr-area" style="padding:20px;font-size:12.5px;color:#475569;">Generating unique Dynamic UPI QR...</div>
          <div class="egdpay-timer" id="egdpay-timer"></div>
          <div style="font-size:11.5px;color:#475569;">Scan with Google Pay, PhonePe, Paytm or any UPI app. Pay exact ₹10, then enter your Transaction ID / UTR below.</div>
        </div>
        <label class="egdpay-label" for="egdpay-utr-input">Enter Your UPI Transaction ID / UTR Number</label>
        <input id="egdpay-utr-input" class="egdpay-input" type="text" maxlength="32" autocomplete="off"
               placeholder="Enter the UTR / Transaction ID from your payment app" />
        <div class="egdpay-actions">
          <button type="button" class="egdpay-btn egdpay-btn-primary" id="egdpay-verify-btn" disabled>Verify Payment</button>
          <button type="button" class="egdpay-btn egdpay-btn-secondary" id="egdpay-new-qr-btn">Generate New QR</button>
        </div>
        <div id="egdpay-status-box" class="egdpay-status info" style="display:none;"></div>
      </div>
    `;
    document.body.appendChild(wrap);
    activeModal = wrap;

    document.getElementById('egdpay-close-btn').onclick = closeModal;
    document.getElementById('egdpay-new-qr-btn').onclick = () => createFreshOrder();
    document.getElementById('egdpay-verify-btn').onclick = () => submitAndVerifyUtr();

    async function createFreshOrder() {
      const qrArea = document.getElementById('egdpay-qr-area');
      const verifyBtn = document.getElementById('egdpay-verify-btn');
      if (qrArea) qrArea.textContent = 'Generating unique Dynamic UPI QR...';
      if (verifyBtn) verifyBtn.disabled = true;
      setStatus('info', 'Creating unique ₹10 payment order...');
      try {
        const isAndroidShell = Boolean(window.Android || window.AndroidAuth || (location.hostname && location.hostname.includes('appassets.androidplatform.net')));
        const uObj = (window.STATE && window.STATE.user) || {};
        const { status, data } = await apiCall('/api/payment/create-order', 'POST', {
          productId,
          productType,
          productTitle,
          userName: uObj.name || uObj.displayName || '',
          userEmail: uObj.email || '',
          platform: isAndroidShell ? 'android' : 'website'
        });
        if (data && data.alreadyUnlocked) {
          ENTITLEMENT_SET.add(String(productId));
          setStatus('ok', 'Payment Verified Successfully — Item already unlocked!');
          if (onUnlockedCallback) onUnlockedCallback(productId);
          return;
        }
        if (status >= 400 || !data || !data.ok || !data.order) {
          setStatus('err', (data && data.error) || 'Failed to generate Dynamic UPI QR.');
          if (qrArea) qrArea.textContent = 'QR unavailable. Check gateway configuration or retry.';
          return;
        }
        activeOrder = data.order;
        const testBanner = document.getElementById('egdpay-test-banner');
        if (testBanner) testBanner.style.display = activeOrder.livePaymentsEnabled ? 'none' : 'block';

        if (qrArea) {
          const gpayHref = activeOrder.gpayIntentUrl || activeOrder.upiIntentUrl || '';
          const phonepeHref = activeOrder.phonepeIntentUrl || activeOrder.upiIntentUrl || '';
          const bhimHref = activeOrder.bhimIntentUrl || activeOrder.upiIntentUrl || '';
          const vpaText = activeOrder.merchantVpa || '8160917302@upi';
          qrArea.innerHTML = `
            <div style="width:100%;text-align:left;">
              <div style="font-size:11.5px;font-weight:800;color:#1E3A8A;margin-bottom:6px;text-align:center;">Pay ₹10.00 INR to ${esc(activeOrder.merchantName || 'MANVAR SHIVANG PRAVINBHAI')}</div>
              <a href="${esc(activeOrder.upiIntentUrl || bhimHref)}" id="egdpay-any-upi-btn" style="display:flex;align-items:center;justify-content:center;padding:10px 12px;border-radius:10px;background:#16A34A;color:#fff;font-weight:800;font-size:13px;text-decoration:none;margin-bottom:8px;">Pay by Any UPI App (BHIM / GPay / PhonePe)</a>
              <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:8px;">
                <a href="${esc(bhimHref)}" id="egdpay-bhim-btn" style="display:flex;align-items:center;justify-content:center;padding:9px 6px;border-radius:10px;background:#0F766E;color:#fff;font-weight:800;font-size:12px;text-decoration:none;text-align:center;">BHIM UPI</a>
                <a href="${esc(gpayHref)}" id="egdpay-gpay-btn" style="display:flex;align-items:center;justify-content:center;padding:9px 6px;border-radius:10px;background:#1A73E8;color:#fff;font-weight:800;font-size:12px;text-decoration:none;text-align:center;">Google Pay</a>
                <a href="${esc(phonepeHref)}" id="egdpay-phonepe-btn" style="display:flex;align-items:center;justify-content:center;padding:9px 6px;border-radius:10px;background:#5F259F;color:#fff;font-weight:800;font-size:12px;text-decoration:none;text-align:center;">PhonePe</a>
              </div>
              <div style="display:flex;gap:6px;margin-bottom:8px;">
                <button type="button" id="egdpay-toggle-qr-btn" style="flex:1;padding:8px 10px;border-radius:10px;border:1.5px solid #1E40AF;background:#EFF6FF;color:#1E3A8A;font-weight:800;font-size:12px;cursor:pointer;">Show UPI QR Code</button>
                <button type="button" id="egdpay-copy-vpa-btn" style="padding:8px 10px;border-radius:10px;border:1px solid #CBD5E1;background:#fff;color:#0F172A;font-weight:700;font-size:11.5px;cursor:pointer;">Copy ${esc(vpaText)}</button>
              </div>
              <div id="egdpay-qr-panel" style="display:block;text-align:center;background:#fff;border:1px solid #E2E8F0;border-radius:12px;padding:10px;margin-bottom:8px;">
                ${activeOrder.qrImageUrl
                  ? `<img class="egdpay-qr-img" src="${esc(activeOrder.qrImageUrl)}" alt="UPI QR ₹10 (${esc(vpaText)})" />`
                  : `<div style="font-size:12px;color:#9F1239;">QR unavailable. Please retry.</div>`}
                <div style="font-family:JetBrains Mono,monospace;font-size:12px;font-weight:800;color:#0F172A;margin-top:4px;">UPI ID: ${esc(vpaText)}</div>
              </div>
              <div style="background:#fff;border:1px solid #E2E8F0;border-radius:10px;padding:8px 10px;margin-bottom:6px;">
                <div style="font-size:11px;font-weight:800;color:#334155;margin-bottom:4px;">Pay via UPI ID Request</div>
                <div style="display:flex;gap:6px;">
                  <input id="egdpay-payer-vpa" type="text" placeholder="Enter your UPI ID (e.g. name@oksbi)" style="flex:1;padding:6px 8px;border:1px solid #CBD5E1;border-radius:8px;font-size:12px;" />
                  <button type="button" id="egdpay-vpa-req-btn" style="padding:6px 10px;border-radius:8px;border:none;background:#0F172A;color:#fff;font-size:11.5px;font-weight:700;cursor:pointer;">Request</button>
                </div>
                <div id="egdpay-vpa-msg" style="font-size:10.5px;color:#64748B;margin-top:4px;">${activeOrder.upiCollectSupported ? 'Enter UPI ID to send a verified collect request.' : 'After paying ₹10 via GPay / PhonePe / BHIM / QR, Pro unlocks ONLY after backend payment verification.'}</div>
              </div>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;font-family:JetBrains Mono,monospace;font-size:10.5px;color:#475569;margin-top:4px;">
                <span>Order: <b>${esc(activeOrder.orderId)}</b> • Status: <b id="egdpay-canon-status">${esc(activeOrder.canonicalStatus || activeOrder.paymentStatus || 'PENDING')}</b></span>
                <button type="button" id="egdpay-refresh-btn" style="padding:4px 8px;border-radius:6px;border:1px solid #CBD5E1;background:#fff;font-size:10.5px;font-weight:700;cursor:pointer;">Refresh Status</button>
              </div>
            </div>
          `;

          const qrPanel = document.getElementById('egdpay-qr-panel');
          const toggleQrBtn = document.getElementById('egdpay-toggle-qr-btn');
          if (toggleQrBtn && qrPanel) {
            toggleQrBtn.onclick = () => {
              const visible = qrPanel.style.display !== 'none';
              qrPanel.style.display = visible ? 'none' : 'block';
              toggleQrBtn.textContent = visible ? 'Show UPI QR Code' : 'Hide UPI QR Code';
            };
          }
          const copyBtn = document.getElementById('egdpay-copy-vpa-btn');
          if (copyBtn) {
            copyBtn.onclick = async () => {
              try {
                await navigator.clipboard.writeText(vpaText);
                copyBtn.textContent = 'Copied!';
                setTimeout(() => { copyBtn.textContent = 'Copy ' + vpaText; }, 1600);
              } catch (_) {
                window.prompt('Copy UPI ID:', vpaText);
              }
            };
          }
          const vpaReqBtn = document.getElementById('egdpay-vpa-req-btn');
          if (vpaReqBtn) {
            vpaReqBtn.onclick = () => {
              const vpaIn = document.getElementById('egdpay-payer-vpa');
              const vpaMsg = document.getElementById('egdpay-vpa-msg');
              const entered = String(vpaIn ? vpaIn.value : '').trim();
              if (!/^[A-Za-z0-9._-]{2,64}@[A-Za-z0-9.-]{2,32}$/.test(entered)) {
                if (vpaMsg) { vpaMsg.style.color = '#9F1239'; vpaMsg.textContent = 'Please enter a valid UPI ID (e.g. yourname@okaxis).'; }
                return;
              }
              if (vpaMsg) {
                vpaMsg.style.color = '#1E3A8A';
                vpaMsg.textContent = `UPI ID ${entered} saved. Opening UPI app to pay ₹10 to ${vpaText} — Pro unlocks after verification.`;
              }
              if (activeOrder.upiIntentUrl) {
                window.__egdAwaitingUpiReturn = true;
                window.location.href = activeOrder.upiIntentUrl;
              }
            };
          }
          ['egdpay-any-upi-btn', 'egdpay-gpay-btn', 'egdpay-phonepe-btn', 'egdpay-bhim-btn'].forEach(id => {
            const el = document.getElementById(id);
            if (el) {
              el.addEventListener('click', () => {
                window.__egdAwaitingUpiReturn = true;
                setStatus('info', 'Redirecting to UPI app... After payment, you will return here automatically for verification.');
              });
            }
          });
          const refreshBtn = document.getElementById('egdpay-refresh-btn');
          if (refreshBtn) {
            refreshBtn.onclick = () => checkOrderStatusOnBackend(true);
          }
        }
        if (verifyBtn) verifyBtn.disabled = false;
        setStatus('info', 'Payment Pending — Complete ₹10 UPI payment, then enter your UTR and tap Verify Payment.');
        startCountdown(activeOrder.expiryAt);
      } catch (err) {
        setStatus('err', err.message || 'Network error while creating payment order.');
      }
    }

    async function submitAndVerifyUtr() {
      if (!activeOrder) return;
      const utrInput = document.getElementById('egdpay-utr-input');
      const verifyBtn = document.getElementById('egdpay-verify-btn');
      const utr = String(utrInput ? utrInput.value : '').trim();
      if (!utr || utr.length < 10) {
        setStatus('err', 'Invalid Transaction ID — Please enter the exact UTR / Transaction ID from your UPI app.');
        return;
      }
      if (verifyBtn) verifyBtn.disabled = true;
      setStatus('info', 'Verifying Your Payment...');
      try {
        const { data } = await apiCall('/api/payment/submit-utr', 'POST', { orderId: activeOrder.orderId, utr });
        if (data && data.order) activeOrder = data.order;
        if (data && data.ok && data.unlocked) {
          ENTITLEMENT_SET.add(String(productId));
          setStatus('ok', 'Payment Verified Successfully! Unlocking your item...');
          if (onUnlockedCallback) onUnlockedCallback(productId);
          setTimeout(closeModal, 1400);
        } else if (data && data.ok && activeOrder && activeOrder.isTestTransaction) {
          setStatus('warn', data.message || 'Test Mode Verified — Live payments are disabled, so real paid content remains locked.');
        } else {
          const msg = (data && (data.error || data.message)) || 'Payment Not Found or verification pending.';
          const isWarn = /pending|wait|manual/i.test(msg);
          setStatus(isWarn ? 'warn' : 'err', msg);
        }
      } catch (err) {
        setStatus('err', err.message || 'Verification network error. Tap Verify Payment to retry.');
      } finally {
        if (verifyBtn && (!activeOrder || activeOrder.paymentStatus !== 'EXPIRED')) verifyBtn.disabled = false;
      }
    }

    await createFreshOrder();
  }

  async function renderAdminPanel(container, filters = {}) {
    if (!container) return;
    container.innerHTML = '<div style="padding:12px;font-size:12.5px;">Loading Manage Premium &amp; Pending UTR Requests...</div>';
    try {
      const qs = new URLSearchParams();
      if (filters.q) qs.set('q', filters.q);
      if (filters.premium && filters.premium !== 'ALL') qs.set('premium', filters.premium);
      if (filters.status && filters.status !== 'ALL') qs.set('status', filters.status);
      const endpoint = '/api/admin/premium/dashboard' + (qs.toString() ? '?' + qs.toString() : '');
      const { status, data } = await apiCall(endpoint, 'GET');
      if (status !== 200 || !data || !data.ok) {
        container.innerHTML = `<div class="egdpay-status err">${esc((data && data.error) || 'Developer authorization required to access Manage Premium.')}</div>`;
        return;
      }
      const sm = data.summary || {};
      const pendingList = data.pendingRequests || [];

      const pendingCards = pendingList.map(p => `
        <div style="background:#FFFBEB;border:1.5px solid #F59E0B;border-radius:12px;padding:10px 12px;margin-bottom:8px;font-size:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
            <strong style="color:#92400E;">⏳ PENDING_ADMIN_VERIFICATION</strong>
            <span style="background:#FEE2E2;color:#991B1B;padding:2px 8px;border-radius:99px;font-size:10.5px;font-weight:800;">Premium: ${esc(p.userPremiumStatus || 'NOT_ACTIVE')}</span>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:4px 10px;font-size:11.5px;color:#0F172A;margin-bottom:8px;">
            <div><b>Payment UPI ID:</b> <code>${esc(p.paymentUpiId || '8160917302@upi')}</code></div>
            <div><b>Submitted UTR:</b> <code style="background:#FEF3C7;padding:1px 5px;border-radius:4px;font-weight:800;">${esc(p.submittedUTR || '—')}</code></div>
            <div><b>User Name:</b> ${esc(p.userName || '(No name saved)')}</div>
            <div><b>Email:</b> ${esc(p.userEmail || '—')}</div>
            <div><b>Firebase UID:</b> <code>${esc(p.uid)}</code></div>
            <div><b>Amount:</b> ₹${(Number(p.amountPaise || 0) / 100).toFixed(2)} • <b>Date:</b> ${esc(p.createdAt ? p.createdAt.slice(0, 16).replace('T', ' ') : '—')}</div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="egdpay-btn egdpay-btn-primary" style="min-width:auto;padding:6px 12px;font-size:11.5px;background:#059669;" data-upi-approve="${esc(p.orderId)}">✓ Approve Payment &amp; Activate</button>
            <button type="button" class="egdpay-btn egdpay-btn-secondary" style="min-width:auto;padding:6px 12px;font-size:11.5px;color:#9F1239;border-color:#FECDD3;" data-upi-reject="${esc(p.orderId)}">✕ Reject Payment</button>
          </div>
        </div>
      `).join('');

      const userRows = (data.users || []).map(u => `
        <tr>
          <td><b>${esc(u.fullName || u.displayName || '—')}</b><div style="font-size:10.5px;color:#64748B;">${esc(u.email || '—')}</div></td>
          <td><code style="font-size:10px;">${esc(u.uid)}</code></td>
          <td>${esc(String(u.registrationPlatform || 'website').toUpperCase())}</td>
          <td>${esc(u.createdAt ? u.createdAt.slice(0, 10) : '—')}</td>
          <td>
            <span style="display:inline-block;padding:2px 7px;border-radius:99px;font-size:10.5px;font-weight:800;${u.isPremium ? 'background:#DCFCE7;color:#166534;' : 'background:#F1F5F9;color:#475569;'}">${esc(u.premiumStatus)}</span>
            ${u.premiumSource ? `<div style="font-size:9.5px;color:#64748B;margin-top:2px;">${esc(u.premiumSource)}</div>` : ''}
          </td>
          <td>${esc(u.startDate ? u.startDate.slice(0, 10) : '—')} / ${esc(u.expiryDate ? u.expiryDate.slice(0, 10) : '—')}</td>
          <td><b>${esc(u.lastPaymentStatus || 'NONE')}</b><div style="font-size:10px;"><code>${esc(u.lastSubmittedUTR || '—')}</code></div></td>
          <td>
            ${!u.isPremium
              ? `<button type="button" class="egdpay-btn egdpay-btn-primary" style="min-width:auto;padding:4px 8px;font-size:10.5px;background:#059669;" data-ent-act="activate" data-ent-uid="${esc(u.uid)}" data-ent-name="${esc(u.fullName || u.email || u.uid)}">Activate</button>`
              : `<button type="button" class="egdpay-btn egdpay-btn-secondary" style="min-width:auto;padding:4px 8px;font-size:10.5px;color:#9F1239;border-color:#FECDD3;" data-ent-act="deactivate" data-ent-uid="${esc(u.uid)}" data-ent-name="${esc(u.fullName || u.email || u.uid)}">Deactivate</button>`}
          </td>
        </tr>
      `).join('');

      const activePrem = filters.premium || 'ALL';
      const pillBtn = (val, label) => `<button type="button" data-prem-filter="${val}" style="padding:5px 10px;border-radius:99px;font-size:11px;font-weight:700;cursor:pointer;border:1px solid ${activePrem===val?'#1E40AF':'#CBD5E1'};background:${activePrem===val?'#1E40AF':'#fff'};color:${activePrem===val?'#fff':'#0F172A'};">${label}</button>`;

      container.innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(100px,1fr));gap:6px;margin-bottom:12px;">
          <div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;padding:8px;"><div style="font-size:10px;color:#64748B;">Total Users</div><div style="font-size:17px;font-weight:900;">${sm.totalRegisteredUsers || 0}</div></div>
          <div style="background:#ECFDF5;border:1px solid #A7F3D0;border-radius:10px;padding:8px;"><div style="font-size:10px;color:#065F46;">Active Premium</div><div style="font-size:17px;font-weight:900;color:#065F46;">${sm.totalActivePremiumUsers || 0}</div></div>
          <div style="background:#F1F5F9;border:1px solid #CBD5E1;border-radius:10px;padding:8px;"><div style="font-size:10px;color:#475569;">Inactive</div><div style="font-size:17px;font-weight:900;color:#475569;">${sm.totalInactivePremiumUsers || 0}</div></div>
          <div style="background:#FEF3C7;border:1px solid #F59E0B;border-radius:10px;padding:8px;"><div style="font-size:10px;color:#92400E;">Pending UTR</div><div style="font-size:17px;font-weight:900;color:#92400E;">${sm.pendingPaymentRequests || 0}</div></div>
          <div style="background:#EFF6FF;border:1px solid #93C5FD;border-radius:10px;padding:8px;"><div style="font-size:10px;color:#1E40AF;">Verified</div><div style="font-size:17px;font-weight:900;color:#1E40AF;">${sm.verifiedPayments || 0}</div></div>
          <div style="background:#FFF1F2;border:1px solid #FECDD3;border-radius:10px;padding:8px;"><div style="font-size:10px;color:#9F1239;">Rejected</div><div style="font-size:17px;font-weight:900;color:#9F1239;">${sm.rejectedPayments || 0}</div></div>
        </div>

        <div style="font-weight:900;font-size:13.5px;color:#92400E;margin:10px 0 6px;">⏳ Pending Payment Requests (${pendingList.length}) • Destination UPI: ${esc(data.merchantVpa || '8160917302@upi')}</div>
        ${pendingCards || '<div style="padding:10px;background:#F8FAFC;border:1px dashed #CBD5E1;border-radius:10px;font-size:12px;color:#64748B;margin-bottom:12px;">No pending UTR verification requests right now.</div>'}

        <div style="font-weight:900;font-size:13.5px;color:#0F172A;margin:12px 0 6px;">👥 All Registered Users — Android APK + Website (${(data.users || []).length})</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
          <input id="egdpay-adm-q" type="text" value="${esc(filters.q || '')}" placeholder="Search User Name, Email, UID, or UTR..." style="flex:1;min-width:170px;padding:7px 10px;border:1px solid #CBD5E1;border-radius:8px;font-size:12px;" />
          <button type="button" id="egdpay-adm-filter-btn" class="egdpay-btn egdpay-btn-primary" style="min-width:auto;padding:7px 12px;font-size:12px;">Search</button>
          <button type="button" id="egdpay-adm-migrate-btn" class="egdpay-btn egdpay-btn-ghost" style="min-width:auto;padding:7px 10px;font-size:11.5px;">🔄 Sync Existing Users</button>
        </div>
        <div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:10px;">
          ${pillBtn('ALL', 'All Users')}
          ${pillBtn('ACTIVE', 'Active Premium')}
          ${pillBtn('INACTIVE', 'Deactive Premium')}
          ${pillBtn('PENDING', 'Pending Payments')}
          ${pillBtn('REJECTED', 'Rejected Payments')}
        </div>
        <div style="overflow-x:auto;">
          <table class="egdpay-admin-table">
            <thead><tr><th>Name &amp; Email</th><th>Firebase UID</th><th>Platform</th><th>Joined</th><th>Premium</th><th>Start / Expiry</th><th>Payment / UTR</th><th>Action</th></tr></thead>
            <tbody>${userRows || '<tr><td colspan="8">No registered users matched.</td></tr>'}</tbody>
          </table>
        </div>
      `;

      const migrateBtn = container.querySelector('#egdpay-adm-migrate-btn');
      if (migrateBtn) {
        migrateBtn.onclick = async () => {
          if (!window.confirm('Scan existing Firebase students, entitlements, and orders to backfill missing user profiles? (No data will be deleted.)')) return;
          migrateBtn.disabled = true;
          const res = await apiCall('/api/admin/users/migrate', 'POST', {});
          window.alert((res.data && (res.data.message || res.data.error)) || 'User sync completed.');
          renderAdminPanel(container, filters);
        };
      }
      const filterBtn = container.querySelector('#egdpay-adm-filter-btn');
      if (filterBtn) {
        filterBtn.onclick = () => {
          const qVal = (container.querySelector('#egdpay-adm-q') || {}).value || '';
          renderAdminPanel(container, { ...filters, q: qVal.trim() });
        };
      }
      container.querySelectorAll('[data-prem-filter]').forEach(btn => {
        btn.onclick = () => {
          const qVal = (container.querySelector('#egdpay-adm-q') || {}).value || '';
          renderAdminPanel(container, { ...filters, q: qVal.trim(), premium: btn.getAttribute('data-prem-filter') });
        };
      });
      container.querySelectorAll('[data-ent-act]').forEach(btn => {
        btn.onclick = async () => {
          const action = btn.getAttribute('data-ent-act');
          const targetUid = btn.getAttribute('data-ent-uid');
          const label = btn.getAttribute('data-ent-name') || targetUid;
          if (!window.confirm(`Confirm ${action.toUpperCase()} Premium for ${label}?`)) return;
          const reason = window.prompt(`Audit reason to ${action.toUpperCase()} Premium (min 8 chars):`, action === 'activate' ? 'Admin manual premium grant' : 'Admin deactivated premium');
          if (!reason || reason.trim().length < 8) return;
          btn.disabled = true;
          const res = await apiCall('/api/admin/premium/entitlement', 'POST', { targetUid, action, plan: 'PYQ_ALL', expiryDays: 365, reason: reason.trim() });
          window.alert((res.data && (res.data.message || res.data.error)) || 'Updated.');
          renderAdminPanel(container, filters);
        };
      });
      container.querySelectorAll('[data-upi-approve]').forEach(btn => {
        btn.onclick = async () => {
          const oid = btn.getAttribute('data-upi-approve');
          if (!window.confirm('Have you verified ₹10 credit in your 8160917302@upi bank/BHIM statement?')) return;
          const reason = window.prompt('Enter verification note (min 8 chars):', 'Verified Rs 10 received on 8160917302@upi');
          if (!reason || reason.trim().length < 8) return;
          btn.disabled = true;
          const res = await apiCall('/api/admin/payments/reconcile', 'POST', { orderId: oid, action: 'approve', reason: reason.trim() });
          window.alert((res.data && (res.data.message || res.data.error)) || 'Approved.');
          renderAdminPanel(container, filters);
        };
      });
      container.querySelectorAll('[data-upi-reject]').forEach(btn => {
        btn.onclick = async () => {
          const oid = btn.getAttribute('data-upi-reject');
          const reason = window.prompt('Reason for rejecting this UTR (min 8 chars):', 'UTR not found in bank statement');
          if (!reason || reason.trim().length < 8) return;
          btn.disabled = true;
          const res = await apiCall('/api/admin/payments/reconcile', 'POST', { orderId: oid, action: 'reject', reason: reason.trim() });
          window.alert((res.data && (res.data.message || res.data.error)) || 'Rejected.');
          renderAdminPanel(container, filters);
        };
      });
    } catch (err) {
      container.innerHTML = `<div class="egdpay-status err">${esc(err.message)}</div>`;
    }
  }

  // =========================================================================
  // PREMIUM ACCESS GATES (v4.1.0 — Identical on Website & Android APK)
  // Rule 1: PYQ folder is visible to ALL users; content inside PYQ folder
  //         (questions, solutions, interactive drawings) is PREMIUM-ONLY.
  // Rule 2: ALL Chapters Sheet & Assignment questions are visible to ALL users;
  //         Interactive Sheet Solutions are PREMIUM-ONLY.
  // =========================================================================
  let lastSyncedUid = '';

  function isDeveloperBypass() {
    try {
      return typeof window.isVerifiedDeveloper === 'function' && window.isVerifiedDeveloper() === true;
    } catch (_) {
      return false;
    }
  }

  function currentUserUid() {
    try {
      if (window.firebase && window.firebase.auth && window.firebase.auth().currentUser) {
        return String(window.firebase.auth().currentUser.uid || '').trim();
      }
    } catch (_) {}
    return String((window.STATE && window.STATE.user && window.STATE.user.uid) || '').trim();
  }

  async function ensureEntitlementsSynced() {
    const uid = currentUserUid();
    if (!uid) return ENTITLEMENT_SET;
    if (lastSyncedUid !== uid) {
      await syncEntitlements();
      lastSyncedUid = uid;
    }
    return ENTITLEMENT_SET;
  }

  function isPyqCategory(category) {
    const c = String(category || '').trim().toUpperCase();
    return c === 'PYQ' || c.includes('PYQ') || c.includes('PREVIOUS YEAR');
  }

  function findQuestionMeta(questionId) {
    try {
      if (typeof window.getQuestionById === 'function') {
        const q = window.getQuestionById(questionId);
        if (q) return q;
      }
    } catch (_) {}
    try {
      const qs = (window.EGD_DATA && Array.isArray(window.EGD_DATA.questions)) ? window.EGD_DATA.questions : [];
      return qs.find(x => String(x.questionId || x.id) === String(questionId)) || null;
    } catch (_) {
      return null;
    }
  }

  function isSyllabusOrBasicConcept(questionId, qMeta) {
    const qid = String(questionId || '').toUpperCase();
    if (qid.startsWith('BC-')) return true;
    const cat = String((qMeta && qMeta.category) || '').toUpperCase();
    return cat.includes('BASIC') || cat.includes('SYLLABUS');
  }

  function hasPyqPremiumAccess(chId, questionId) {
    if (isDeveloperBypass()) return true;
    if (isItemUnlocked('PYQ_ALL')) return true;
    if (chId != null && isItemUnlocked('PYQ_CH' + String(chId))) return true;
    if (questionId && isItemUnlocked('PYQ_' + String(questionId))) return true;
    return false;
  }

  function hasInteractiveSheetPremiumAccess(questionId, chId, category) {
    if (isDeveloperBypass()) return true;
    if (isPyqCategory(category)) {
      return hasPyqPremiumAccess(chId, questionId);
    }
    const qid = String(questionId || '');
    return (
      isItemUnlocked('INTERACTIVE_SHEET_ALL') ||
      isItemUnlocked('INTERACTIVE_SHEET_' + qid) ||
      isItemUnlocked('DRAWING_SHEET_' + qid) ||
      isItemUnlocked('ASSIGNMENT_' + qid) ||
      isItemUnlocked(qid)
    );
  }

  function installPremiumAccessGates() {
    // 1. Gate PYQ folder content ONLY (PYQ folder itself stays visible in chapter view;
    //    Sheet Questions & Assignment Questions lists stay 100% open to ALL users).
    if (typeof window.openQuestionList === 'function' && !window.openQuestionList.__egdPremiumGated) {
      const origOpenQuestionList = window.openQuestionList;
      const gatedOpenQuestionList = function(chId, category) {
        if (!isPyqCategory(category)) {
          // Sheet Questions & Assignment Questions are visible to ALL users
          return origOpenQuestionList.apply(this, arguments);
        }
        const args = Array.from(arguments);
        const self = this;
        const proceedIfAllowed = () => {
          if (hasPyqPremiumAccess(chId, null)) {
            return origOpenQuestionList.apply(self, args);
          }
          const pyqId = 'PYQ_CH' + String(chId || 'ALL');
          return openPaymentFlow({
            productId: pyqId,
            productType: 'PYQ',
            productTitle: 'Chapter ' + String(chId || '') + ' — PYQ Folder (Questions, Solutions & Interactive Drawings)',
            onUnlocked: () => origOpenQuestionList.apply(self, args)
          });
        };
        if (hasPyqPremiumAccess(chId, null)) {
          return origOpenQuestionList.apply(self, args);
        }
        return ensureEntitlementsSynced().then(proceedIfAllowed);
      };
      gatedOpenQuestionList.__egdPremiumGated = true;
      window.openQuestionList = gatedOpenQuestionList;
    }

    // 2. Gate Interactive Sheet Solution workspace for ALL Chapter Sheet, Assignment & PYQ questions
    //    (Basic Concepts / Syllabus outside chapters remain free).
    if (typeof window.openWorkspace === 'function' && !window.openWorkspace.__egdPremiumGated) {
      const origOpenWorkspace = window.openWorkspace;
      const gatedOpenWorkspace = function(questionId, startStep) {
        const qMeta = findQuestionMeta(questionId);
        if (isSyllabusOrBasicConcept(questionId, qMeta)) {
          return origOpenWorkspace.apply(this, arguments);
        }
        const chId = (qMeta && qMeta.chapterId) || (window.STATE && window.STATE.selectedChapterId) || '';
        const cat = (qMeta && qMeta.category) || (window.STATE && window.STATE.selectedCategory) || '';
        const qTitle = (qMeta && qMeta.title) ? String(qMeta.title) : String(questionId || 'Drawing Sheet');
        const args = Array.from(arguments);
        const self = this;

        const proceedIfAllowed = () => {
          if (hasInteractiveSheetPremiumAccess(questionId, chId, cat)) {
            return origOpenWorkspace.apply(self, args);
          }
          if (isPyqCategory(cat)) {
            return openPaymentFlow({
              productId: 'PYQ_CH' + String(chId || 'ALL'),
              productType: 'PYQ',
              productTitle: 'PYQ Premium — ' + qTitle,
              onUnlocked: () => origOpenWorkspace.apply(self, args)
            });
          }
          return openPaymentFlow({
            productId: 'INTERACTIVE_SHEET_' + String(questionId || ''),
            productType: 'INTERACTIVE_SHEET',
            productTitle: 'Interactive Sheet Solution — ' + qTitle,
            onUnlocked: () => origOpenWorkspace.apply(self, args)
          });
        };

        if (hasInteractiveSheetPremiumAccess(questionId, chId, cat)) {
          return origOpenWorkspace.apply(self, args);
        }
        return ensureEntitlementsSynced().then(proceedIfAllowed);
      };
      gatedOpenWorkspace.__egdPremiumGated = true;
      window.openWorkspace = gatedOpenWorkspace;
    }
  }

  // Install after all inline page scripts finish defining openQuestionList/openWorkspace
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    window.addEventListener('DOMContentLoaded', () => {
      installPremiumAccessGates();
      ensureEntitlementsSynced();
    });
    window.addEventListener('load', () => {
      installPremiumAccessGates();
      ensureEntitlementsSynced();
    });
    setTimeout(installPremiumAccessGates, 0);
    setTimeout(installPremiumAccessGates, 400);
  }

  async function checkOrderStatusOnBackend(manual = false) {
    if (!activeOrder || !activeOrder.orderId) return;
    try {
      const stRes = await apiCall('/api/payment/status/' + encodeURIComponent(activeOrder.orderId), 'GET');
      if (stRes.data && stRes.data.order) {
        activeOrder = stRes.data.order;
        const cs = document.getElementById('egdpay-canon-status');
        if (cs) cs.textContent = activeOrder.canonicalStatus || activeOrder.paymentStatus;
        if (activeOrder.unlocked) {
          ENTITLEMENT_SET.add(String(activeOrder.productId));
          setStatus('ok', 'Payment Verified Successfully — Pro unlocked on Website & Android!');
          if (onUnlockedCallback) onUnlockedCallback(activeOrder.productId);
          return;
        }
        const stBox = document.getElementById('egdpay-status-box');
        if (stBox) {
          stBox.style.display = 'block';
          stBox.className = 'egdpay-status warn';
          stBox.textContent = manual
            ? (activeOrder.statusMessage || 'Payment not verified yet. Enter your 12-digit UTR below & tap Verify Payment.')
            : 'Returned from UPI app — Payment is NOT active until verified. Enter your 12-digit UTR below & tap Verify Payment.';
        }
        const utrEl = document.getElementById('egdpay-utr-input');
        if (utrEl) utrEl.focus();
      }
    } catch (_) {}
  }

  function onReturnFromUpiApp() {
    window.__egdAwaitingUpiReturn = false;
    if (activeModal && activeOrder) {
      checkOrderStatusOnBackend(false);
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && window.__egdAwaitingUpiReturn) {
      onReturnFromUpiApp();
    }
  });

  let lastProfileSyncedKey = '';
  async function syncCurrentUserProfile(explicitUser = null) {
    try {
      const u = explicitUser || (window.STATE && window.STATE.user) || {};
      const uid = String(u.uid || '').trim();
      if (!uid) return;
      const isAndroidShell = Boolean(window.Android || window.AndroidAuth || (location.hostname && location.hostname.includes('appassets.androidplatform.net')));
      const fullName = String(u.name || u.displayName || '').trim();
      const email = String(u.email || '').trim().toLowerCase();
      const syncKey = `${uid}|${fullName}|${email}`;
      if (syncKey === lastProfileSyncedKey) return;
      const { status } = await apiCall('/api/user/sync-profile', 'POST', {
        fullName,
        displayName: fullName,
        email,
        registrationPlatform: isAndroidShell ? 'android' : 'website'
      });
      if (status === 200) lastProfileSyncedKey = syncKey;
    } catch (_) {}
  }

  function installDeveloperManagePremiumTabHook() {
    if (window.__egdManagePremiumTabHooked) return;
    if (typeof window.renderAdminPanel === 'function') {
      const origRenderAdmin = window.renderAdminPanel;
      window.renderAdminPanel = function patchedRenderAdminPanel() {
        const res = origRenderAdmin.apply(this, arguments);
        try {
          const appView = document.getElementById('appView');
          if (!appView) return res;
          const tab = (window.STATE && window.STATE.devTab) || 'CONTENT';
          // Inject 4th tab button: Manage Premium
          const usersBtn = appView.querySelector('button[onclick*="switchDevTab(\'USERS\')"]');
          if (usersBtn && usersBtn.parentElement && !appView.querySelector('#egd-dev-tab-premium-btn')) {
            usersBtn.parentElement.style.gridTemplateColumns = 'repeat(2,1fr)';
            const premBtn = document.createElement('button');
            premBtn.id = 'egd-dev-tab-premium-btn';
            premBtn.className = 'btn ' + (tab === 'PREMIUM' ? 'btn-primary' : 'btn-outline');
            premBtn.style.cssText = 'justify-content:center;font-size:12px;';
            premBtn.textContent = '💎 4. Manage Premium';
            premBtn.onclick = () => {
              if (window.STATE) window.STATE.devTab = 'PREMIUM';
              window.renderAdminPanel();
            };
            usersBtn.parentElement.appendChild(premBtn);
          }
          // When tab === 'PREMIUM', render Manage Premium panel cleanly inside mob-body
          if (tab === 'PREMIUM') {
            const mobBody = appView.querySelector('.mob-body');
            if (mobBody) {
              // Keep top dev banner + tab grid (first 2 children), replace body below
              while (mobBody.children.length > 2) mobBody.removeChild(mobBody.lastChild);
              const host = document.createElement('div');
              host.id = 'egd-manage-premium-host';
              host.style.cssText = 'background:#FFFFFF;border:1.5px solid #CBD5E1;border-radius:16px;padding:12px;';
              mobBody.appendChild(host);
              renderAdminPanel(host);
            }
          }
        } catch (_) {}
        return res;
      };
      window.__egdManagePremiumTabHooked = true;
    }
    // Wrap syncUserToFirebaseCloud so every new Signup / Login syncs real fullName to Firestore users/{uid}
    if (typeof window.syncUserToFirebaseCloud === 'function' && !window.__egdSyncProfileHooked) {
      const origSyncCloud = window.syncUserToFirebaseCloud;
      window.syncUserToFirebaseCloud = async function patchedSyncCloud(uid, userObj, idToken) {
        const r = await origSyncCloud.apply(this, arguments);
        syncCurrentUserProfile(userObj);
        return r;
      };
      window.__egdSyncProfileHooked = true;
    }
  }

  // Real-time background sync of user profile & Premium entitlements across Website & Android APK
  setInterval(() => {
    installDeveloperManagePremiumTabHook();
    if (document.visibilityState === 'visible' && window.STATE && window.STATE.user && window.STATE.user.uid) {
      syncCurrentUserProfile();
      syncEntitlements();
    }
  }, 15000);
  setTimeout(() => {
    installDeveloperManagePremiumTabHook();
    if (window.STATE && window.STATE.user && window.STATE.user.uid) {
      syncCurrentUserProfile();
      syncEntitlements();
    }
  }, 1500);

  window.EGD_UPI_PAYMENT = {
    version: '4.1.0',
    openPaymentFlow,
    syncEntitlements,
    onReturnFromUpiApp,
    syncCurrentUserProfile,
    isItemUnlocked,
    hasPyqPremiumAccess,
    hasInteractiveSheetPremiumAccess,
    installPremiumAccessGates,
    renderAdminPanel
  };
})();

