/**
 * EGD Drafting Studio — Master Production Upgrade UI & Security Controller (v4.6.0)
 *
 * Non-destructive integration layer covering:
 * 1. Orthographic Projection Chapter (Ch 6) -> Pro-only Interactive Orthographic Drawing (egd_orthographic_exam_module.html)
 * 2. AutoCAD Chapter (Ch 7) -> Pro-only AutoCAD Studio Pro (egd_autocad_studio_pro.html)
 * 3. Home Screen & Navigation Reorganization:
 *    - Studio & Tools relocated below all 7 Chapters + SYLLABUS in Chapter-wise Drawing (auth-gated)
 *    - Offline + AI Solver placed side-by-side near My Profile on Home Screen (auth-gated)
 *    - Bottom AI Assistant (#egdAiFab) strictly hidden when logged out, visible on login
 *    - Old duplicate left-side floating shortcuts cleanly removed
 * 4. Student App Home Screen: 3 Individual Auto-Rotating Promotional Banners replacing "Explore the World of Engineering Drawing"
 * 5. Developer App: Pro Code Generator inside Developer Dashboard; hides Manage Premium shortcut (preserves all records)
 * 6. Student My Profile -> Payment Receipts (View, Download, Share, Resend Email, Pending Recovery) + Refund Policy Notice
 */
