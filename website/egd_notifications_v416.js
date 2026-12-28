/* ============================================================================
 * EGD DRAFTING STUDIO — UNIFIED REAL-TIME NOTIFICATION SYSTEM (v416)
 * Shared across BOTH Website (https://egd360drawing.web.app) & Android APK (com.egd.app)
 * - Real-time All Notifications Center (History, Read/Unread, Mark All as Read)
 * - Unread Count Badge on Bell Icon (preserves existing UI)
 * - Click-to-Navigate to exact Chapter / Folder / PYQ / Syllabus / Content
 * - Website Firebase Cloud Messaging (Web Push) with VAPID Key + Token Refresh
 * - Graceful permission-denied handling on both Browser & Android
 * - Developer Dashboard: Published History, Delivery Status & Failed Delivery Logs
 * - STRICTLY ZERO scheduled / cron / daily / weekly notifications
 * ============================================================================ */
(function initEgdNotificationsV416() {
  if (window.__egdNotificationsV416Loaded) return;
  window.__egdNotificationsV416Loaded = true;

  const WORKER_BASE = 'https://egd-pro-fcm-backend.shivangmanvar337.workers.dev';
  const POLL_INTERVAL_MS = 25000;

  let notifState = {
    items: [],
    unreadCount: 0,
    loading: false,
    modalOpen: false,
    filter: 'all',
    webPushRegistered: false
  };

  function isAndroidApp() {
    try {
      return Boolean(
        window.AndroidGoogleAuthBridge ||
        window.AndroidEmailMfaAuthBridge ||
        window.AndroidNativeBridge ||
        window.AndroidGoogleAuth ||
        /EGD360App|wv\)/i.test(navigator.userAgent || '') ||
        (location && location.protocol === 'file:')
      );
    } catch (_) { return false; }
  }

  function esc(v) {
    return String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatIstDateTime(iso) {
    if (!iso) return 'Just now';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    try {
      return new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      }).format(d) + ' IST';
    } catch (_) {
      return d.toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
    }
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
        const t = await firebase.auth().currentUser.getIdToken(false);
        if (t) return t;
      }
    } catch (_) {}
    return (
      (window.STATE && window.STATE.user && window.STATE.user.idToken) ||
      localStorage.getItem('egd_id_token') ||
      localStorage.getItem('egd_fb_id_token') ||
      ''
    );
  }

  async function apiReq(path, method = 'GET', body = null) {
    const token = await getAuthToken();
    if (!token) return { ok: false, status: 401, data: { error: 'Not authenticated' } };
    const init = {
      method,
      headers: {
        Authorization: 'Bearer ' + token,
        ...(body ? { 'Content-Type': 'application/json' } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    };
    const r = await fetch(`${WORKER_BASE}${path}`, init);
    const data = await r.json().catch(() => ({}));
    return { ok: r.ok && data.ok !== false, status: r.status, data };
  }

  function updateBadgeDom() {
    const count = Math.max(0, Number(notifState.unreadCount || 0));
    const bellBtns = Array.from(document.querySelectorAll('button, .photo-top-icon-btn')).filter((el) => {
      const txt = (el.textContent || '').trim();
      const title = (el.getAttribute('title') || '').toLowerCase();
      return txt.includes('🔔') || title.includes('notification');
    });

    bellBtns.forEach((btn, idx) => {
      if (getComputedStyle(btn).position === 'static') btn.style.position = 'relative';
      let b = btn.querySelector('.egd-notif-badge');
      if (!b) {
        b = document.createElement('span');
        b.className = 'egd-notif-badge';
        if (idx === 0) b.id = 'egdNotifUnreadBadge';
        b.style.cssText = 'position:absolute;top:-4px;right:-4px;min-width:17px;height:17px;padding:0 4px;border-radius:99px;background:#DC2626;color:#FFFFFF;font-size:10px;font-weight:900;display:none;align-items:center;justify-content:center;line-height:1;box-shadow:0 2px 6px rgba(220,38,38,0.45);pointer-events:none;';
        btn.appendChild(b);
      }
      if (count > 0) {
        b.textContent = count > 99 ? '99+' : String(count);
        b.style.display = 'inline-flex';
      } else {
        b.style.display = 'none';
      }
    });
  }

  function decodeJwtUid(token) {
    try {
      const parts = String(token || '').split('.');
      if (parts.length < 2) return '';
      const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
      return String(payload.user_id || payload.sub || '').trim();
    } catch (_) {
      return '';
    }
  }

  function getCurrentUserUid(fallbackToken = '') {
    try {
      if (window.firebase && firebase.auth && firebase.auth().currentUser && firebase.auth().currentUser.uid) {
        return String(firebase.auth().currentUser.uid).trim();
      }
    } catch (_) {}
    try {
      const stUid = String((window.STATE && window.STATE.user && window.STATE.user.uid) || '').trim();
      if (stUid) return stUid;
      const lsUid = String(localStorage.getItem('egd_user_uid') || '').trim();
      if (lsUid) return lsUid;
      return decodeJwtUid(
        fallbackToken ||
        (window.STATE && window.STATE.user && window.STATE.user.idToken) ||
        localStorage.getItem('egd_id_token') ||
        localStorage.getItem('egd_fb_id_token') ||
        ''
      );
    } catch (_) {
      return '';
    }
  }

  function isNotificationForCurrentUser(item, currentUid) {
    if (!item || typeof item !== 'object') return false;
    const aud = String(item.targetAudience || item.recipientType || '').trim().toLowerCase();
    const tUid = String(item.targetUid || '').trim();
    const isIndividual = aud === 'individual' || aud === 'user' || aud === 'single' || aud === 'selected' || aud === 'selected_users';
    if (isIndividual) {
      return Boolean(currentUid) && tUid === currentUid;
    }
    if (tUid && tUid.toLowerCase() !== 'all') {
      return Boolean(currentUid) && tUid === currentUid;
    }
    return true;
  }

  async function refreshNotifications(silent = true) {
    if (notifState.loading) return notifState;
    notifState.loading = true;
    try {
      const res = await apiReq('/api/notifications', 'GET');
      if (res.ok && Array.isArray(res.data.items)) {
        const currentUid = getCurrentUserUid();
        const filtered = res.data.items.filter((i) => isNotificationForCurrentUser(i, currentUid));
        notifState.items = filtered;
        notifState.unreadCount = filtered.filter((i) => !i.read).length;
        updateBadgeDom();
        if (notifState.modalOpen) renderNotificationModalBody();
      }
    } catch (_) {
      if (!silent && typeof window.showToast === 'function') {
        window.showToast('Unable to refresh notifications right now.');
      }
    } finally {
      notifState.loading = false;
    }
    return notifState;
  }

  async function setNotificationReadState(notificationId, isRead) {
    if (!notificationId) return;
    const target = notifState.items.find((x) => x.notificationId === notificationId);
    if (target) {
      target.read = Boolean(isRead);
      notifState.unreadCount = notifState.items.filter((x) => !x.read).length;
      updateBadgeDom();
      if (notifState.modalOpen) renderNotificationModalBody();
    }
    await apiReq(isRead ? '/api/notifications/read' : '/api/notifications/unread', 'POST', { notificationId }).catch(() => {});
  }

  async function markAllNotificationsRead() {
    notifState.items.forEach((x) => { x.read = true; });
    notifState.unreadCount = 0;
    updateBadgeDom();
    if (notifState.modalOpen) renderNotificationModalBody();
    const res = await apiReq('/api/notifications/mark-all-read', 'POST', {});
    if (res.ok && typeof window.showToast === 'function') {
      window.showToast('All notifications marked as read.');
    }
  }

  function navigateToNotificationTarget(item) {
    closeNotificationModal();
    if (!item) return;
    if (!item.read) setNotificationReadState(item.notificationId, true);

    const chId = String(item.targetChapterId || '').trim();
    const folder = String(item.targetFolder || '').trim();
    const folderId = String(item.folderId || '').trim();
    const url = String(item.apkDownloadUrl || item.targetUrl || item.deepLink || '').trim();

    function launchExternalLink(linkUrl) {
      const target = String(linkUrl || '').trim();
      if (!/^https?:\/\//i.test(target)) return false;
      try {
        if (window.AndroidFileBridge && typeof window.AndroidFileBridge.openExternalUrl === 'function') {
          window.AndroidFileBridge.openExternalUrl(target);
          return true;
        }
      } catch (_) {}
      try {
        const opened = window.open(target, '_blank', 'noopener');
        if (!opened) window.location.href = target;
      } catch (_) {
        window.location.href = target;
      }
      return true;
    }

    // 1. App Update OR ANY external link -> open automatically on tap!
    const isAppUpdateItem = chId === 'APP_UPDATE' || folder === 'APP_UPDATE' || /app.?update/i.test(String(item.type || item.category || ''));
    const isExternalCustomUrl = Boolean(url && /^https?:\/\//i.test(url) && (!url.startsWith('https://egd360drawing.web.app') || /\.apk(\?|$)|\/releases\/download\//i.test(url)));
    if (isAppUpdateItem || isExternalCustomUrl) {
      const targetLink = (url && /^https?:\/\//i.test(url)) ? url : 'https://github.com/shivangmanvar337-design/EGD360DRAWING/releases/download/v4.2.5/EGD-PRO-RELEASE.apk';
      launchExternalLink(targetLink);
      return;
    }

    // 2. Custom folder deep-link
    if (folderId && typeof window.openCustomFirebaseFolder === 'function') {
      return window.openCustomFirebaseFolder(folderId);
    }

    // 3. Syllabus deep-link
    if (chId === '8' || /syllabus/i.test(folder) || /screen=syllabus/i.test(url)) {
      if (typeof window.openSyllabusFolder === 'function') return window.openSyllabusFolder();
      if (typeof window.openSyllabus === 'function') return window.openSyllabus();
      if (typeof window.openChapter === 'function') return window.openChapter(8);
    }

    // 4. Chapter + specific built-in folder deep-link
    if (chId && /^\d+$/.test(chId)) {
      const num = parseInt(chId, 10);
      const openCh = typeof window.openChapterDetail === 'function' ? window.openChapterDetail : window.openChapter;
      if (typeof openCh === 'function') {
        openCh(num);
        if (folder) {
          setTimeout(() => {
            try {
              const fUp = folder.toUpperCase();
              if (fUp === 'THEORY' && typeof window.openChapterTheory === 'function') window.openChapterTheory(num);
              else if (fUp === 'PYQ' && typeof window.openChapterPyqBank === 'function') window.openChapterPyqBank(num);
              else if (fUp === 'QUESTIONS' && typeof window.openQuestionList === 'function') window.openQuestionList(num, 'QUESTIONS');
              else if (typeof window.openQuestionList === 'function') window.openQuestionList(num, folder);
              else if (typeof window.openChapterFolder === 'function') window.openChapterFolder(num, folder);
            } catch (_) {}
          }, 280);
        }
        return;
      }
    }
    if (url && url.startsWith('https://egd360drawing.web.app')) {
      try {
        const parsed = new URL(url);
        const qCh = parsed.searchParams.get('chapter');
        if (qCh && typeof window.openChapter === 'function') {
          window.openChapter(parseInt(qCh, 10));
          return;
        }
      } catch (_) {}
    }
    if (typeof window.navigateHome === 'function') window.navigateHome();
  }

  function closeNotificationModal() {
    notifState.modalOpen = false;
    const el = document.getElementById('egdAllNotificationsModal');
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }

  function renderWebPushBannerHtml() {
    if (isAndroidApp()) return '';
    if (typeof Notification === 'undefined') return '';
    if (Notification.permission === 'granted') {
      return '<div style="background:#ECFDF5;border:1px solid #A7F3D0;border-radius:10px;padding:8px 10px;font-size:11.5px;color:#065F46;margin-bottom:10px;">🔔 Browser Push Notifications are <b>enabled</b> on this device.</div>';
    }
    if (Notification.permission === 'denied') {
      return '<div style="background:#FEF2F2;border:1px solid #FECACA;border-radius:10px;padding:8px 10px;font-size:11.5px;color:#991B1B;margin-bottom:10px;">🔕 Browser notifications are blocked in your browser settings. In-app notifications remain active here.</div>';
    }
    return '<div style="background:#EFF6FF;border:1px solid #BFDBFE;border-radius:10px;padding:9px 11px;display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;"><span style="font-size:11.5px;color:#1E3A8A;font-weight:700;">Enable real-time browser push alerts for new chapters, PYQs &amp; PDFs.</span><button type="button" id="egdEnableWebPushBtn" style="padding:6px 10px;border-radius:8px;border:none;background:#1D4ED8;color:#FFFFFF;font-size:11.5px;font-weight:800;cursor:pointer;white-space:nowrap;">Enable Push</button></div>';
  }

  function renderNotificationModalBody() {
    const bodyEl = document.getElementById('egdNotifModalList');
    const countEl = document.getElementById('egdNotifModalUnreadPill');
    if (!bodyEl) return;
    if (countEl) countEl.textContent = `${notifState.unreadCount} Unread`;

    const list = notifState.filter === 'unread'
      ? notifState.items.filter((i) => !i.read)
      : notifState.items;

    if (!list.length) {
      bodyEl.innerHTML = renderWebPushBannerHtml() +
        `<div style="text-align:center;padding:28px 14px;color:#64748B;font-size:13px;">${notifState.filter === 'unread' ? 'You have no unread notifications.' : 'No notifications published yet.'}</div>`;
      bindWebPushBtn();
      return;
    }

    bodyEl.innerHTML = renderWebPushBannerHtml() + list.map((item) => `
      <div class="egd-notif-card" data-nid="${esc(item.notificationId)}" style="border:1.5px solid ${item.read ? '#E2E8F0' : '#3B82F6'};background:${item.read ? '#FFFFFF' : '#EFF6FF'};border-radius:12px;padding:11px 12px;margin-bottom:9px;cursor:pointer;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
          <div style="font-weight:900;font-size:13px;color:#0F172A;">${item.read ? '' : '🔵 '}${esc(item.title)}</div>
          <span style="font-size:10px;padding:2px 7px;border-radius:99px;font-weight:800;background:${item.read ? '#F1F5F9' : '#DBEAFE'};color:${item.read ? '#64748B' : '#1E40AF'};white-space:nowrap;">${item.read ? 'Read' : 'Unread'}</span>
        </div>
        <div style="font-size:12.5px;color:#334155;margin-top:4px;line-height:1.45;">${esc(item.message)}</div>
        ${item.imageUrl ? `<div style="margin-top:8px;"><img src="${esc(item.imageUrl)}" alt="Notification photo" loading="lazy" style="width:100%;max-height:210px;object-fit:cover;border-radius:10px;border:1px solid #E2E8F0;background:#F8FAFC;" /></div>` : ''}
        ${(item.targetUrl && /^https?:\/\//i.test(item.targetUrl) && (!item.targetUrl.startsWith('https://egd360drawing.web.app') || /\.apk(\?|$)|\/releases\/download\//i.test(item.targetUrl))) ? `<div style="margin-top:7px;display:inline-flex;align-items:center;gap:5px;padding:4px 9px;border-radius:99px;background:#DCFCE7;color:#166534;font-size:11px;font-weight:800;">🔗 Tap to open link</div>` : ''}
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-top:7px;font-size:11px;color:#64748B;">
          <span>🕒 ${esc(formatIstDateTime(item.createdAt))} • ${esc(item.category || 'Update')}</span>
          <button type="button" class="egd-notif-toggle-read" data-nid="${esc(item.notificationId)}" data-next-read="${item.read ? '0' : '1'}" style="padding:3px 8px;border-radius:7px;border:1px solid #CBD5E1;background:#FFFFFF;color:#1E293B;font-size:10.5px;font-weight:700;cursor:pointer;">${item.read ? 'Mark Unread' : 'Mark Read'}</button>
        </div>
      </div>
    `).join('');

    bindWebPushBtn();

    bodyEl.querySelectorAll('.egd-notif-toggle-read').forEach((btn) => {
      btn.onclick = (ev) => {
        ev.stopPropagation();
        setNotificationReadState(btn.dataset.nid, btn.dataset.nextRead === '1');
      };
    });
    bodyEl.querySelectorAll('.egd-notif-card').forEach((card) => {
      card.onclick = () => {
        const found = notifState.items.find((x) => x.notificationId === card.dataset.nid);
        navigateToNotificationTarget(found);
      };
    });
  }

  function openAllNotificationsScreen() {
    closeNotificationModal();
    notifState.modalOpen = true;

    const overlay = document.createElement('div');
    overlay.id = 'egdAllNotificationsModal';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483500;background:rgba(15,23,42,0.55);display:flex;align-items:center;justify-content:center;padding:12px;font-family:system-ui,-apple-system,sans-serif;';
    overlay.innerHTML = `
      <div style="background:#F8FAFC;width:min(96vw,540px);max-height:88vh;border-radius:16px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 20px 45px rgba(15,23,42,0.3);">
        <div style="background:linear-gradient(135deg,#0B3D91,#1D4ED8);color:#FFFFFF;padding:13px 15px;display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <div>
            <div style="font-size:15px;font-weight:900;">🔔 All Notifications</div>
            <div id="egdNotifModalUnreadPill" style="font-size:11px;opacity:0.9;">${notifState.unreadCount} Unread</div>
          </div>
          <div style="display:flex;gap:6px;align-items:center;">
            <button type="button" id="egdMarkAllReadBtn" style="padding:6px 10px;border-radius:8px;border:none;background:rgba(255,255,255,0.2);color:#FFFFFF;font-size:11.5px;font-weight:800;cursor:pointer;">Mark All Read</button>
            <button type="button" id="egdCloseNotifBtn" style="width:30px;height:30px;border-radius:8px;border:none;background:rgba(255,255,255,0.2);color:#FFFFFF;font-size:17px;font-weight:900;cursor:pointer;">&times;</button>
          </div>
        </div>
        <div style="display:flex;gap:6px;padding:9px 13px;background:#FFFFFF;border-bottom:1px solid #E2E8F0;">
          <button type="button" id="egdNotifTabAll" style="padding:5px 12px;border-radius:99px;font-size:11.5px;font-weight:800;cursor:pointer;border:1px solid #1D4ED8;background:#1D4ED8;color:#FFFFFF;">All</button>
          <button type="button" id="egdNotifTabUnread" style="padding:5px 12px;border-radius:99px;font-size:11.5px;font-weight:800;cursor:pointer;border:1px solid #CBD5E1;background:#FFFFFF;color:#334155;">Unread</button>
          <button type="button" id="egdNotifRefreshBtn" style="margin-left:auto;padding:5px 10px;border-radius:99px;font-size:11px;font-weight:700;cursor:pointer;border:1px solid #CBD5E1;background:#F8FAFC;color:#334155;">🔄 Refresh</button>
        </div>
        <div id="egdNotifModalList" style="padding:12px;overflow-y:auto;flex:1;">Loading notifications...</div>
      </div>
    `;
    document.body.appendChild(overlay);

    overlay.onclick = (e) => { if (e.target === overlay) closeNotificationModal(); };
    document.getElementById('egdCloseNotifBtn').onclick = closeNotificationModal;
    document.getElementById('egdMarkAllReadBtn').onclick = markAllNotificationsRead;
    document.getElementById('egdNotifRefreshBtn').onclick = () => refreshNotifications(false);

    const tAll = document.getElementById('egdNotifTabAll');
    const tUnr = document.getElementById('egdNotifTabUnread');
    const syncTabs = () => {
      tAll.style.background = notifState.filter === 'all' ? '#1D4ED8' : '#FFFFFF';
      tAll.style.color = notifState.filter === 'all' ? '#FFFFFF' : '#334155';
      tUnr.style.background = notifState.filter === 'unread' ? '#1D4ED8' : '#FFFFFF';
      tUnr.style.color = notifState.filter === 'unread' ? '#FFFFFF' : '#334155';
      renderNotificationModalBody();
    };
    tAll.onclick = () => { notifState.filter = 'all'; syncTabs(); };
    tUnr.onclick = () => { notifState.filter = 'unread'; syncTabs(); };

    renderNotificationModalBody();
    refreshNotifications(true);
  }

  async function registerWebsiteWebPush(interactive = false) {
    if (isAndroidApp()) return { ok: false, reason: 'android_native_handles_fcm' };
    if (typeof Notification === 'undefined' || !('serviceWorker' in navigator)) {
      return { ok: false, reason: 'unsupported_browser' };
    }
    try {
      let perm = Notification.permission;
      if (perm === 'default' && interactive) perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        if (interactive && typeof window.showToast === 'function') {
          window.showToast('Browser notification permission denied. In-app notifications still work.');
        }
        if (notifState.modalOpen) renderNotificationModalBody();
        return { ok: false, reason: 'permission_' + perm };
      }

      const swReg = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
      const vapidKey = window.EGD_FIREBASE_VAPID_KEY || (window.EGD_FIREBASE_CONFIG && window.EGD_FIREBASE_CONFIG.vapidKey) || '';
      if (!vapidKey || !(window.firebase && firebase.messaging)) {
        if (interactive && typeof window.showToast === 'function') {
          window.showToast('Web Push VAPID key not configured yet. In-app notifications remain active.');
        }
        return { ok: false, reason: 'missing_vapid_or_sdk' };
      }

      const messaging = firebase.messaging();
      const fcmToken = await messaging.getToken({ vapidKey, serviceWorkerRegistration: swReg });
      if (!fcmToken) return { ok: false, reason: 'empty_fcm_token' };

      const deviceId = (window.egdUnifiedAuth && window.egdUnifiedAuth.getOrCreateDeviceId)
        ? window.egdUnifiedAuth.getOrCreateDeviceId()
        : ('web_' + (localStorage.getItem('egd_web_dev_id') || (() => { const id = Date.now().toString(36); localStorage.setItem('egd_web_dev_id', id); return id; })()));

      const res = await apiReq('/api/devices/register', 'POST', {
        deviceId,
        fcmToken,
        platform: 'web',
        deviceName: navigator.userAgent.slice(0, 80),
        appVersion: '4.1.0'
      });

      if (res.ok) {
        notifState.webPushRegistered = true;
        if (interactive && typeof window.showToast === 'function') window.showToast('Browser Push Notifications enabled!');
        if (notifState.modalOpen) renderNotificationModalBody();
      }

      if (typeof messaging.onMessage === 'function' && !window.__egdWebOnMessageBound) {
        window.__egdWebOnMessageBound = true;
        messaging.onMessage((payload) => {
          const title = (payload.notification && payload.notification.title) || (payload.data && payload.data.title) || 'EGD Drafting Studio';
          const body = (payload.notification && payload.notification.body) || (payload.data && payload.data.body) || 'New update published!';
          if (typeof window.showToast === 'function') window.showToast(`🔔 ${title}: ${body}`);
          refreshNotifications(true);
        });
      }
      return { ok: res.ok, fcmToken };
    } catch (err) {
      return { ok: false, reason: err && err.message ? err.message : 'web_push_error' };
    }
  }

  function bindWebPushBtn() {
    const btn = document.getElementById('egdEnableWebPushBtn');
    if (btn) btn.onclick = () => registerWebsiteWebPush(true);
  }

  async function renderDeveloperNotificationPanel(container) {
    if (!container) return;
    container.innerHTML = '<div style="padding:10px;font-size:12px;color:#64748B;">Loading notification history &amp; delivery logs...</div>';
    const res = await apiReq('/api/admin/notifications', 'GET');
    if (!res.ok) {
      container.innerHTML = `<div style="padding:10px;font-size:12px;color:#DC2626;">${esc(res.data.error || 'Developer authorization required.')}</div>`;
      return;
    }
    const items = res.data.items || [];
    container.innerHTML = `
      <div style="font-weight:900;font-size:13px;color:#0F172A;margin-bottom:8px;">📊 Published Notifications &amp; Delivery Logs (${items.length})</div>
      ${items.length === 0 ? '<div style="font-size:12px;color:#64748B;">No notifications sent yet.</div>' : items.map((n) => {
        const isInd = String(n.recipientType || n.targetAudience || '').toLowerCase() === 'individual' && Boolean(n.targetUid);
        const audienceBadge = isInd
          ? `<span style="font-size:10px;font-weight:800;padding:2px 7px;border-radius:99px;background:#DBEAFE;color:#1E40AF;">🎯 Individual: ${esc(n.targetUid)}</span>`
          : `<span style="font-size:10px;font-weight:800;padding:2px 7px;border-radius:99px;background:#F1F5F9;color:#475569;">📢 All Students</span>`;
        return `
        <div style="border:1px solid #CBD5E1;border-radius:10px;padding:9px 11px;margin-bottom:8px;background:#FFFFFF;font-size:12px;">
          <div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap;align-items:center;">
            <strong>${esc(n.title)}</strong>
            <span style="font-size:10.5px;font-weight:800;padding:2px 7px;border-radius:99px;background:${n.failureCount > 0 ? '#FEF3C7' : '#DCFCE7'};color:${n.failureCount > 0 ? '#92400E' : '#166534'};">✅ ${n.successCount || 0} • ❌ ${n.failureCount || 0} (${esc(n.status || 'fcm_accepted')})</span>
          </div>
          <div style="margin-top:4px;">${audienceBadge}</div>
          <div style="color:#334155;margin-top:3px;">${esc(n.message)}</div>
          <div style="color:#64748B;font-size:10.5px;margin-top:4px;">🕒 ${esc(formatIstDateTime(n.createdAt))} • Event ID: <code>${esc(n.eventId || n.notificationId)}</code></div>
        </div>
      `; }).join('')}
    `;
  }

  window.egdNotifications = {
    version: 'v416',
    open: openAllNotificationsScreen,
    close: closeNotificationModal,
    refresh: refreshNotifications,
    markRead: (id) => setNotificationReadState(id, true),
    markUnread: (id) => setNotificationReadState(id, false),
    markAllRead: markAllNotificationsRead,
    registerWebsiteWebPush,
    renderDeveloperNotificationPanel
  };

  document.addEventListener('click', function onBellClick(ev) {
    const btn = ev.target && ev.target.closest ? ev.target.closest('button, .photo-top-icon-btn') : null;
    if (!btn) return;
    if (!(btn.textContent || '').includes('🔔')) return;
    if (window.STATE && window.STATE.isAuthenticated) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      openAllNotificationsScreen();
    }
  }, true);

  function boot() {
    refreshNotifications(true);
    if (!isAndroidApp() && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      registerWebsiteWebPush(false);
    }
    setInterval(() => {
      if (document.visibilityState === 'visible' && window.STATE && window.STATE.isAuthenticated) {
        refreshNotifications(true);
      }
    }, POLL_INTERVAL_MS);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(boot, 1000));
  else setTimeout(boot, 1000);
})();
