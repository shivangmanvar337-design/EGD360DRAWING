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
        window.AndroidAdminProBridge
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

  async function getAuthIdToken(forceRefresh = false) {
    try {
      if (window.EgdReceiptBridge && typeof window.EgdReceiptBridge.getFreshIdToken === 'function') {
        const nt = String(window.EgdReceiptBridge.getFreshIdToken() || '').trim();
        if (nt && nt.split('.').length === 3) return nt;
      }
    } catch (_) {}

    try {
      const auth = window.firebase?.auth?.();
      if (auth) {
        let u = auth.currentUser;
        if (!u && typeof auth.onAuthStateChanged === 'function') {
          u = await new Promise((resolve) => {
            let done = false;
            const timer = setTimeout(() => { if (!done) { done = true; resolve(auth.currentUser || null); } }, 1800);
            const unsub = auth.onAuthStateChanged((user) => {
              if (!done) { done = true; clearTimeout(timer); try { unsub(); } catch (_) {} resolve(user || null); }
            });
          });
        }
        if (u && typeof u.getIdToken === 'function') {
          const tok = await u.getIdToken(forceRefresh);
          if (tok) {
            try { localStorage.setItem('egd_fb_id_token', tok); } catch (_) {}
            return tok;
          }
        }
      }
    } catch (_) {}
    try {
      if (window.STATE?.user?.idToken) return String(window.STATE.user.idToken);
      const saved = localStorage.getItem('egd_fb_id_token') || '';
      if (saved && saved.split('.').length === 3) return saved;
    } catch (_) {}
    return '';
  }

  async function checkServerProStatus() {
    if (isDeveloperApp()) return { ok: true, isPro: true, isAdmin: true };
    if (!isAuthenticated()) return { ok: false, isPro: false, unauthenticated: true };
    try {
      const idToken = await getAuthIdToken();
      if (!idToken) return { ok: false, isPro: Boolean(window.__egdStudentIsProActive) };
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
      const json = await resp.json().catch(() => ({}));
      const active = Boolean(resp.ok && (json.allowed || json.isPro));
      window.__egdStudentIsProActive = active;
      return { ok: resp.ok, isPro: active, detail: json };
    } catch (_) {
      return { ok: false, isPro: false };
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

  async function verifyRazorpayPaymentOnBackend(tok, orderId, paymentId, signature) {
    console.log('[RZP_FLOW] 9. Payment success received -> starting backend verification');
    showStyledModal({ title: '🔐 Verifying Payment...', bodyHtml: '<p style="margin:0;">Verifying Razorpay signature &amp; captured status...</p>' });
    try {
      const vResp = await fetch(`${WORKER_BASE}/api/verify-payment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
        body: JSON.stringify({
          razorpay_order_id: orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: signature,
        }),
      });
      const vData = await vResp.json().catch(() => ({}));
      if (!vResp.ok || !vData.ok || !vData.verified) {
        throw new Error(vData.error || `Verification failed (HTTP ${vResp.status}).`);
      }
      console.log('[RZP_FLOW] 10. Backend verification completed -> Pro active');
      showStyledModal({
        title: '🎉 EGD Pro Activated!',
        bodyHtml: `<div style="padding:12px;border-radius:12px;background:#ECFDF5;border:1px solid #6EE7B7;color:#065F46;font-weight:800;">Payment verified! Your Pro access is active for 180 days.</div>
          <p style="margin:8px 0 0;font-size:12.5px;color:#475569;">Payment ID: <strong>${esc(vData.paymentId)}</strong><br>Your official PDF payment receipt has been sent to your registered email.</p>`,
        primaryLabel: '🧾 View Receipt',
        onPrimary: () => openStudentPaymentReceiptsModal(),
      });
    } catch (vErr) {
      showStyledModal({
        title: '⚠️ Verification Failed',
        bodyHtml: `<p style="margin:0;color:#B91C1C;font-weight:700;">${esc(vErr?.message || 'Could not verify payment.')}</p>`,
      });
    } finally {
      rzpCheckoutBusy = false;
    }
  }

  function ensureRazorpaySdkLoaded() {
    return new Promise((resolve, reject) => {
      if (window.Razorpay) { resolve(window.Razorpay); return; }
      const existingScript = document.querySelector('script[src*="checkout.razorpay.com/v1/checkout.js"]');
      if (existingScript) {
        existingScript.addEventListener('load', () => window.Razorpay ? resolve(window.Razorpay) : reject(new Error('Razorpay SDK unavailable.')));
        existingScript.addEventListener('error', () => reject(new Error('Failed to load Razorpay Checkout script.')));
        setTimeout(() => window.Razorpay && resolve(window.Razorpay), 1200);
        return;
      }
      const sc = document.createElement('script');
      sc.src = 'https://checkout.razorpay.com/v1/checkout.js';
      sc.async = true;
      sc.onload = () => window.Razorpay ? resolve(window.Razorpay) : reject(new Error('Razorpay SDK unavailable.'));
      sc.onerror = () => reject(new Error('Failed to load Razorpay Checkout script. Check internet connection.'));
      document.head.appendChild(sc);
    });
  }

  async function startRazorpayProCheckout() {
    if (rzpCheckoutBusy) return;
    rzpCheckoutBusy = true;
    console.log('[RZP_FLOW] 1. BUY PRO (₹20) button clicked');
    try {
      const tok = await getAuthToken();
      if (!tok) {
        rzpCheckoutBusy = false;
        showStyledModal({ title: 'Sign In Required', bodyHtml: '<p>Please sign in to your EGD Drafting Studio account before purchasing Pro (₹20).</p>' });
        return;
      }
      console.log('[RZP_FLOW] 2. Firebase authentication verified');
      showStyledModal({ title: '💳 Preparing Razorpay Checkout...', bodyHtml: '<p style="margin:0;">Creating secure ₹20 INR order...</p>', secondaryLabel: 'Cancel' });

      const userObj = (window.STATE && window.STATE.user) || {};
      console.log('[RZP_FLOW] 3. Create-order request started');
      const orderResp = await fetch(`${WORKER_BASE}/api/create-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
        body: JSON.stringify({ planId: 'egd_pro_180d', studentName: userObj.name || userObj.displayName || 'Student' }),
      });
      const orderData = await orderResp.json().catch(() => ({}));
      console.log('[RZP_FLOW] 4. Create-order response received', orderResp.status);
      if (!orderResp.ok || !orderData.ok || !orderData.order_id || !orderData.key_id) {
        throw new Error(orderData.error || `Order creation failed (HTTP ${orderResp.status}).`);
      }
      console.log('[RZP_FLOW] 5. Valid Razorpay order ID received:', orderData.order_id);

      const existing = document.getElementById('egd-v460-modal');
      if (existing) existing.remove();

      // ANDROID APP: Use Official Razorpay Android SDK via MainActivity bridge (never web checkout.js inside file:// WebView)
      if (window.AndroidRazorpayBridge && typeof window.AndroidRazorpayBridge.startCheckout === 'function') {
        console.log('[RZP_FLOW] 6-8. Launching Official Razorpay Android SDK');
        window.__onNativeRazorpaySuccess = (orderId, paymentId, signature) => {
          verifyRazorpayPaymentOnBackend(tok, orderId || orderData.order_id, paymentId, signature);
        };
        window.__onNativeRazorpayError = (code, desc) => {
          rzpCheckoutBusy = false;
          console.log('[RZP_FLOW] 9. Native Razorpay payment error/cancelled:', code);
          showStyledModal({
            title: code === 0 ? 'Payment Cancelled' : '❌ Payment Failed',
            bodyHtml: `<p style="margin:0;color:#B91C1C;font-weight:700;">${esc(desc || 'Payment was not completed. No Pro access was granted.')}</p>`,
            primaryLabel: 'Retry ₹20 Payment',
            onPrimary: () => startRazorpayProCheckout(),
          });
        };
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

      // WEBSITE (Chrome / Mobile / Desktop Browser): Use Official Razorpay Standard Web Checkout
      await ensureRazorpaySdkLoaded();
      console.log('[RZP_FLOW] 6. Razorpay checkout.js loaded');
      const rzp = new window.Razorpay({
        key: orderData.key_id,
        amount: Number(orderData.amount || 2000),
        currency: orderData.currency || 'INR',
        name: 'EGD DRAFTING STUDIO',
        description: 'EGD Drafting Studio PRO Version',
        order_id: orderData.order_id,
        prefill: { name: userObj.name || userObj.displayName || '', email: userObj.email || '' },
        theme: { color: '#0B3EA8' },
        modal: {
          ondismiss: function () {
            rzpCheckoutBusy = false;
            console.log('[RZP_FLOW] 9. Checkout modal dismissed by user');
            showStyledModal({
              title: 'Payment Cancelled',
              bodyHtml: '<p style="margin:0;">You closed Razorpay Checkout before completing payment. No money was charged.</p>',
              primaryLabel: 'Retry ₹20 Payment',
              onPrimary: () => startRazorpayProCheckout(),
            });
          },
        },
        handler: function (response) {
          verifyRazorpayPaymentOnBackend(tok, response.razorpay_order_id, response.razorpay_payment_id, response.razorpay_signature);
        },
      });
      console.log('[RZP_FLOW] 7. Razorpay instance initialized');
      rzp.on('payment.failed', function (resp) {
        rzpCheckoutBusy = false;
        const desc = (resp && resp.error && resp.error.description) || 'Payment failed. Please try again.';
        console.log('[RZP_FLOW] 9. Payment failed event received');
        showStyledModal({
          title: '❌ Payment Failed',
          bodyHtml: `<p style="margin:0;color:#B91C1C;font-weight:700;">${esc(desc)}</p>`,
          primaryLabel: 'Retry ₹20 Payment',
          onPrimary: () => startRazorpayProCheckout(),
        });
      });
      rzp.open();
      console.log('[RZP_FLOW] 8. Razorpay checkout modal opened');
    } catch (err) {
      rzpCheckoutBusy = false;
      console.error('[RZP_FLOW] Error:', err);
      showStyledModal({
        title: '❌ Checkout Error',
        bodyHtml: `<p style="margin:0;color:#B91C1C;font-weight:700;">${esc(err?.message || 'Unable to open Razorpay Checkout.')}</p>`,
        primaryLabel: 'Retry',
        onPrimary: () => startRazorpayProCheckout(),
      });
    }
  }
  async function openProCodeEntryWithPolicy() {
    const st = await checkServerProStatus();
    if (st.isPro) {
      showStyledModal({
        title: '👑 Pro Version Active',
        bodyHtml: `<div style="padding:12px;border-radius:12px;background:#ECFDF5;border:1px solid #6EE7B7;color:#065F46;font-weight:800;">Your EGD Drafting Studio Pro is already active${st.proExpiry ? ' until ' + String(st.proExpiry).slice(0, 10) : ''}.</div>
          <p style="margin:8px 0 0;font-size:12.5px;color:#475569;">Your Pro subscription is already active. View or download your official payment receipt anytime.</p>`,
        primaryLabel: '🧾 Payment Receipts',
        onPrimary: () => openStudentPaymentReceiptsModal(),
      });
      return;
    }
    showStyledModal({
      title: '👑 EGD Drafting Studio Pro — ₹20',
      bodyHtml: `
        <p style="margin:0 0 10px;font-weight:700;">Unlock Interactive Orthographic Projection &amp; AutoCAD Studio Pro.</p>
        <div style="background:#FFFBEB;border:1px solid #FDE68A;border-radius:10px;padding:10px;font-size:12px;color:#92400E;margin-bottom:10px;">
          ${REFUND_POLICY_TEXT}
        </div>
        <label style="display:flex;align-items:flex-start;gap:8px;font-size:12px;font-weight:700;color:#0F172A;cursor:pointer;">
          <div style="background:#FEF2F2;border:1px solid #FECACA;border-radius:10px;padding:10px;font-size:12px;font-weight:700;color:#991B1B;margin-bottom:10px;">⚠️ Please log in on only one device. Using another device will temporarily block your account, and two blocks will result in permanent suspension.</div><input id="egdPolicyAcceptChk" type="checkbox" style="margin-top:2px;width:16px;height:16px;accent-color:#0B3EA8;" />
          <span>I understand the multi-device login rules and agree to the Terms and Conditions.</span>
        </label>
      `,
      primaryLabel: '💳 Pay ₹20 & Unlock Pro (Razorpay)',
      onPrimary: () => {
        try {
          localStorage.setItem('egd_refund_policy_version', REFUND_POLICY_VERSION);
          localStorage.setItem('egd_refund_policy_accepted_at', String(Date.now()));
          localStorage.setItem('egd_multidevice_terms_accepted', '1');
        } catch (_) {}
        startRazorpayProCheckout();
      },
    });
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