(function initEgdMasterUpgradeV460() {
  'use strict';

  const WORKER_BASE = 'https://egd-pro-fcm-backend.shivangmanvar337.workers.dev';
  const REFUND_POLICY_VERSION = 'v4.6.0-2026-12';
  const REFUND_POLICY_TEXT =
    'IMPORTANT: Once a successful Pro purchase has been completed and the Pro activation code has been generated or issued, the purchase is considered final and is non-refundable, except where a refund is required under applicable law or for a verified duplicate or failed transaction.';

  const BANNERS = [
    {
      id: 'pro20',
      img: 'banners/egd_banner_1_pro_20.png',
      alt: '₹20 NEW PREMIUM — Unlock EGD Drafting Studio Pro — UNLOCK PRO ₹20',
    },
    {
      id: 'what_you_get',
      img: 'banners/egd_banner_2_what_you_get.png',
      alt: 'PRO VERSION — WHAT YOU GET — Interactive Orthographic Projection & AutoCAD Studio Pro',
    },
    {
      id: 'free_content',
      img: 'banners/egd_banner_3_free_content.png',
      alt: 'ARE YOU FINDING FREE CONTENT? — Explore Free Engineering Learning Resources',
    },
  ];

  let bannerIdx = 0;
  let bannerTimer = null;
  let pendingRecoveryTriggered = false;

  function isAndroidApp() {
    return Boolean(
      window.AndroidDrmBridge ||
        window.AndroidFileBridge ||
        window.AndroidProBridge ||
        window.AndroidAdminProBridge ||
        window.AndroidGoogleAuthBridge ||
        window.AndroidNativeBridge ||
        /EGD360App|wv\)/i.test(navigator.userAgent || '') ||
        (typeof location !== 'undefined' && location.protocol === 'file:')
    );
  }

  function isDeveloperApp() {
    return Boolean(
      window.AndroidAdminProBridge &&
        typeof window.AndroidAdminProBridge.openAdminProDashboard === 'function'
    );
  }

  function isStudentApp() {
    return isAndroidApp() && !isDeveloperApp();
  }

  function isAuthenticated() {
    try {
      if (window.STATE && window.STATE.isAuthenticated === true) return true;
      if (typeof localStorage !== 'undefined' && localStorage.getItem('egd_auth_active') === '1') return true;
      return Boolean(window.firebase?.auth?.()?.currentUser);
    } catch (_) {
      return false;
    }
  }

  function rzpWithTimeout(promise, ms) {
    return Promise.race([
      Promise.resolve(promise),
      new Promise((resolve) => setTimeout(() => resolve(''), ms)),
    ]);
  }

  function rzpEsc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  async function getAuthIdToken(forceRefresh = false) {
    try {
      if (!forceRefresh) {
        const fastTok = (window.STATE && window.STATE.user && window.STATE.user.idToken) || localStorage.getItem('egd_id_token') || '';
        if (fastTok && fastTok.split('.').length === 3) return fastTok;
      }
    } catch (_) {}
    try {
      if (typeof window.refreshFirebaseIdTokenForFcm === 'function') {
        const t = await rzpWithTimeout(window.refreshFirebaseIdTokenForFcm(Boolean(forceRefresh)), 3500);
        if (t) return String(t);
      }
    } catch (_) {}
    try {
      const u = window.firebase && window.firebase.auth && window.firebase.auth().currentUser;
      if (u && typeof u.getIdToken === 'function') {
        const t = await rzpWithTimeout(u.getIdToken(Boolean(forceRefresh)), 3000);
        if (t) return String(t);
      }
    } catch (_) {}
    try {
      if (typeof window.getFreshFirebaseIdToken === 'function') {
        const t = await rzpWithTimeout(window.getFreshFirebaseIdToken(), 3000);
        if (t) return String(t);
      }
    } catch (_) {}
    try {
      return (window.STATE && window.STATE.user && window.STATE.user.idToken) || localStorage.getItem('egd_id_token') || '';
    } catch (_) {
      return '';
    }
  }

  function isProRecordActive(rec) {
    if (!rec) return false;
    const rawPro = Boolean(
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
    if (!rawPro) return false;
    const expMs = Number(
      rec.proExpiryMs ||
      (rec.proExpiry ? Date.parse(rec.proExpiry) : 0) ||
      (rec.premiumExpiryDate ? Date.parse(rec.premiumExpiryDate) : 0) ||
      0
    );
    return !expMs || expMs > Date.now();
  }

  function parseFsDocFields(fields) {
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

  async function readFirestoreProFallback(uid, idToken) {
    const email = String((window.STATE && window.STATE.user && window.STATE.user.email) || window.firebase?.auth?.()?.currentUser?.email || '').trim().toLowerCase();
    if (email) {
      const h = await sha256EmailHex(email);
      if (h && LEGACY_PRO_EMAIL_HASHES.has(h)) {
        return { isPro: true, source: 'legacy_paid_receipt' };
      }
    }
    if (!uid) return null;
    const fsBase = 'https://firestore.googleapis.com/v1/projects/gen-lang-client-0312185195/databases/ai-studio-android-egd360st-3c2027a5-3bd1-4a49-b5fa-4321c759f4f9/documents';
    for (const col of ['premium_entitlements', 'users', 'students']) {
      try {
        if (window.__useCompatDefaultFirestore && window.firebase?.firestore && window.firebase.auth?.()?.currentUser) {
          const snap = await window.firebase.firestore().collection(col).doc(uid).get();
          if (snap.exists && isProRecordActive(snap.data())) {
            const d = snap.data();
            return { isPro: true, proExpiry: d.proExpiry || d.premiumExpiryDate || '' };
          }
        } else if (idToken) {
          const r = await fetch(`${fsBase}/${col}/${encodeURIComponent(uid)}`, {
            headers: { Authorization: `Bearer ${idToken}` }
          });
          if (r.ok) {
            const doc = await r.json().catch(() => null);
            const parsed = parseFsDocFields(doc?.fields);
            if (isProRecordActive(parsed)) {
              return { isPro: true, proExpiry: parsed.proExpiry || parsed.premiumExpiryDate || '' };
            }
          }
        }
      } catch (_) {}
    }
    return null;
  }

  function getCachedProFlag(uid) {
    const u = (window.STATE && window.STATE.user) || {};
    if (isProRecordActive(u)) return true;
    if (window.EGD_PRO_STATE && window.EGD_PRO_STATE.isPro) return true;
    if (window.__egdStudentIsProActive) return true;
    try {
      if (uid) {
        const raw = localStorage.getItem('egd_pro_verified_' + uid);
        if (raw) {
          const c = JSON.parse(raw);
          if (c && c.isPro && (!c.proExpiry || Date.parse(c.proExpiry) > Date.now())) return true;
        }
      }
    } catch (_) {}
    return false;
  }

  async function checkServerProStatus() {
    if (isDeveloperApp()) return { ok: true, isPro: true, isAdmin: true };
    if (!isAuthenticated()) return { ok: false, isPro: false, unauthenticated: true };
    const uid = (window.STATE && window.STATE.user && window.STATE.user.uid) || window.firebase?.auth?.()?.currentUser?.uid || '';
    const cachedPro = getCachedProFlag(uid);
    try {
      const idToken = await getAuthIdToken();
      if (!idToken) return { ok: false, isPro: cachedPro };
      const resp = await fetch(`${WORKER_BASE}/api/pro/authorize-interactive`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          contentFormat: 'INTERACTIVE_SHEET',
          sourceType: 'PRO_MODULE',
          deviceId: window.AndroidDrmBridge?.getDeviceId?.() || '',
        }),
      });
      if (resp.ok) {
        const json = await resp.json().catch(() => ({}));
        const active = Boolean(json.allowed || json.isPro);
        if (active) {
          window.__egdStudentIsProActive = true;
          if (uid) { try { localStorage.setItem('egd_pro_verified_' + uid, JSON.stringify({ isPro: true, proExpiry: json.proExpiry || '' })); } catch (_) {} }
          return { ok: true, isPro: true, proExpiry: json.proExpiry || '', detail: json };
        }
      }
      // If Worker returned 404/5xx (undeployed Worker) or false without revocation, check legacy Firestore records directly
      const fsCheck = await readFirestoreProFallback(uid, idToken);
      if (fsCheck && fsCheck.isPro) {
        window.__egdStudentIsProActive = true;
        if (window.STATE && window.STATE.user) {
          window.STATE.user.isPro = true;
          window.STATE.user.isPremium = true;
        }
        if (uid) { try { localStorage.setItem('egd_pro_verified_' + uid, JSON.stringify(fsCheck)); } catch (_) {} }
        return { ok: true, isPro: true, proExpiry: fsCheck.proExpiry || '', source: 'firestore' };
      }
      if (!resp.ok && cachedPro) {
        return { ok: true, isPro: true, source: 'cached' };
      }
      return { ok: resp.ok, isPro: false };
    } catch (_) {
      return { ok: false, isPro: cachedPro };
    }
  }

  function showStyledModal({ title, bodyHtml, primaryLabel, onPrimary, secondaryLabel = 'Close' }) {
    const existing = document.getElementById('egd-v460-modal');
    if (existing) existing.remove();

    const ov = document.createElement('div');
    ov.id = 'egd-v460-modal';
    ov.style.cssText =
      'position:fixed;inset:0;z-index:2147483646;background:rgba(15,23,42,0.74);display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,-apple-system,sans-serif;';

    const card = document.createElement('div');
    card.style.cssText =
      'width:100%;max-width:440px;background:#FFFFFF;color:#0F172A;border-radius:18px;padding:20px;box-shadow:0 22px 52px rgba(15,23,42,0.38);';

    card.innerHTML = `
      <div style="font-size:17px;font-weight:900;color:#0B3EA8;margin-bottom:10px;">${title}</div>
      <div style="font-size:13.5px;line-height:1.55;color:#1E293B;margin-bottom:16px;">${bodyHtml}</div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        ${
          primaryLabel
            ? `<button id="egdV460ModalPrimary" type="button" style="flex:1;min-width:150px;border:0;border-radius:12px;padding:11px 14px;background:linear-gradient(135deg,#0B3EA8,#2563EB);color:#fff;font-size:13px;font-weight:800;cursor:pointer;">${primaryLabel}</button>`
            : ''
        }
        <button id="egdV460ModalClose" type="button" style="border:1px solid #CBD5E1;background:#F8FAFC;color:#0F172A;border-radius:12px;padding:11px 16px;font-size:13px;font-weight:700;cursor:pointer;">${secondaryLabel}</button>
      </div>
    `;
    ov.appendChild(card);
    document.body.appendChild(ov);

    const closeFn = () => ov.remove();
    document.getElementById('egdV460ModalClose').onclick = closeFn;
    ov.addEventListener('click', (e) => {
      if (e.target === ov) closeFn();
    });
    const pBtn = document.getElementById('egdV460ModalPrimary');
    if (pBtn && typeof onPrimary === 'function') {
      pBtn.onclick = () => {
        closeFn();
        onPrimary();
      };
    }
  }


  let rzpCheckoutBusy = false;
  let rzpActiveAbort = null;

  function setRzpStepModal(title, msg) {
    showStyledModal({
      title,
      bodyHtml: '<p style="margin:0;font-size:13.5px;color:#334155;">' + rzpEsc(msg) + '</p>',
      secondaryLabel: 'Cancel',
    });
    const cBtn = document.getElementById('egdV460ModalClose');
    if (cBtn) {
      cBtn.onclick = () => {
        rzpCheckoutBusy = false;
        try { if (rzpActiveAbort) rzpActiveAbort.abort(); } catch (_) {}
        const ov = document.getElementById('egd-v460-modal');
        if (ov) ov.remove();
      };
    }
  }

  async function verifyRazorpayPaymentOnBackend(tok, orderId, paymentId, signature) {
    setRzpStepModal('🔐 Verifying Payment...', 'Verifying Razorpay signature & captured status...');
    try {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const tid = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, 15000) : null;
      const vResp = await fetch(WORKER_BASE + '/api/verify-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok },
        body: JSON.stringify({ razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature }),
        signal: ctrl ? ctrl.signal : undefined,
      });
      if (tid) clearTimeout(tid);
      const vData = await vResp.json().catch(() => ({}));
      if (!vResp.ok || !vData.ok || !vData.verified) throw new Error(vData.error || ('Verification failed (HTTP ' + vResp.status + ').'));
      window.__egdStudentIsProActive = true;
      showStyledModal({
        title: '🎉 EGD Pro Activated!',
        bodyHtml: '<div style="padding:12px;border-radius:12px;background:#ECFDF5;border:1px solid #6EE7B7;color:#065F46;font-weight:800;">Payment verified! Your Pro access is active for 180 days.</div><p style="margin:8px 0 0;font-size:12.5px;color:#475569;">Payment ID: <strong>' + rzpEsc(vData.paymentId) + '</strong><br>Your official PDF payment receipt has been emailed.</p>',
        primaryLabel: '🧾 View Receipt',
        onPrimary: () => openStudentPaymentReceiptsModal(),
      });
    } catch (vErr) {
      showStyledModal({ title: '⚠️ Verification Failed', bodyHtml: '<p style="margin:0;color:#B91C1C;font-weight:700;">' + rzpEsc(vErr && vErr.message ? vErr.message : 'Could not verify payment.') + '</p>' });
    } finally {
      rzpCheckoutBusy = false;
    }
  }

  function ensureRazorpaySdkLoaded() {
    return new Promise((resolve, reject) => {
      if (window.Razorpay) { resolve(window.Razorpay); return; }
      const deadline = Date.now() + 9000;
      const poll = setInterval(() => {
        if (window.Razorpay) { clearInterval(poll); resolve(window.Razorpay); }
        else if (Date.now() > deadline) { clearInterval(poll); reject(new Error('Razorpay Checkout script timed out. Check internet and retry.')); }
      }, 150);
      if (!document.querySelector('script[src*="checkout.razorpay.com/v1/checkout.js"]')) {
        const sc = document.createElement('script');
        sc.src = 'https://checkout.razorpay.com/v1/checkout.js';
        sc.async = true;
        sc.onerror = () => { clearInterval(poll); reject(new Error('Failed to load Razorpay Checkout script.')); };
        document.head.appendChild(sc);
      }
    });
  }

  async function createOrderWithRetry(userObj) {
    let tok = await getAuthIdToken(false);
    if (!tok) tok = await getAuthIdToken(true);
    if (!tok) throw new Error('Please sign in again before purchasing Pro (₹20).');

    async function callOnce(token) {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      rzpActiveAbort = ctrl;
      const tid = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, 14000) : null;
      try {
        const resp = await fetch(WORKER_BASE + '/api/create-order', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
          body: JSON.stringify({ planId: 'egd_pro_180d', studentName: userObj.name || userObj.displayName || 'Student' }),
          signal: ctrl ? ctrl.signal : undefined,
        });
        const data = await resp.json().catch(() => ({}));
        return { resp, data, token };
      } finally {
        if (tid) clearTimeout(tid);
        rzpActiveAbort = null;
      }
    }

    let out = await callOnce(tok);
    if (out.resp.status === 401) {
      const freshTok = await getAuthIdToken(true);
      if (freshTok && freshTok !== tok) out = await callOnce(freshTok);
    }
    return out;
  }

  async function startRazorpayProCheckout() {
    if (rzpCheckoutBusy) return;
    rzpCheckoutBusy = true;
    try {
      setRzpStepModal('💳 Preparing Razorpay Checkout...', 'Step 1/3: Verifying login session...');
      const userObj = (window.STATE && window.STATE.user) || {};
      setRzpStepModal('💳 Preparing Razorpay Checkout...', 'Step 2/3: Creating secure ₹20 INR order...');
      const { resp: orderResp, data: orderData, token: tok } = await createOrderWithRetry(userObj);
      if (!orderResp.ok || !orderData.ok || !orderData.order_id || !orderData.key_id) {
        throw new Error(orderData.error || ('Order creation failed (HTTP ' + orderResp.status + ').'));
      }

      if (window.AndroidRazorpayBridge && typeof window.AndroidRazorpayBridge.startCheckout === 'function') {
        setRzpStepModal('💳 Opening Razorpay...', 'Step 3/3: Launching Official Razorpay Android Checkout...');
        window.__onNativeRazorpaySuccess = (orderId, paymentId, signature) =>
          verifyRazorpayPaymentOnBackend(tok, orderId || orderData.order_id, paymentId, signature);
        window.__onNativeRazorpayError = (code, desc) => {
          rzpCheckoutBusy = false;
          showStyledModal({
            title: Number(code) === 0 ? 'Payment Cancelled' : '❌ Payment Failed',
            bodyHtml: '<p style="margin:0;color:#B91C1C;font-weight:700;">' + rzpEsc(desc || 'Payment was not completed.') + '</p>',
            primaryLabel: 'Retry ₹20 Payment',
            onPrimary: () => startRazorpayProCheckout(),
          });
        };
        const existing = document.getElementById('egd-v460-modal');
        if (existing) existing.remove();
        window.AndroidRazorpayBridge.startCheckout(
          String(orderData.order_id),
          Number(orderData.amount || 2000),
          String(orderData.currency || 'INR'),
          String(orderData.key_id),
          String(userObj.name || userObj.displayName || ''),
          String(userObj.email || '')
        );
        return;
      }

      if (isAndroidApp()) {
        throw new Error('Please update to the latest EGD Drafting Studio APK so Official Razorpay Android SDK can open.');
      }

      setRzpStepModal('💳 Opening Razorpay...', 'Step 3/3: Loading Official Razorpay Checkout...');
      await ensureRazorpaySdkLoaded();
      const existing = document.getElementById('egd-v460-modal');
      if (existing) existing.remove();

      const rzp = new window.Razorpay({
        key: orderData.key_id,
        amount: Number(orderData.amount || 2000),
        currency: orderData.currency || 'INR',
        name: 'EGD DRAFTING STUDIO',
        description: 'EGD Drafting Studio PRO Version',
        order_id: orderData.order_id,
        remember_customer: false,
        retry: { enabled: true, max_count: 2 },
        prefill: { name: userObj.name || userObj.displayName || '', email: userObj.email || '' },
        theme: { color: '#0B3EA8' },
        modal: {
          ondismiss: function () {
            rzpCheckoutBusy = false;
            showStyledModal({ title: 'Payment Cancelled', bodyHtml: '<p style="margin:0;">Payment was cancelled. No money was charged.</p>', primaryLabel: 'Retry ₹20 Payment', onPrimary: () => startRazorpayProCheckout() });
          },
        },
        handler: function (response) {
          verifyRazorpayPaymentOnBackend(tok, response.razorpay_order_id, response.razorpay_payment_id, response.razorpay_signature);
        },
      });
      rzp.on('payment.failed', function (resp) {
        rzpCheckoutBusy = false;
        showStyledModal({ title: '❌ Payment Failed', bodyHtml: '<p style="margin:0;color:#B91C1C;font-weight:700;">' + rzpEsc((resp && resp.error && resp.error.description) || 'Payment failed.') + '</p>', primaryLabel: 'Retry ₹20 Payment', onPrimary: () => startRazorpayProCheckout() });
      });
      rzp.open();
    } catch (err) {
      rzpCheckoutBusy = false;
      const msg = (err && err.name === 'AbortError') ? 'Server timeout (14s). Check internet and tap Retry.' : ((err && err.message) || 'Unable to open Razorpay Checkout.');
      showStyledModal({ title: '❌ Checkout Error', bodyHtml: '<p style="margin:0;color:#B91C1C;font-weight:700;">' + rzpEsc(msg) + '</p>', primaryLabel: 'Retry ₹20 Payment', onPrimary: () => startRazorpayProCheckout() });
    }
  }

  

  async function openProCodeEntryWithPolicy() {
    const st = await checkServerProStatus();
    if (st.isPro) {
      showStyledModal({
        title: '👑 Pro Version Active',
        bodyHtml: `<div style="padding:12px;border-radius:12px;background:#ECFDF5;border:1px solid #6EE7B7;color:#065F46;font-weight:800;">Your EGD Drafting Studio Pro is already active${st.proExpiry ? ' until ' + String(st.proExpiry).slice(0, 10) : ''}.</div>`,
        primaryLabel: '🧾 Payment Receipts',
        onPrimary: () => openStudentPaymentReceiptsModal(),
      });
      return;
    }
    // Direct Official Razorpay Checkout (Terms & Conditions / Checkbox removed)
    startRazorpayProCheckout();
  }

  function showBuyProGateModal(moduleTitle) {
    showStyledModal({
      title: `🔒 ${moduleTitle} — PRO ONLY`,
      bodyHtml: `<p style="margin:0;font-weight:800;font-size:14.5px;color:#0F172A;">Please buy Pro version to see</p>
        <p style="margin:8px 0 0;font-size:12.5px;color:#475569;">Upgrade to EGD Drafting Studio Pro (₹20 / 180 Days) instantly via Razorpay to unlock this module.</p>`,
      primaryLabel: '💳 Pay ₹20 (Razorpay)',
      onPrimary: openProCodeEntryWithPolicy,
    });
  }

  function launchProtectedHtmlModule(fileName, headerTitle, darkHeader = false) {
    const existing = document.getElementById('egd-pro-module-viewer');
    if (existing) existing.remove();

    const wrap = document.createElement('div');
    wrap.id = 'egd-pro-module-viewer';
    wrap.style.cssText =
      'position:fixed;inset:0;z-index:2147483645;display:flex;flex-direction:column;background:' +
      (darkHeader ? '#101217' : '#FFFFFF') +
      ';';

    const bar = document.createElement('div');
    bar.style.cssText =
      'display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:' +
      (darkHeader ? '#101217;color:#F8FAFC;border-bottom:1px solid #2B303C;' : '#0B3EA8;color:#FFFFFF;') +
      'font-family:system-ui,-apple-system,sans-serif;flex-shrink:0;';
    bar.innerHTML = `
      <div style="font-size:13.5px;font-weight:900;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${headerTitle}</div>
      <button id="egdCloseProModBtn" type="button" style="border:0;border-radius:10px;padding:6px 12px;background:rgba(255,255,255,0.18);color:#fff;font-size:12px;font-weight:800;cursor:pointer;">✕ Back</button>
    `;

    const iframe = document.createElement('iframe');
    iframe.src = fileName;
    iframe.style.cssText = 'flex:1;width:100%;height:100%;border:0;';
    iframe.setAttribute('allowfullscreen', 'true');

    wrap.appendChild(bar);
    wrap.appendChild(iframe);
    document.body.appendChild(wrap);
    document.getElementById('egdCloseProModBtn').onclick = () => wrap.remove();
  }

  async function openProModuleSafely(kind) {
    const isOrtho = kind === 'ORTHO';
    const title = isOrtho ? 'Interactive Orthographic Drawing' : 'AutoCAD Studio Pro';
    const fileName = isOrtho ? 'egd_orthographic_exam_module.html' : 'egd_autocad_studio_pro.html';

    if (!isAndroidApp()) {
      showBuyProGateModal(title);
      return;
    }
    if (!isAuthenticated()) {
      if (typeof window.openAuthScreen === 'function') window.openAuthScreen('MAIN');
      return;
    }

    const status = await checkServerProStatus();
    if (!status.isPro) {
      showBuyProGateModal(title);
      return;
    }
    launchProtectedHtmlModule(fileName, title, !isOrtho);
  }

  // =========================================================================
  // 1. STUDENT HOME SCREEN — 3 INDIVIDUAL AUTO-ROTATING BANNERS CAROUSEL
  // =========================================================================
  function stopBannerTimer() {
    if (bannerTimer) {
      clearInterval(bannerTimer);
      bannerTimer = null;
    }
  }

  function startBannerTimer(rootEl) {
    stopBannerTimer();
    if (document.hidden) return;
    bannerTimer = setInterval(() => {
      if (document.hidden || !document.body.contains(rootEl)) {
        stopBannerTimer();
        return;
      }
      bannerIdx = (bannerIdx + 1) % BANNERS.length;
      updateBannerSlide(rootEl);
    }, 4500);
  }

  function updateBannerSlide(rootEl) {
    const track = rootEl.querySelector('.egd-banner-track');
    if (track) track.style.transform = `translateX(-${bannerIdx * 100}%)`;
    rootEl.querySelectorAll('.egd-banner-dot').forEach((d, i) => {
      d.style.background = i === bannerIdx ? '#0B3EA8' : '#CBD5E1';
      d.style.width = i === bannerIdx ? '18px' : '7px';
    });
  }

  async function onBannerClicked(bannerId) {
    if (bannerId === 'free_content') {
      if (typeof window.openStudyHub === 'function') window.openStudyHub();
      return;
    }
    if (!isAuthenticated()) {
      if (typeof window.openAuthScreen === 'function') window.openAuthScreen('MAIN');
      return;
    }
    const status = await checkServerProStatus();
    if (bannerId === 'pro20') {
      if (status.isPro) {
        showStyledModal({
          title: '👑 EGD Pro Active',
          bodyHtml: `<p style="margin:0;font-weight:800;font-size:14.5px;color:#059669;">You're Pro version already activated</p>
            <p style="margin:8px 0 0;font-size:12.5px;color:#475569;">All Pro modules including Interactive Orthographic Projection and AutoCAD Studio Pro are unlocked on your account.</p>`,
          primaryLabel: 'Open Orthographic Pro',
          onPrimary: () => openProModuleSafely('ORTHO'),
        });
      } else {
        try {
          localStorage.setItem('egd_refund_policy_version', REFUND_POLICY_VERSION);
          localStorage.setItem('egd_refund_policy_accepted_at', String(Date.now()));
        } catch (_) {}
        if (window.AndroidAdminProBridge && typeof window.AndroidAdminProBridge.openAdminProDashboard === 'function') {
          window.AndroidAdminProBridge.openAdminProDashboard();
        } else {
          openProCodeEntryWithPolicy();
        }
      }
      return;
    }
    if (bannerId === 'what_you_get') {
      if (status.isPro) {
        if (typeof window.openChapterDetail === 'function') window.openChapterDetail(6);
        setTimeout(() => openProModuleSafely('ORTHO'), 180);
      } else {
        showBuyProGateModal('Pro Version Features');
      }
    }
  }

  function mountStudentBannerCarousel() {
    // Enabled in BOTH Student App and Developer App
    const hero = document.querySelector('.mob-hero-banner');
    if (!hero || hero.dataset.egdCarouselMounted === '1') return;

    hero.dataset.egdCarouselMounted = '1';
    hero.style.cssText =
      'padding:0;background:transparent;box-shadow:none;display:block;overflow:hidden;border-radius:16px;margin-bottom:12px;';

    hero.innerHTML = `
      <div class="egd-carousel-wrap" style="position:relative;width:100%;overflow:hidden;border-radius:16px;box-shadow:0 8px 22px rgba(11,62,168,0.18);background:#0B3EA8;">
        <div class="egd-banner-track" style="display:flex;width:100%;transition:transform 0.45s cubic-bezier(0.22,1,0.36,1);">
          ${BANNERS.map(
            (b) => `
            <div class="egd-banner-slide" data-banner-id="${b.id}" style="min-width:100%;cursor:pointer;line-height:0;">
              <img src="${b.img}" alt="${b.alt}" style="width:100%;height:auto;display:block;object-fit:contain;" draggable="false" />
            </div>`
          ).join('')}
        </div>
      </div>
      <div style="display:flex;justify-content:center;align-items:center;gap:6px;margin-top:8px;">
        ${BANNERS.map(
          (_, i) =>
            `<button type="button" class="egd-banner-dot" data-dot-idx="${i}" aria-label="Slide ${i + 1}" style="height:7px;width:${i === 0 ? '18px' : '7px'};border:0;border-radius:999px;background:${i === 0 ? '#0B3EA8' : '#CBD5E1'};transition:all 0.25s;cursor:pointer;padding:0;"></button>`
        ).join('')}
      </div>
    `;

    // Individual slide clicks
    hero.querySelectorAll('.egd-banner-slide').forEach((sl) => {
      sl.addEventListener('click', () => onBannerClicked(sl.dataset.bannerId));
    });
    hero.querySelectorAll('.egd-banner-dot').forEach((dot) => {
      dot.addEventListener('click', () => {
        bannerIdx = Number(dot.dataset.dotIdx) || 0;
        updateBannerSlide(hero);
        startBannerTimer(hero);
      });
    });

    // Touch swipe left / right
    let touchStartX = 0;
    const wrap = hero.querySelector('.egd-carousel-wrap');
    wrap.addEventListener(
      'touchstart',
      (e) => {
        touchStartX = e.touches[0].clientX;
      },
      { passive: true }
    );
    wrap.addEventListener(
      'touchend',
      (e) => {
        const dx = e.changedTouches[0].clientX - touchStartX;
        if (Math.abs(dx) > 40) {
          bannerIdx = dx < 0 ? (bannerIdx + 1) % BANNERS.length : (bannerIdx - 1 + BANNERS.length) % BANNERS.length;
          updateBannerSlide(hero);
          startBannerTimer(hero);
        }
      },
      { passive: true }
    );

    updateBannerSlide(hero);
    startBannerTimer(hero);
  }

  document.addEventListener('visibilitychange', () => {
    const hero = document.querySelector('.mob-hero-banner[data-egd-carousel-mounted="1"]');
    if (document.hidden) stopBannerTimer();
    else if (hero) startBannerTimer(hero);
  });

  // =========================================================================
  // 2. HOME SCREEN & NAVIGATION REORGANIZATION + CHAPTER MODULES + RECEIPTS
  // =========================================================================
  
  
  function openDeveloperIndividualNotifModal(prefillUid = '') {
    const existing = document.getElementById('egd-indiv-notif-modal');
    if (existing) existing.remove();
    const cleanPrefill = String(prefillUid || '').trim();
    const ov = document.createElement('div');
    ov.id = 'egd-indiv-notif-modal';
    ov.style.cssText = 'position:fixed;inset:0;z-index:2147483645;background:rgba(15,23,42,0.72);display:flex;align-items:center;justify-content:center;padding:12px;font-family:system-ui,-apple-system,sans-serif;';
    ov.innerHTML = '<div style="width:100%;max-width:500px;max-height:90vh;overflow:auto;background:#FFFFFF;color:#0F172A;border-radius:18px;padding:18px;box-shadow:0 22px 52px rgba(15,23,42,0.35);box-sizing:border-box;">'
      + '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:12px;"><div style="font-size:16px;font-weight:900;color:#0B3EA8;">🔔 Send Individual Notification (By UID)</div><button id="egdIndNotifClose" type="button" style="border:1px solid #CBD5E1;background:#F8FAFC;border-radius:10px;padding:6px 12px;font-weight:800;cursor:pointer;">Close</button></div>'
      + '<div style="background:#EFF6FF;border:1.5px solid #93C5FD;border-radius:12px;padding:10px;margin-bottom:10px;">'
      + '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:5px;">'
      + '<label for="egdIndNotifSelect" style="font-size:12px;font-weight:900;color:#1E3A8A;">Select Student (Name — Email — UID)</label>'
      + '<button id="egdIndNotifRefresh" type="button" style="border:1px solid #BFDBFE;background:#FFFFFF;color:#1E40AF;border-radius:7px;padding:3px 9px;font-size:11px;font-weight:800;cursor:pointer;">↻ Refresh</button>'
      + '</div>'
      + '<input id="egdIndNotifFilter" type="search" placeholder="Search / filter by Name, Email, or UID..." style="width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid #CBD5E1;border-radius:9px;font-size:12.5px;margin-bottom:6px;background:#fff;" />'
      + '<select id="egdIndNotifSelect" style="width:100%;box-sizing:border-box;padding:10px;border:1.5px solid #CBD5E1;border-radius:10px;font-size:12.5px;font-weight:700;background:#fff;"><option value="">Loading students list...</option></select>'
      + '<div id="egdIndNotifLoadStatus" style="margin-top:4px;font-size:11px;color:#475569;font-weight:600;">Automatically loading registered students...</div>'
      + '</div>'
      + '<label for="egdIndNotifUid" style="display:block;font-size:12px;font-weight:800;margin:8px 0 4px;">Student UID (Auto-filled on Selection or Paste)</label>'
      + '<input id="egdIndNotifUid" type="text" placeholder="Select a student above or paste Firebase UID" value="' + rzpEsc(cleanPrefill) + '" style="width:100%;box-sizing:border-box;padding:10px;border:1.5px solid #CBD5E1;border-radius:10px;font-size:12.5px;font-family:monospace;" />'
      + '<div id="egdIndNotifChip" style="min-height:15px;margin-top:3px;font-size:11.5px;font-weight:700;color:#059669;"></div>'
      + '<label for="egdIndNotifTitle" style="display:block;font-size:12px;font-weight:800;margin:8px 0 4px;">Notification Title</label>'
      + '<input id="egdIndNotifTitle" type="text" value="🎉 EGD Pro Activated" style="width:100%;box-sizing:border-box;padding:10px;border:1.5px solid #CBD5E1;border-radius:10px;font-size:13px;" />'
      + '<label for="egdIndNotifMsg" style="display:block;font-size:12px;font-weight:800;margin:10px 0 4px;">Message</label>'
      + '<textarea id="egdIndNotifMsg" rows="3" style="width:100%;box-sizing:border-box;padding:10px;border:1.5px solid #CBD5E1;border-radius:10px;font-size:13px;">You\'re pro version activated by admin</textarea>'
      + '<div id="egdIndNotifStatus" style="margin-top:8px;font-size:12.5px;font-weight:700;"></div>'
      + '<button id="egdIndNotifSendBtn" type="button" style="width:100%;margin-top:12px;border:0;border-radius:12px;padding:12px;background:linear-gradient(135deg,#0B3EA8,#2563EB);color:#fff;font-size:13.5px;font-weight:800;cursor:pointer;">🔔 Send Individual Notification</button>'
      + '</div>';
    document.body.appendChild(ov);
    document.getElementById('egdIndNotifClose').onclick = () => ov.remove();
    ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });

    const sel = document.getElementById('egdIndNotifSelect');
    const filterInp = document.getElementById('egdIndNotifFilter');
    const refreshBtn = document.getElementById('egdIndNotifRefresh');
    const loadStatus = document.getElementById('egdIndNotifLoadStatus');
    const uidInput = document.getElementById('egdIndNotifUid');
    const chipEl = document.getElementById('egdIndNotifChip');
    const DEV_UID = 'wndMxxj8LmOGBYkJX7gklU9J9ty1';
    let loadedStudents = [];

    function normalizeUser(u) {
      if (!u || typeof u !== 'object') return null;
      const uid = String(u.uid || u.localId || u.id || '').trim();
      if (!uid) return null;
      const rawEm = String(u.email || '').trim();
      const email = (rawEm && rawEm !== 'Not Available') ? rawEm : 'No Email';
      let name = '';
      for (const c of [u.displayName, u.fullName, u.name]) {
        const s = String(c || '').trim();
        if (s && s !== 'Not Available') { name = s; break; }
      }
      if (!name) name = email !== 'No Email' ? email.split('@')[0] : 'Student';
      const role = String(u.role || (uid === DEV_UID ? 'DEVELOPER' : 'STUDENT')).toUpperCase();
      return { uid, name, email, role, label: name + ' — ' + email + ' — ' + uid };
    }

    function updateChip(uid) {
      const clean = String(uid || '').trim();
      if (!clean) { chipEl.textContent = ''; return; }
      const match = loadedStudents.find((u) => u.uid === clean);
      if (match) {
        chipEl.style.color = '#065F46';
        chipEl.textContent = '✓ Selected: ' + match.name + ' — ' + match.email;
      } else {
        chipEl.style.color = '#92400E';
        chipEl.textContent = 'Custom UID entered: ' + clean;
      }
    }

    function renderDropdown() {
      const q = String(filterInp.value || '').trim().toLowerCase();
      const curUid = String(uidInput.value || '').trim();
      const filtered = q
        ? loadedStudents.filter((u) => u.label.toLowerCase().includes(q) || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || u.uid.toLowerCase().includes(q))
        : loadedStudents;
      const onlyStudents = filtered.filter((u) => u.role !== 'DEVELOPER');
      const devs = filtered.filter((u) => u.role === 'DEVELOPER');
      let html = '<option value="">' + (filtered.length ? '-- Select Student (Name — Email — UID) --' : '-- No matching students found --') + '</option>';
      if (onlyStudents.length) {
        html += '<optgroup label="Students (' + onlyStudents.length + ')">'
          + onlyStudents.map((u) => '<option value="' + rzpEsc(u.uid) + '"' + (u.uid === curUid ? ' selected' : '') + '>' + rzpEsc(u.label) + '</option>').join('')
          + '</optgroup>';
      }
      if (devs.length) {
        html += '<optgroup label="Developer Account (Testing)">'
          + devs.map((u) => '<option value="' + rzpEsc(u.uid) + '"' + (u.uid === curUid ? ' selected' : '') + '>' + rzpEsc(u.label) + '</option>').join('')
          + '</optgroup>';
      }
      sel.innerHTML = html;
      if (curUid && loadedStudents.some((u) => u.uid === curUid)) sel.value = curUid;
      updateChip(curUid);
      if (loadedStudents.length > 0) {
        loadStatus.style.color = '#065F46';
        loadStatus.textContent = q
          ? 'Showing ' + filtered.length + ' of ' + loadedStudents.length + ' account(s). Select one to auto-fill UID.'
          : 'Loaded ' + loadedStudents.length + ' account(s). Select any student to auto-fill UID.';
      }
    }

    async function loadStudents() {
      refreshBtn.disabled = true;
      loadStatus.style.color = '#475569';
      loadStatus.textContent = 'Loading registered students...';
      if (!loadedStudents.length) sel.innerHTML = '<option value="">Loading students list...</option>';
      try {
        const tok = await getAuthIdToken();
        if (!tok) {
          sel.innerHTML = '<option value="">Sign in as Developer to load students</option>';
          loadStatus.style.color = '#B91C1C';
          loadStatus.textContent = 'Sign in with your Developer account to load students.';
          return;
        }
        const byUid = new Map();
        let page = 1;
        let totalPages = 1;
        let lastErr = '';
        while (page <= totalPages && page <= 20) {
          const r1 = await fetch(WORKER_BASE + '/api/admin/auth-users?page=' + page + '&pageSize=200&role=ALL', { headers: { Authorization: 'Bearer ' + tok } });
          const d1 = await r1.json().catch(() => ({}));
          if (!r1.ok || !Array.isArray(d1.users)) { lastErr = d1.error || ('HTTP ' + r1.status); break; }
          for (const u of d1.users) { const n = normalizeUser(u); if (n) byUid.set(n.uid, n); }
          totalPages = Math.max(1, Number(d1.totalPages || 1));
          page++;
        }
        if (byUid.size === 0) {
          const r2 = await fetch(WORKER_BASE + '/api/admin/premium/dashboard', { headers: { Authorization: 'Bearer ' + tok } });
          const d2 = await r2.json().catch(() => ({}));
          if (r2.ok && Array.isArray(d2.users)) {
            for (const u of d2.users) { const n = normalizeUser(u); if (n) byUid.set(n.uid, n); }
            lastErr = '';
          } else if (!lastErr) {
            lastErr = d2.error || ('HTTP ' + r2.status);
          }
        }
        loadedStudents = Array.from(byUid.values()).sort((a, b) => {
          if (a.role !== b.role) return a.role === 'STUDENT' ? -1 : 1;
          const nc = a.name.toLowerCase().localeCompare(b.name.toLowerCase());
          return nc !== 0 ? nc : a.email.toLowerCase().localeCompare(b.email.toLowerCase());
        });
        if (!document.getElementById('egdIndNotifSelect')) return;
        if (!loadedStudents.length) {
          sel.innerHTML = '<option value="">No users returned — paste UID manually below</option>';
          loadStatus.style.color = lastErr ? '#B91C1C' : '#92400E';
          loadStatus.textContent = lastErr ? (lastErr + ' — paste UID manually below.') : 'No registered students found.';
          return;
        }
        renderDropdown();
      } catch (e) {
        if (!document.getElementById('egdIndNotifSelect')) return;
        sel.innerHTML = '<option value="">Could not load dropdown — paste UID below</option>';
        loadStatus.style.color = '#B91C1C';
        loadStatus.textContent = ((e && e.message) || 'Could not load students') + ' — paste UID manually below.';
      } finally {
        if (refreshBtn) refreshBtn.disabled = false;
      }
    }

    sel.onchange = () => {
      const picked = String(sel.value || '').trim();
      uidInput.value = picked;
      updateChip(picked);
    };
    uidInput.oninput = () => {
      const typed = String(uidInput.value || '').trim();
      sel.value = loadedStudents.some((u) => u.uid === typed) ? typed : '';
      updateChip(typed);
    };
    filterInp.oninput = renderDropdown;
    refreshBtn.onclick = loadStudents;

    loadStudents();

    document.getElementById('egdIndNotifSendBtn').onclick = async () => {
      const uid = String(uidInput.value || '').trim();
      const title = String(document.getElementById('egdIndNotifTitle').value || '').trim();
      const message = String(document.getElementById('egdIndNotifMsg').value || '').trim();
      const st = document.getElementById('egdIndNotifStatus');
      const btn = document.getElementById('egdIndNotifSendBtn');
      if (!uid || !title || !message) { st.style.color = '#B91C1C'; st.textContent = 'Please select or enter UID, Title, and Message.'; return; }
      btn.disabled = true; btn.textContent = 'Sending...'; st.textContent = '';
      try {
        const tok = await getAuthIdToken();
        const resp = await fetch(WORKER_BASE + '/api/admin/send-notification', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok },
          body: JSON.stringify({ audience: 'individual', recipientType: 'individual', targetUid: uid, title, message, category: 'Important Student Notices', platform: 'both' })
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || !data.ok) throw new Error(data.error || ('HTTP ' + resp.status));
        const sentCnt = Number(data.report && (data.report.sent || data.report.successCount) || 0);
        st.style.color = '#059669';
        st.textContent = sentCnt > 0
          ? '✅ Sent to ' + uid + ' (Private In-App Bell saved, FCM push accepted: ' + sentCnt + ').'
          : '✅ Saved to ' + uid + '\'s private In-App Bell (0 active push devices found).';
      } catch (e) {
        st.style.color = '#B91C1C';
        st.textContent = '❌ ' + ((e && e.message) || 'Send failed');
      } finally {
        btn.disabled = false; btn.textContent = '🔔 Send Individual Notification';
      }
    };
  }

  async function openDeveloperAllReceiptsModal() {
    const existing = document.getElementById('egd-receipts-modal');
    if (existing) existing.remove();
    const ov = document.createElement('div');
    ov.id = 'egd-receipts-modal';
    ov.style.cssText = 'position:fixed;inset:0;z-index:2147483645;background:rgba(15,23,42,0.72);display:flex;align-items:center;justify-content:center;padding:12px;font-family:system-ui,-apple-system,sans-serif;';
    ov.innerHTML = '<div style="width:100%;max-width:640px;max-height:88vh;overflow:auto;background:#FFFFFF;color:#0F172A;border-radius:18px;padding:18px;box-shadow:0 22px 52px rgba(15,23,42,0.35);"><div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;"><div style="font-size:16px;font-weight:900;color:#0B3EA8;">🧾 All Pro Users &amp; Payment Receipts</div><button id="egdDevRecClose" type="button" style="border:1px solid #CBD5E1;background:#F8FAFC;border-radius:10px;padding:6px 12px;font-weight:800;cursor:pointer;">Close</button></div><div id="egdDevRecBody" style="font-size:13px;color:#475569;">Loading all Pro users &amp; receipts...</div></div>';
    document.body.appendChild(ov);
    document.getElementById('egdDevRecClose').onclick = () => ov.remove();
    ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
    const bodyEl = document.getElementById('egdDevRecBody');
    const tok = await getAuthIdToken();
    if (!tok) { bodyEl.innerHTML = '<div style="color:#B91C1C;font-weight:700;">Please sign in with Developer account.</div>'; return; }
    try {
      const resp = await fetch(WORKER_BASE + '/api/receipts/admin/all', { headers: { Authorization: 'Bearer ' + tok } });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok) throw new Error(data.error || ('HTTP ' + resp.status));
      const list = data.receipts || [];
      const proUsers = data.proUsers || [];
      const receiptUids = new Set(list.map((r) => String(r.uid || '')));
      const missingPro = proUsers.filter((p) => p && p.uid && !receiptUids.has(String(p.uid)));

      let html = '';
      if (list.length) {
        html += '<div style="font-weight:900;color:#059669;margin-bottom:8px;">Generated Receipts (' + list.length + ')</div>';
        html += list.map((r) => {
          const dt = r.createdAtMs ? new Date(r.createdAtMs).toISOString().slice(0, 10) : '';
          const stColor = r.emailStatus === 'SENT' ? '#059669' : '#D97706';
          return '<div style="border:1px solid #E2E8F0;border-radius:12px;padding:12px;margin-bottom:10px;background:#F8FAFC;">'
            + '<div style="font-weight:900;color:#0F172A;">' + rzpEsc(r.studentName || 'Student') + ' — ₹' + rzpEsc(r.amountInr || 20) + ' <span style="font-size:11px;color:' + stColor + ';">(' + rzpEsc(r.emailStatus || 'QUEUED') + ')</span></div>'
            + '<div style="font-size:12px;color:#475569;margin-top:3px;">Email: <strong>' + rzpEsc(r.registeredEmail || 'N/A') + '</strong><br>UID: <code>' + rzpEsc(r.uid || '') + '</code><br>Receipt: <strong>' + rzpEsc(r.receiptNumber) + '</strong> | ' + rzpEsc(dt) + '</div>'
            + '<div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap;">'
            + '<button type="button" data-dev-pdf="' + rzpEsc(r.receiptNumber) + '" style="border:0;border-radius:8px;padding:7px 12px;background:#0B3EA8;color:#fff;font-size:12px;font-weight:800;cursor:pointer;">📄 Download PDF</button>'
            + '<button type="button" data-dev-mail="' + rzpEsc(r.receiptNumber) + '" style="border:0;border-radius:8px;padding:7px 12px;background:#059669;color:#fff;font-size:12px;font-weight:800;cursor:pointer;">📧 Send Email</button>'
            + '</div></div>';
        }).join('');
      }
      if (missingPro.length) {
        html += '<div style="font-weight:900;color:#D97706;margin:12px 0 8px;">Active Pro Users Without Receipt Yet (' + missingPro.length + ')</div>';
        html += missingPro.map((p) => {
          return '<div style="border:1px solid #FDE68A;border-radius:12px;padding:12px;margin-bottom:10px;background:#FFFBEB;">'
            + '<div style="font-weight:900;color:#0F172A;">UID: <code>' + rzpEsc(p.uid) + '</code> — ₹' + rzpEsc(p.amountInr || 20) + '</div>'
            + '<div style="font-size:12px;color:#475569;margin-top:3px;">Email: <strong>' + rzpEsc(p.email || 'Enter email on generate') + '</strong> | Expiry: ' + rzpEsc(String(p.proExpiry || '').slice(0, 10)) + '</div>'
            + '<button type="button" data-dev-issue="' + rzpEsc(p.uid) + '" data-dev-email="' + rzpEsc(p.email || '') + '" style="margin-top:8px;border:0;border-radius:8px;padding:8px 12px;background:#D97706;color:#fff;font-size:12px;font-weight:800;cursor:pointer;">🧾 Generate &amp; Email PDF Receipt</button>'
            + '</div>';
        }).join('');
      }
      if (!html) html = '<div style="padding:12px;background:#F8FAFC;border-radius:10px;">No Pro users or receipts found yet.</div>';
      bodyEl.innerHTML = html;

      bodyEl.querySelectorAll('[data-dev-pdf]').forEach((btn) => {
        btn.onclick = async () => {
          const no = btn.getAttribute('data-dev-pdf');
          const pr = await fetch(WORKER_BASE + '/api/receipts/' + encodeURIComponent(no) + '/pdf', { headers: { Authorization: 'Bearer ' + tok } });
          if (!pr.ok) { alert('PDF download failed (HTTP ' + pr.status + ')'); return; }
          const blob = await pr.blob();
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a'); a.href = url; a.download = 'EGD_Pro_Receipt_' + no + '.pdf'; a.click();
        };
      });
      bodyEl.querySelectorAll('[data-dev-mail]').forEach((btn) => {
        btn.onclick = async () => {
          const no = btn.getAttribute('data-dev-mail');
          btn.disabled = true; btn.textContent = 'Sending...';
          const mr = await fetch(WORKER_BASE + '/api/receipts/' + encodeURIComponent(no) + '/resend-email', { method: 'POST', headers: { Authorization: 'Bearer ' + tok } });
          const mj = await mr.json().catch(() => ({}));
          btn.disabled = false;
          btn.textContent = (mr.ok && mj.ok) ? '✅ Email Sent!' : ('❌ ' + (mj.error || 'Failed'));
        };
      });
      bodyEl.querySelectorAll('[data-dev-issue]').forEach((btn) => {
        btn.onclick = async () => {
          const uid = btn.getAttribute('data-dev-issue');
          let em = btn.getAttribute('data-dev-email') || '';
          if (!em) em = prompt('Enter student email for ' + uid + ':') || '';
          btn.disabled = true; btn.textContent = 'Generating & Emailing...';
          const ir = await fetch(WORKER_BASE + '/api/receipts/admin/issue', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok },
            body: JSON.stringify({ uid, email: em })
          });
          const ij = await ir.json().catch(() => ({}));
          btn.disabled = false;
          if (ir.ok && ij.ok) {
            btn.textContent = '✅ Receipt Issued!';
            setTimeout(() => openDeveloperAllReceiptsModal(), 800);
          } else {
            btn.textContent = '❌ ' + (ij.error || 'Failed');
          }
        };
      });
    } catch (e) {
      bodyEl.innerHTML = '<div style="color:#B91C1C;font-weight:700;">' + rzpEsc(e && e.message ? e.message : 'Failed to load receipts') + '</div>';
    }
  }

  function injectDeveloperReceiptsButton() {
    try {
      const u = (window.STATE && window.STATE.user) || {};
      const uid = String(u.uid || (window.STATE && window.STATE.uid) || (window.firebase && window.firebase.auth && window.firebase.auth().currentUser && window.firebase.auth().currentUser.uid) || '');
      const email = String(u.email || '').toLowerCase();
      const isDev = isDeveloperApp()
        || (typeof window.isCurrentUserDev === 'function' && window.isCurrentUserDev())
        || uid === 'wndMxxj8LmOGBYkJX7gklU9J9ty1'
        || email === 'shivangmanvar2009@gmail.com';
      if (!isDev) return;

      let host = null;
      const appbar = document.querySelector('.mob-appbar');
      if (appbar && String(appbar.textContent || '').includes('Developer Dashboard')) {
        host = document.querySelector('.mob-body');
      }
      if (!host) {
        host = document.querySelector('#devOnlyRegisteredStudentsCard, #devDashboard, .dev-dashboard, [data-dev-dashboard]');
      }
      if (!host) return;

      if (!document.getElementById('egd-dev-all-receipts-btn')) {
        const b = document.createElement('button');
        b.id = 'egd-dev-all-receipts-btn';
        b.type = 'button';
        b.textContent = '🧾 All Pro Users Receipts & Send Email';
        b.style.cssText = 'width:100%;margin:0 0 10px;border:0;border-radius:12px;padding:12px 16px;background:linear-gradient(135deg,#059669,#047857);color:#FFFFFF;font-size:13.5px;font-weight:800;cursor:pointer;box-shadow:0 4px 12px rgba(5,150,105,0.28);';
        b.onclick = () => openDeveloperAllReceiptsModal();
        host.prepend(b);
      }
      if (!document.getElementById('egd-dev-indiv-notif-btn')) {
        const nb = document.createElement('button');
        nb.id = 'egd-dev-indiv-notif-btn';
        nb.type = 'button';
        nb.textContent = '🔔 Send Individual Notification (By UID)';
        nb.style.cssText = 'width:100%;margin:0 0 8px;border:0;border-radius:12px;padding:12px 16px;background:linear-gradient(135deg,#0B3EA8,#2563EB);color:#FFFFFF;font-size:13.5px;font-weight:800;cursor:pointer;box-shadow:0 4px 12px rgba(11,62,168,0.28);';
        nb.onclick = () => openDeveloperIndividualNotifModal();
        host.prepend(nb);
      }
    } catch (_) {}
  }
  setInterval(injectDeveloperReceiptsButton, 2000);

  async function openStudentPaymentReceiptsModal() {
    if (!isAuthenticated()) {
      if (typeof window.openAuthScreen === 'function') window.openAuthScreen('MAIN');
      return;
    }

    const existing = document.getElementById('egd-receipts-modal');
    if (existing) existing.remove();

    const ov = document.createElement('div');
    ov.id = 'egd-receipts-modal';
    ov.style.cssText =
      'position:fixed;inset:0;z-index:2147483645;background:rgba(15,23,42,0.72);display:flex;align-items:center;justify-content:center;padding:12px;font-family:system-ui,-apple-system,sans-serif;';

    ov.innerHTML = `
      <div style="width:100%;max-width:540px;max-height:88vh;overflow:auto;background:#FFFFFF;color:#0F172A;border-radius:18px;padding:18px;box-shadow:0 22px 52px rgba(15,23,42,0.35);">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
          <div style="font-size:16px;font-weight:900;color:#0B3EA8;">🧾 Payment Receipts</div>
          <button id="egdRecCloseBtn" type="button" style="border:1px solid #CBD5E1;background:#F8FAFC;border-radius:10px;padding:6px 12px;font-weight:800;cursor:pointer;">Close</button>
        </div>
        <div id="egdReceiptsBody" style="font-size:13px;color:#475569;">Loading your authoritative payment receipts…</div>
      </div>
    `;
    document.body.appendChild(ov);
    document.getElementById('egdRecCloseBtn').onclick = () => ov.remove();
    ov.addEventListener('click', (e) => {
      if (e.target === ov) ov.remove();
    });

    const bodyEl = document.getElementById('egdReceiptsBody');
    const idToken = await getAuthIdToken();
    if (!idToken) {
      bodyEl.innerHTML = '<div style="padding:12px;background:#FEF2F2;border-radius:10px;color:#991B1B;font-weight:700;">Please sign in again to load your verified receipts.</div>';
      return;
    }

    try {
      let resp = await fetch(`${WORKER_BASE}/api/receipts/my`, {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (resp.status === 401) {
        const refreshed = await getAuthIdToken(true);
        if (refreshed) {
          resp = await fetch(`${WORKER_BASE}/api/receipts/my`, {
            headers: { Authorization: `Bearer ${refreshed}` },
          });
        }
      }
      const data = await resp.json().catch(() => ({}));
      const list = Array.isArray(data.receipts) ? data.receipts : [];
      if (!list.length) {
        bodyEl.innerHTML =
          '<div style="padding:14px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;color:#475569;">No paid payment receipts found yet. Paid receipts appear automatically after verified Pro purchase activation.</div>';
        return;
      }

      bodyEl.innerHTML = list
        .map((r) => {
          const dt = new Date(r.paidAtMs || r.createdAtMs || Date.now()).toLocaleDateString();
          const emailColor = r.emailStatus === 'SENT' ? '#059669' : '#D97706';
          const dlColor = r.deviceDownloadStatus === 'DOWNLOADED' ? '#059669' : '#2563EB';
          return `
            <div style="border:1px solid #CBD5E1;border-radius:14px;padding:12px;margin-bottom:10px;background:#F8FAFC;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
                <span style="font-weight:900;color:#0B3EA8;font-size:13px;">${r.receiptNumber}</span>
                <span style="background:#DCFCE7;color:#166534;padding:3px 8px;border-radius:999px;font-size:11px;font-weight:900;">PAID • ₹${Number(r.amountInr || 0).toFixed(0)}</span>
              </div>
              <div style="font-size:12px;color:#334155;line-height:1.55;">
                <div><strong>Product:</strong> ${r.productName || 'EGD Drafting Studio Pro'} (${r.proStatus || 'ACTIVE'})</div>
                <div><strong>Date:</strong> ${dt} | <strong>Tx:</strong> ${r.transactionId}</div>
                <div><strong>Email:</strong> <span style="color:${emailColor};font-weight:800;">${r.emailStatus || 'QUEUED'}</span> | <strong>Device PDF:</strong> <span style="color:${dlColor};font-weight:800;">${r.deviceDownloadStatus || 'PENDING'}</span></div>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;">
                <button type="button" data-rec-open="${r.receiptNumber}" style="border:0;border-radius:9px;padding:7px 10px;background:#0B3EA8;color:#fff;font-size:11.5px;font-weight:800;cursor:pointer;">📄 View PDF</button>
                <button type="button" data-rec-dl="${r.receiptNumber}" style="border:0;border-radius:9px;padding:7px 10px;background:#059669;color:#fff;font-size:11.5px;font-weight:800;cursor:pointer;">⬇️ Download PDF</button>
                <button type="button" data-rec-share="${r.receiptNumber}" style="border:1px solid #CBD5E1;border-radius:9px;padding:7px 10px;background:#fff;color:#0F172A;font-size:11.5px;font-weight:800;cursor:pointer;">📤 Share</button>
                
                <button type="button" data-rec-email="${r.receiptNumber}" style="border:1px solid #CBD5E1;border-radius:9px;padding:7px 10px;background:#fff;color:#0B3EA8;font-size:11.5px;font-weight:800;cursor:pointer;">✉️ Resend Email</button>
              </div>
            </div>
          `;
        })
        .join('');

      bodyEl.querySelectorAll('[data-rec-dl]').forEach((btn) => {
        btn.onclick = () => {
          const no = btn.dataset.recDl;
          if (window.EgdReceiptBridge && typeof window.EgdReceiptBridge.downloadReceiptPdf === 'function') {
            window.EgdReceiptBridge.downloadReceiptPdf(no, idToken);
          } else {
            window.open(`${WORKER_BASE}/api/receipts/${encodeURIComponent(no)}/pdf`, '_blank');
          }
        };
      });
      bodyEl.querySelectorAll('[data-rec-open]').forEach((btn) => {
        btn.onclick = () => {
          const no = btn.dataset.recOpen;
          if (window.EgdReceiptBridge && window.EgdReceiptBridge.isReceiptDownloaded?.(no)) {
            window.EgdReceiptBridge.openReceiptPdf(no);
          } else if (window.EgdReceiptBridge) {
            window.EgdReceiptBridge.downloadReceiptPdf(no, idToken);
          }
        };
      });
      bodyEl.querySelectorAll('[data-rec-share]').forEach((btn) => {
        btn.onclick = () => {
          const no = btn.dataset.recShare;
          if (window.EgdReceiptBridge && typeof window.EgdReceiptBridge.shareReceiptPdf === 'function') {
            window.EgdReceiptBridge.shareReceiptPdf(no);
          }
        };
      });
      bodyEl.querySelectorAll('[data-rec-email]').forEach((btn) => {
        btn.onclick = async () => {
          const no = btn.dataset.recEmail;
          btn.disabled = true;
          btn.textContent = 'Sending…';
          try {
            const r = await fetch(`${WORKER_BASE}/api/receipts/${encodeURIComponent(no)}/resend-email`, {
              method: 'POST',
              headers: { Authorization: `Bearer ${idToken}` },
            });
            const j = await r.json().catch(() => ({}));
            btn.textContent = r.ok && j.ok ? '✓ Email Sent' : 'Retry Failed';
          } catch (_) {
            btn.textContent = 'Retry Failed';
          }
          btn.disabled = false;
        };
      });
    } catch (_) {
      bodyEl.innerHTML = '<div style="padding:12px;background:#FEF2F2;border-radius:10px;color:#991B1B;">Network error loading receipts. Please retry.</div>';
    }
  }

  function hideDesktopHeaderInAndroidApps() {
    if (!isAndroidApp()) return;
    if (document.getElementById('egd-hide-desktop-header-style')) return;
    const st = document.createElement('style');
    st.id = 'egd-hide-desktop-header-style';
    st.textContent = 'body > header, .app-header, .breadcrumb-bar, #egd-v450-studio-fab, #egd-offline-fab, #egd-pro-quick-fab, #egd-dev-admin-pro-fab { display: none !important; }';
    (document.head || document.documentElement).appendChild(st);
  }

  function syncNavigationAndModules() {
    hideDesktopHeaderInAndroidApps();
    const authed = isAuthenticated();

    // 1. Remove old duplicate left-side floating shortcuts (relocated per Section 5)
    ['egd-v450-studio-fab', 'egd-offline-fab', 'egd-pro-quick-fab', 'egd-dev-admin-pro-fab'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.remove();
    });

    // 2. Bottom AI Assistant (#egdAiFab): strictly HIDDEN when logged out, VISIBLE on login
    const aiFab = document.getElementById('egdAiFab');
    if (aiFab) {
      aiFab.style.display = authed ? '' : 'none';
    }

    // 3. Pending receipt download recovery on login
    if (authed && !pendingRecoveryTriggered && window.EgdReceiptBridge?.syncPendingReceipts) {
      pendingRecoveryTriggered = true;
      getAuthIdToken().then((tok) => {
        if (tok) window.EgdReceiptBridge.syncPendingReceipts(tok);
      });
    }
    if (!authed) pendingRecoveryTriggered = false;

    // 4. Student Home Screen Banner Carousel
    mountStudentBannerCarousel();

    // 5. Home Screen: Offline + AI Solver side-by-side near My Profile (auth-gated)
    const mobGrid = document.querySelector('.mob-2x2');
    if (mobGrid) {
      const existingRow = document.getElementById('egd-home-offline-ai-row');
      if (!authed) {
        if (existingRow) existingRow.remove();
      } else if (!existingRow) {
        const row = document.createElement('div');
        row.id = 'egd-home-offline-ai-row';
        row.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:10px 0;';
        row.innerHTML = `
          <button id="egdHomeOfflineBtn" type="button" style="display:flex;align-items:center;justify-content:center;gap:8px;padding:12px;border:1px solid #99F6E4;border-radius:14px;background:#F0FDFA;color:#0F766E;font-size:13.5px;font-weight:900;cursor:pointer;">📥 Offline</button>
          <button id="egdHomeAiSolverBtn" type="button" style="display:flex;align-items:center;justify-content:center;gap:8px;padding:12px;border:1px solid #BFDBFE;border-radius:14px;background:#EFF6FF;color:#1D4ED8;font-size:13.5px;font-weight:900;cursor:pointer;">🤖 AI Solver</button>
        `;
        mobGrid.insertAdjacentElement('afterend', row);
        document.getElementById('egdHomeOfflineBtn').onclick = () => {
          if (typeof window.openEgdOfflineDownloadsModal === 'function') {
            window.openEgdOfflineDownloadsModal();
          } else {
            showStyledModal({
              title: '📥 Offline Vault',
              bodyHtml: 'Your encrypted offline sheets and starred free resources are stored safely inside this app.',
            });
          }
        };
        document.getElementById('egdHomeAiSolverBtn').onclick = () => {
          if (typeof window.openEgdAiModal === 'function') window.openEgdAiModal();
          else if (aiFab) aiFab.click();
        };
      }
      const existingProTools = document.getElementById('egd-home-pro-tools-row');
      if (!authed) {
        if (existingProTools) existingProTools.remove();
      } else if (!existingProTools && document.getElementById('egd-home-offline-ai-row')) {
        const proRow = document.createElement('div');
        proRow.id = 'egd-home-pro-tools-row';
        proRow.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:0 0 12px;';
        proRow.innerHTML = `
          <button id="egdHomeAutoCadBtn" type="button" style="display:flex;flex-direction:column;align-items:flex-start;gap:4px;padding:12px;border:1.5px solid #3B82F6;border-radius:14px;background:linear-gradient(135deg,#0F172A,#1E293B);color:#F8FAFC;text-align:left;cursor:pointer;box-shadow:0 6px 16px rgba(15,23,42,0.2);">
            <div style="display:flex;align-items:center;justify-content:space-between;width:100%;">
              <span style="font-size:20px;">🖥️</span>
              <span style="background:#F59E0B;color:#0F172A;padding:1px 6px;border-radius:999px;font-size:9.5px;font-weight:900;">PRO</span>
            </div>
            <div style="font-size:12.5px;font-weight:900;line-height:1.25;">AutoCAD Studio Pro</div>
            <div style="font-size:10px;color:#93C5FD;font-weight:600;">2D Drafting • 3D CSG • DXF</div>
          </button>
          <button id="egdHomeOrthoBtn" type="button" style="display:flex;flex-direction:column;align-items:flex-start;gap:4px;padding:12px;border:1.5px solid #2563EB;border-radius:14px;background:linear-gradient(135deg,#0B3EA8,#1D4ED8);color:#FFFFFF;text-align:left;cursor:pointer;box-shadow:0 6px 16px rgba(11,62,168,0.2);">
            <div style="display:flex;align-items:center;justify-content:space-between;width:100%;">
              <span style="font-size:20px;">📐</span>
              <span style="background:#F59E0B;color:#0F172A;padding:1px 6px;border-radius:999px;font-size:9.5px;font-weight:900;">PRO</span>
            </div>
            <div style="font-size:12.5px;font-weight:900;line-height:1.25;">Orthographic Pro</div>
            <div style="font-size:10px;color:#DBEAFE;font-weight:600;">6 Views • 1st &amp; 3rd Angle</div>
          </button>
        `;
        document.getElementById('egd-home-offline-ai-row').insertAdjacentElement('afterend', proRow);
        document.getElementById('egdHomeAutoCadBtn').onclick = () => openProModuleSafely('AUTOCAD');
        document.getElementById('egdHomeOrthoBtn').onclick = () => openProModuleSafely('ORTHO');
      }
    }

    // 6. Chapter-wise Drawing (ALL_CHAPTERS): Studio & Tools BELOW all 7 Chapters + SYLLABUS (auth-gated)
    const curScreen = window.STATE?.screen;
    if (curScreen === 'ALL_CHAPTERS' && authed) {
      const appView = document.getElementById('appView');
      const host = appView?.querySelector('.mob-body') || appView;
      if (host && !document.getElementById('egd-relocated-studio-tools-card')) {
        const card = document.createElement('div');
        card.id = 'egd-relocated-studio-tools-card';
        card.style.cssText =
          'margin-top:12px;padding:14px;border-radius:14px;border:1px solid #93C5FD;background:linear-gradient(135deg,#EFF6FF,#ECFDF5);display:flex;align-items:center;justify-content:space-between;gap:10px;cursor:pointer;';
        card.innerHTML = `
          <div style="display:flex;align-items:center;gap:12px;">
            <span style="font-size:26px;">🛠️</span>
            <div>
              <div style="font-size:14.5px;font-weight:900;color:#0B3EA8;">Studio &amp; Tools</div>
              <div style="font-size:12px;color:#334155;font-weight:600;">A2 Sheet Builder • Exam Night Blueprint • 4-in-1 Calculators • Viva Flashcards</div>
            </div>
          </div>
          <span style="font-size:18px;font-weight:900;color:#0B3EA8;">›</span>
        `;
        card.onclick = () => window.EGD_EXAM_TOOLS?.open();
        host.appendChild(card);
      }
    }

    // 7. Chapter 6 (Orthographic Projection) & Chapter 7 (AutoCAD) -> PRO-ONLY Module Cards
    if (curScreen === 'CHAPTER_DETAIL') {
      const chId = Number(window.STATE?.selectedChapterId || 0);
      const appView = document.getElementById('appView');
      const host = appView?.querySelector('.mob-body') || appView;
      if (chId === 6 && host && !document.getElementById('egd-ch6-ortho-pro-card')) {
        const card = document.createElement('div');
        card.id = 'egd-ch6-ortho-pro-card';
        card.style.cssText =
          'margin:10px 0;padding:14px;border-radius:14px;border:1.5px solid #2563EB;background:linear-gradient(135deg,#0B3EA8,#1D4ED8);color:#FFFFFF;display:flex;align-items:center;justify-content:space-between;gap:10px;cursor:pointer;box-shadow:0 8px 20px rgba(11,62,168,0.22);';
        card.innerHTML = `
          <div style="display:flex;align-items:center;gap:12px;">
            <span style="font-size:26px;">📐</span>
            <div>
              <div style="font-size:14.5px;font-weight:900;">Interactive Orthographic Drawing <span style="background:#F59E0B;color:#0F172A;padding:2px 7px;border-radius:999px;font-size:10px;margin-left:4px;">PRO</span></div>
              <div style="font-size:11.5px;color:#DBEAFE;font-weight:600;">6 Views • 1st &amp; 3rd Angle • Line-by-Line Construction • 3D Model</div>
            </div>
          </div>
          <span style="font-size:20px;font-weight:900;">›</span>
        `;
        card.onclick = () => openProModuleSafely('ORTHO');
        host.prepend(card);
      }
      if (chId === 7 && host && !document.getElementById('egd-ch7-autocad-pro-card')) {
        const card = document.createElement('div');
        card.id = 'egd-ch7-autocad-pro-card';
        card.style.cssText =
          'margin:10px 0;padding:14px;border-radius:14px;border:1.5px solid #3B82F6;background:linear-gradient(135deg,#0F172A,#1E293B);color:#F8FAFC;display:flex;align-items:center;justify-content:space-between;gap:10px;cursor:pointer;box-shadow:0 8px 20px rgba(15,23,42,0.32);';
        card.innerHTML = `
          <div style="display:flex;align-items:center;gap:12px;">
            <span style="font-size:26px;">🖥️</span>
            <div>
              <div style="font-size:14.5px;font-weight:900;">AutoCAD Studio Pro <span style="background:#F59E0B;color:#0F172A;padding:2px 7px;border-radius:999px;font-size:10px;margin-left:4px;">PRO</span></div>
              <div style="font-size:11.5px;color:#93C5FD;font-weight:600;">Full 2D Drafting • 3D Solid CSG • Command Bar • DXF &amp; 1:1 Vector PDF</div>
            </div>
          </div>
          <span style="font-size:20px;font-weight:900;">›</span>
        `;
        card.onclick = () => openProModuleSafely('AUTOCAD');
        host.prepend(card);
      }
    }

    // 8. My Profile -> Payment Receipts (Student App)
    if (curScreen === 'SETTINGS' && authed) {
      const appView = document.getElementById('appView');
      const listHost = appView?.querySelector('.mob-body') || appView;
      if (listHost && !document.getElementById('egd-profile-payment-receipts-row')) {
        const row = document.createElement('div');
        row.id = 'egd-profile-payment-receipts-row';
        row.className = 'mob-list-row';
        row.style.cssText =
          'display:flex;align-items:center;justify-content:space-between;padding:13px 14px;margin:8px 0;border-radius:12px;border:1px solid #BFDBFE;background:#EFF6FF;color:#0B3EA8;font-weight:800;cursor:pointer;';
        row.innerHTML = '<span>🧾 Payment Receipts</span><span>›</span>';
        row.onclick = openStudentPaymentReceiptsModal;
        listHost.prepend(row);
      }
    }

    // 9. Developer App ONLY: Developer Dashboard -> Pro Code Generator + hide Manage Premium shortcut (never deletes records)
    if (isDeveloperApp() && authed) {
      document.querySelectorAll('button, .mob-list-row, a').forEach((el) => {
        const txt = (el.textContent || '').trim().toLowerCase();
        if (txt.includes('manage premium')) {
          el.style.display = 'none';
        }
      });
    }
  }

  window.EGD_MASTER_V460 = {
    version: '4.6.0',
    REFUND_POLICY_VERSION,
    REFUND_POLICY_TEXT,
    openOrthographicPro: () => openProModuleSafely('ORTHO'),
    openAutoCadStudioPro: () => openProModuleSafely('AUTOCAD'),
    openPaymentReceipts: openStudentPaymentReceiptsModal,
    openProCodeEntryWithPolicy,
    startRazorpayProCheckout,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', syncNavigationAndModules);
  } else {
    syncNavigationAndModules();
  }
  setInterval(syncNavigationAndModules, 700);
})();
