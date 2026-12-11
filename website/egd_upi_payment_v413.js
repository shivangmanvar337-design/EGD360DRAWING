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
    if (window.firebase && window.firebase.auth && window.firebase.auth().currentUser) {
      return window.firebase.auth().currentUser.getIdToken();
    }
    if (typeof window.getFreshFirebaseIdToken === 'function') {
      return window.getFreshFirebaseIdToken();
    }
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
        const { status, data } = await apiCall('/api/payment/create-order', 'POST', { productId, productType, productTitle });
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
          qrArea.innerHTML = activeOrder.qrImageUrl
            ? `<img class="egdpay-qr-img" src="${esc(activeOrder.qrImageUrl)}" alt="Dynamic UPI QR ₹10" /><div style="font-family:JetBrains Mono,monospace;font-size:11px;color:#475569;margin-top:4px;">Order: ${esc(activeOrder.orderId)}</div>`
            : `<div style="font-size:12px;color:#9F1239;">Gateway QR image missing. Please retry.</div>`;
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

  async function renderAdminPanel(container) {
    if (!container) return;
    injectStyles();
    container.innerHTML = '<div style="padding:12px;font-size:12.5px;">Loading payment records...</div>';
    try {
      const { status, data } = await apiCall('/api/admin/payments', 'GET');
      if (status !== 200 || !data || !data.ok) {
        container.innerHTML = `<div class="egdpay-status err">${esc((data && data.error) || 'Unable to load payment records.')}</div>`;
        return;
      }
      const rows = (data.payments || []).map(p => `
        <tr>
          <td><code>${esc(p.purchaseId)}</code></td>
          <td><code>${esc(p.uid)}</code></td>
          <td>${esc(p.productTitle)}</td>
          <td>${esc(p.productType)}</td>
          <td><code>${esc(p.orderId)}</code></td>
          <td>₹${(Number(p.amountPaise || 0) / 100).toFixed(2)}</td>
          <td><code>${esc(p.submittedUTR || '—')}</code></td>
          <td><code>${esc(p.gatewayReportedUTR || '—')}</code></td>
          <td><code>${esc(p.gatewayPaymentId || '—')}</code></td>
          <td><b>${esc(p.paymentStatus)}</b></td>
          <td>${esc(p.verificationStatus)}</td>
          <td>${esc(p.createdAt || '—')}</td>
          <td>${esc(p.verifiedAt || '—')}</td>
          <td><button type="button" class="egdpay-btn egdpay-btn-secondary" style="min-width:auto;padding:4px 8px;font-size:11px;" data-reconcile="${esc(p.orderId)}">Re-Verify via Gateway</button></td>
        </tr>
      `).join('');

      container.innerHTML = `
        <div style="margin-bottom:10px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
          <div style="font-weight:800;font-size:14px;">UPI QR Payments (${data.count}) • Mode: ${esc(String(data.mode || 'test').toUpperCase())}</div>
          <div style="font-size:11.5px;color:#475569;">Re-Verify always queries Razorpay directly (blind manual approval disabled).</div>
        </div>
        <div style="overflow-x:auto;">
          <table class="egdpay-admin-table">
            <thead>
              <tr>
                <th>Purchase ID</th><th>UID</th><th>Product</th><th>Type</th><th>Order ID</th><th>Amount</th>
                <th>Submitted UTR</th><th>Gateway UTR</th><th>Gateway Pay ID</th><th>Payment Status</th>
                <th>Verification</th><th>Created</th><th>Verified</th><th>Action</th>
              </tr>
            </thead>
            <tbody>${rows || '<tr><td colspan="14">No payment orders recorded yet.</td></tr>'}</tbody>
          </table>
        </div>
      `;

      container.querySelectorAll('[data-reconcile]').forEach(btn => {
        btn.onclick = async () => {
          const oid = btn.getAttribute('data-reconcile');
          const reason = window.prompt('Enter audit reason for gateway reconciliation (min 8 chars):');
          if (!reason || reason.trim().length < 8) return;
          btn.disabled = true;
          btn.textContent = 'Checking...';
          const res = await apiCall('/api/admin/payments/reconcile', 'POST', { orderId: oid, reason: reason.trim() });
          window.alert((res.data && (res.data.message || res.data.error)) || 'Reconciliation complete.');
          renderAdminPanel(container);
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

  window.EGD_UPI_PAYMENT = {
    version: '4.1.0',
    openPaymentFlow,
    syncEntitlements,
    isItemUnlocked,
    hasPyqPremiumAccess,
    hasInteractiveSheetPremiumAccess,
    installPremiumAccessGates,
    renderAdminPanel
  };
})();

