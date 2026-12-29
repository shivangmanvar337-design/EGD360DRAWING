/* ============================================================================
 * EGD DRAFTING STUDIO — PRODUCTION ROLE-BASED UI, CONTENT & NOTIFICATIONS (v417)
 * - Strict server-verified Developer-only UI (Students NEVER see +, ⋮, or Admin controls)
 * - Removes crossed-out '1. Content (0)' and '2. Push FCM (2)' shortcut buttons
 * - Removes overlapping bottom-right floating (+) FAB; moves (+) to Top Header
 * - Adds 3-dot Folder Management menu (Publish/Unpublish/Lock/Unlock/Copy/Preview/Delete)
 * - Adds Add Folder / Sheet Question / Assignment / PYQ / Theory modals for all chapters
 * - Fixes 'undefined • THEORY' header bug across all chapters
 * - Loads ALL Firebase Auth registered users (paginated) in Developer Dashboard
 * - Role-based Notification Bell (Developer = Management + Composer; Student = Read-Only Inbox)
 * - Deep-link navigation to exact Chapter / Folder / Category / Content (including post-login)
 * ============================================================================ */
(function initEgdProductionV417() {
  if (window.__egdProductionV417Loaded) return;
  window.__egdProductionV417Loaded = true;

  const WORKER_BASE = 'https://egd-pro-fcm-backend.shivangmanvar337.workers.dev';
  const PRIMARY_DEV_UID = 'wndMxxj8LmOGBYkJX7gklU9J9ty1';
  const CHAPTER_TITLES = {
    '1': 'Chapter 1 – Scales',
    '2': 'Chapter 2 – Curves',
    '3': 'Chapter 3 – Projection of Straight Lines',
    '4': 'Chapter 4 – Projection of Planes',
    '5': 'Chapter 5 – Projection of Solids',
    '6': 'Chapter 6 – Orthographic Projection',
    '7': 'Chapter 7 – AutoCAD',
    '8': 'GTU Syllabus'
  };

  let verifiedDevRole = false;
  let roleCheckedUid = '';

  function esc(v) {
    return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  async function getToken() {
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
    return (window.STATE && window.STATE.user && window.STATE.user.idToken) || localStorage.getItem('egd_id_token') || '';
  }

  async function api(path, method = 'GET', body = null) {
    const token = await getToken();
    if (!token) return { ok: false, status: 401, data: { error: 'Not signed in' } };
    const r = await fetch(`${WORKER_BASE}${path}`, {
      method,
      headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    const data = await r.json().catch(() => ({}));
    return { ok: r.ok && data.ok !== false, status: r.status, data };
  }

  const RTDB_BASE = 'https://gen-lang-client-0312185195-default-rtdb.firebaseio.com';
  async function mirrorContentToRtdb(contentId, data) {
    const cid = String(contentId || '').trim();
    if (!cid) return { ok: false };
    let token = await getToken();
    if (!token) return { ok: false, status: 401 };
    const clean = { ...(data || {}), contentId: cid, subjectId: String(data?.subjectId || 'egd'), updatedAt: new Date().toISOString() };
    const body = JSON.stringify(clean);
    const url = (tok) => `${RTDB_BASE}/published_content/${encodeURIComponent(cid)}.json?auth=${encodeURIComponent(tok)}`;
    try {
      let r = await fetch(url(token), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body });
      if (r.status === 401 && typeof window.refreshFirebaseIdTokenForFcm === 'function') {
        const fresh = await window.refreshFirebaseIdTokenForFcm(true).catch(() => '');
        if (fresh && fresh !== token) {
          r = await fetch(url(fresh), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body });
        }
      }
      return { ok: r.ok, status: r.status };
    } catch (_) {
      return { ok: false, status: 0 };
    }
  }

  async function verifyServerDeveloperRole() {
    const uid = (window.STATE && window.STATE.user && window.STATE.user.uid) || '';
    if (!uid || uid !== PRIMARY_DEV_UID) {
      verifiedDevRole = false;
      roleCheckedUid = uid;
      enforceRoleVisibility();
      return false;
    }
    if (roleCheckedUid === uid && verifiedDevRole) return true;
    const res = await api('/api/auth/verify-role', 'GET');
    verifiedDevRole = Boolean(res.ok && res.data && res.data.isDeveloper === true && res.data.uid === PRIMARY_DEV_UID);
    roleCheckedUid = uid;
    enforceRoleVisibility();
    return verifiedDevRole;
  }

  // --------------------------------------------------------------------------
  // 1. STRICT UI CLEANUP: HIDE FLOATING (+) FAB, REMOVE 1.CONTENT & 2.PUSH FCM, FIX THEORY TITLE
  // --------------------------------------------------------------------------
  function fixTheoryUndefinedHeader() {
    const chId = String((window.STATE && (window.STATE.currentChapter || window.STATE.activeChapterId)) || '1');
    const chLabel = CHAPTER_TITLES[chId] || `Chapter ${chId}`;
    document.querySelectorAll('h1, h2, h3, div, span').forEach((el) => {
      if (el.children.length === 0 && typeof el.textContent === 'string' && el.textContent.includes('undefined • THEORY')) {
        el.textContent = el.textContent.replace('undefined • THEORY', `${chLabel} • THEORY`);
      }
    });
  }

  function removeLegacyFloatingPlusAndDashboardShortcuts() {
    // Fast, zero-reflow cleanup: only inspect <button> elements and avoid getComputedStyle on every <div>
    document.querySelectorAll('button').forEach((el) => {
      if (el.id === 'egdCanonicalHeaderPlus' || el.dataset?.egdFolderAddContent === '1' || el.dataset?.egdBuiltinMenuBtn === '1') return;
      const txt = (el.textContent || '').trim();
      if (txt === '+' || txt === '＋') {
        const style = getComputedStyle(el);
        if ((style.position === 'fixed' || style.position === 'absolute') && parseInt(style.bottom || '999', 10) < 220 && !el.classList.contains('egd-v417-header-plus')) {
          el.style.display = 'none';
        }
        return;
      }
      const onclickAttr = el.getAttribute('onclick') || '';
      if (
        /^\s*(?:[📁📂🗂️]\s*)?1\.\s*Content\b/i.test(txt) ||
        /^\s*(?:🔔\s*)?2\.\s*Push FCM\b/i.test(txt) ||
        /switchDevTab\(\s*['"](CONTENT|NOTIF)['"]\s*\)/i.test(onclickAttr)
      ) {
        el.style.display = 'none';
      }
    });
  }

  function detectCurrentContext() {
    const headerText = Array.from(document.querySelectorAll('.photo-top-bar, header, .top-bar, .photo-header, [class*="header"], #appView > div:first-child h2, #appView h2'))
      .map((e) => (e.textContent || '').trim())
      .join(' ');
    const chMatch = headerText.match(/Chapter\s+(\d+)/i) || headerText.match(/Unit\s+(\d+)/i);
    const chapterId = chMatch ? chMatch[1] : String((window.STATE && window.STATE.currentChapter) || '1');
    if (/THEORY/i.test(headerText)) return { screen: 'THEORY', chapterId, category: 'THEORY' };
    if (/PYQ/i.test(headerText)) return { screen: 'PYQ', chapterId, category: 'PYQ' };
    if (/Assignment Questions/i.test(headerText)) return { screen: 'ASSIGNMENT', chapterId, category: 'ASSIGNMENT_QUESTION' };
    if (/Sheet Questions/i.test(headerText)) return { screen: 'SHEET', chapterId, category: 'SHEET_QUESTION' };
    if (/Chapter\s+\d+/i.test(headerText)) return { screen: 'CHAPTER_FOLDERS', chapterId, category: 'FOLDER' };
    return { screen: 'OTHER', chapterId, category: '' };
  }

  let enforceQueued = false;
  let enforcingNow = false;
  function enforceRoleVisibility() {
    if (enforcingNow) return;
    enforcingNow = true;
    try {
      removeLegacyFloatingPlusAndDashboardShortcuts();
      fixTheoryUndefinedHeader();
      if (!verifiedDevRole) {
        document.querySelectorAll('.egd-v417-dev-only').forEach((el) => el.remove());
      }
      if (typeof window.syncEgdV422PlusUI === 'function') {
        window.syncEgdV422PlusUI();
      } else {
        document.querySelectorAll('.egd-v417-header-plus').forEach((el) => el.remove());
      }
    } finally {
      enforcingNow = false;
    }
  }
  function scheduleEnforceRoleVisibility() {
    if (enforceQueued || enforcingNow) return;
    enforceQueued = true;
    setTimeout(() => { enforceQueued = false; enforceRoleVisibility(); }, 120);
  }

  // --------------------------------------------------------------------------
  // 2. DEVELOPER MODALS: ADD FOLDER & ADD CONTENT (ALL 4 CATEGORIES, ALL CHAPTERS)
  // --------------------------------------------------------------------------
  function openModal(title, bodyHtml, onMount) {
    const old = document.getElementById('egdV417Modal');
    if (old) old.remove();
    const wrap = document.createElement('div');
    wrap.id = 'egdV417Modal';
    wrap.style.cssText = 'position:fixed;inset:0;z-index:2147483600;background:rgba(15,23,42,0.6);display:flex;align-items:center;justify-content:center;padding:12px;font-family:system-ui,-apple-system,sans-serif;';
    wrap.innerHTML = `
      <div style="background:#FFFFFF;width:min(96vw,520px);max-height:90vh;border-radius:16px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 22px 50px rgba(15,23,42,0.35);">
        <div style="background:linear-gradient(135deg,#0B3D91,#1D4ED8);color:#FFFFFF;padding:13px 16px;display:flex;justify-content:space-between;align-items:center;">
          <strong style="font-size:15px;">${esc(title)}</strong>
          <button type="button" id="egdV417ModalClose" style="background:rgba(255,255,255,0.2);border:none;color:#FFFFFF;width:30px;height:30px;border-radius:8px;font-size:18px;font-weight:900;cursor:pointer;">&times;</button>
        </div>
        <div style="padding:14px 16px;overflow-y:auto;flex:1;">${bodyHtml}</div>
      </div>`;
    document.body.appendChild(wrap);
    wrap.onclick = (e) => { if (e.target === wrap) wrap.remove(); };
    document.getElementById('egdV417ModalClose').onclick = () => wrap.remove();
    if (onMount) onMount(wrap);
  }

  function openAddFolderModal(defaultChapterId = '1') {
    if (!isDeveloperAuthorizedNow()) return;
    const chOpts = Object.entries(CHAPTER_TITLES).map(([id, label]) =>
      `<option value="${id}" ${String(defaultChapterId) === id ? 'selected' : ''}>${esc(label)}</option>`
    ).join('');
    openModal('📁 Add New Folder (Developer)', `
      <label style="display:block;font-size:12px;font-weight:800;margin-bottom:4px;">Select Chapter</label>
      <select id="v417FldCh" style="width:100%;padding:9px;border:1px solid #CBD5E1;border-radius:9px;margin-bottom:10px;">${chOpts}</select>
      <label style="display:block;font-size:12px;font-weight:800;margin-bottom:4px;">New Folder Name</label>
      <input id="v417FldName" type="text" placeholder="e.g. Important Practice Sheets" style="width:100%;padding:9px;border:1px solid #CBD5E1;border-radius:9px;margin-bottom:12px;box-sizing:border-box;" />
      <div style="display:flex;gap:8px;">
        <button type="button" id="v417FldCreate" style="flex:1;padding:10px;border:none;border-radius:10px;background:#1D4ED8;color:#FFFFFF;font-weight:800;cursor:pointer;">Create Folder</button>
        <button type="button" id="v417FldCancel" style="padding:10px 16px;border:1px solid #CBD5E1;border-radius:10px;background:#F8FAFC;font-weight:700;cursor:pointer;">Cancel</button>
      </div>
    `, (wrap) => {
      document.getElementById('v417FldCancel').onclick = () => wrap.remove();
      document.getElementById('v417FldCreate').onclick = async () => {
        const chapterId = document.getElementById('v417FldCh').value;
        const name = (document.getElementById('v417FldName').value || '').trim();
        if (!name) return window.alert('Please enter a folder name.');
        const res = await api('/api/admin/folders/create', 'POST', { chapterId, name });
        if (res.ok) {
          if (typeof window.showToast === 'function') window.showToast(`Folder "${name}" created!`);
          wrap.remove();
        } else {
          window.alert(res.data.error || 'Could not create folder.');
        }
      };
    });
  }

  function isDeveloperAuthorizedNow() {
    if (verifiedDevRole) return true;
    const s = window.STATE || {}, u = s.user || {};
    return Boolean(s.isAuthenticated && String(u.uid || '') === PRIMARY_DEV_UID &&
      u.backendAdminVerified === true && String(u.backendAdminUid || '') === PRIMARY_DEV_UID);
  }

  const CLOUDINARY_CLOUD_NAME = 'hvbi7mc1';
  const CLOUDINARY_UPLOAD_PRESET = 'Engineering Graphics and Design';
  const CLOUDINARY_UPLOAD_URL = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/auto/upload`;

  function getItemFileUrlLocal(item) {
    if (window.EGD_CLOUDINARY && typeof window.EGD_CLOUDINARY.getItemFileUrl === 'function') {
      return window.EGD_CLOUDINARY.getItemFileUrl(item);
    }
    return String((item && (item.fileUrl || item.attachmentUrl || item.attachmentDataUrl)) || '').trim();
  }

  function getProviderBadgeLocal(url, explicitProvider) {
    if (window.EGD_CLOUDINARY && typeof window.EGD_CLOUDINARY.getMediaProviderBadge === 'function') {
      return window.EGD_CLOUDINARY.getMediaProviderBadge(url, explicitProvider);
    }
    const lower = String(url || '').toLowerCase();
    if (lower.includes('res.cloudinary.com')) return 'Cloudinary';
    if (lower.includes('firebasestorage.googleapis.com') || lower.includes('storage.googleapis.com')) return 'Legacy Firebase Storage';
    if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'YouTube';
    if (lower.includes('github.com')) return 'GitHub Releases';
    if (lower.includes('drive.google.com')) return 'Google Drive';
    return lower ? 'External Link' : 'No File';
  }

  function uploadFileToCloudinary(file, onProgress) {
    if (window.EGD_CLOUDINARY && typeof window.EGD_CLOUDINARY.uploadFile === 'function') {
      return window.EGD_CLOUDINARY.uploadFile(file, { onProgress });
    }
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error('No file selected.'));
      const totalFallback = Number(file.size || 0);
      const fd = new FormData();
      fd.append('file', file);
      fd.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
      const xhr = new XMLHttpRequest();
      xhr.open('POST', CLOUDINARY_UPLOAD_URL, true);
      if (xhr.upload && typeof onProgress === 'function') {
        xhr.upload.onprogress = (ev) => {
          const total = ev && ev.lengthComputable && ev.total > 0 ? ev.total : totalFallback;
          const loaded = ev ? Number(ev.loaded || 0) : 0;
          const pct = total > 0 ? Math.max(0, Math.min(100, Math.round((loaded / total) * 100))) : 0;
          try { onProgress(pct, loaded, total); } catch (_) {}
        };
      }
      xhr.onload = () => {
        let data = {};
        try { data = xhr.responseText ? JSON.parse(xhr.responseText) : {}; } catch (_) {}
        if (xhr.status < 200 || xhr.status >= 300) {
          return reject(new Error(data?.error?.message || `Cloudinary upload failed (HTTP ${xhr.status})`));
        }
        const secureUrl = String(data.secure_url || '').trim();
        const publicId = String(data.public_id || '').trim();
        if (!secureUrl) return reject(new Error('Cloudinary response did not include secure_url.'));
        if (typeof onProgress === 'function') {
          try { onProgress(100, totalFallback, totalFallback); } catch (_) {}
        }
        const isImg = String(data.resource_type || '').toLowerCase() === 'image' && String(data.format || '').toLowerCase() !== 'pdf';
        resolve({
          secureUrl,
          fileUrl: secureUrl,
          attachmentUrl: secureUrl,
          publicId,
          cloudinaryPublicId: publicId,
          thumbnailUrl: isImg ? secureUrl : '',
          fileProvider: 'cloudinary'
        });
      };
      xhr.onerror = () => reject(new Error('Network error during Cloudinary upload.'));
      xhr.ontimeout = () => reject(new Error('Cloudinary upload timed out.'));
      if (typeof onProgress === 'function') {
        try { onProgress(0, 0, totalFallback); } catch (_) {}
      }
      xhr.send(fd);
    });
  }

  function refreshViewAfterContentMutation(chapterId, customFolderId) {
    try {
      if (typeof window.invalidateEgdCentralContentCache === 'function') {
        window.invalidateEgdCentralContentCache();
      }
      if (customFolderId && typeof window.openCustomFirebaseFolder === 'function') {
        window.openCustomFirebaseFolder(customFolderId, null, true);
      } else if (String(window.STATE?.screen || '') === 'QUESTION_LIST' && String(window.STATE?.selectedCategory || '').toUpperCase() === 'QUESTIONS' && typeof window.openAndroidQuestionsFolder === 'function') {
        window.openAndroidQuestionsFolder(chapterId, true);
      } else if (String(window.STATE?.screen || '') === 'CHAPTER_THEORY' && typeof window.openChapterTheory === 'function') {
        window.openChapterTheory(Number(chapterId));
      } else if (typeof window.renderQuestionList === 'function' && window.EGD_DATA?.chapters) {
        const ch = window.EGD_DATA.chapters.find((c) => String(c.id) === String(chapterId));
        if (ch && window.STATE?.selectedCategory) window.renderQuestionList(ch, window.STATE.selectedCategory);
      }
    } catch (_) {}
  }

  function openAddContentModal(defaultChapterId = '1', category = 'SHEET_QUESTION', customFolderId = '', customFolderName = '', existingItem = null) {
    if (!isDeveloperAuthorizedNow()) return;
    const isEdit = Boolean(existingItem && (existingItem.contentId || existingItem.id));
    const effChapterId = String((isEdit && existingItem.chapterId) || defaultChapterId || '1');
    const effCategory = String((isEdit && existingItem.category) || category || 'SHEET_QUESTION').toUpperCase();
    const effCustomFolderId = String((isEdit && existingItem.customFolderId !== undefined ? existingItem.customFolderId : customFolderId) || '');
    const existingFileUrl = isEdit ? getItemFileUrlLocal(existingItem) : '';
    const existingThumbUrl = isEdit ? String(existingItem.thumbnailUrl || '').trim() : '';
    const existingPublicId = isEdit ? String(existingItem.cloudinaryPublicId || '').trim() : '';
    const existingProvider = isEdit ? String(existingItem.fileProvider || '').trim() : '';
    const existingBadge = existingFileUrl ? getProviderBadgeLocal(existingFileUrl, existingProvider) : '';

    const chOpts = Object.entries(CHAPTER_TITLES).map(([id, label]) =>
      `<option value="${id}" ${effChapterId === id ? 'selected' : ''}>${esc(label)}</option>`
    ).join('');
    const isPyq = effCategory === 'PYQ';
    const isTheory = effCategory === 'THEORY';
    const isAssign = effCategory === 'ASSIGNMENT_QUESTION';
    const isPdf = effCategory === 'PDF';
    const isImage = effCategory === 'IMAGE';
    const isMedia = isPdf || isImage;
    const targetFolderLabel = customFolderName || (window.STATE && window.STATE.customFolderName) || '';
    const titleMap = {
      SHEET_QUESTION: isEdit ? '✏️ Edit Sheet Question' : '📐 Add Sheet Question',
      ASSIGNMENT_QUESTION: isEdit ? '✏️ Edit Assignment Question' : '📝 Add Assignment Question',
      PYQ: isEdit ? '✏️ Edit GTU PYQ' : '🎓 Add GTU PYQ',
      THEORY: isEdit ? '✏️ Edit Theory Topic' : '📘 Add Theory Topic',
      PDF: isEdit ? '✏️ Edit PDF Document' : '📄 Add PDF Document',
      IMAGE: isEdit ? '✏️ Edit Image / Diagram' : '🖼️ Add Image / Diagram'
    };

    openModal(`${titleMap[effCategory] || (isEdit ? 'Edit Content' : 'Add Content')} (Developer)`, `
      <div style="padding:8px 10px;margin-bottom:10px;background:#EFF6FF;border:1px solid #BFDBFE;border-radius:9px;color:#1E40AF;font-size:12px;font-weight:800;">${isEdit ? ('✏️ Editing item: ' + esc(existingItem.contentId || existingItem.id)) : (effCustomFolderId ? ('📂 Adding directly inside folder: ' + esc(targetFolderLabel || effCustomFolderId)) : ('📂 Adding directly to: ' + esc(targetFolderLabel || 'Selected Chapter Folder')))}</div>
      <label style="display:block;font-size:12px;font-weight:800;margin-bottom:4px;">Chapter</label>
      <select id="v417CntCh" ${effCustomFolderId && !isEdit ? 'disabled' : ''} style="width:100%;padding:8px;border:1px solid #CBD5E1;border-radius:8px;margin-bottom:8px;${effCustomFolderId && !isEdit ? 'background:#F1F5F9;color:#334155;' : ''}">${chOpts}</select>
      ${isAssign ? `<input id="v417AssignNo" value="${esc(isEdit ? (existingItem.assignmentNumber || '') : '')}" placeholder="Assignment Number (e.g. Assignment 1)" style="width:100%;padding:8px;border:1px solid #CBD5E1;border-radius:8px;margin-bottom:8px;box-sizing:border-box;" />` : ''}
      ${(!isTheory && !isMedia) ? `<input id="v417QNo" value="${esc(isEdit ? (existingItem.questionNumber || '') : '')}" placeholder="Question Number (e.g. Q-7)" style="width:100%;padding:8px;border:1px solid #CBD5E1;border-radius:8px;margin-bottom:8px;box-sizing:border-box;" />` : ''}
      <input id="v417Title" value="${esc(isEdit ? (existingItem.title || '') : '')}" placeholder="${isPdf ? 'PDF Title (e.g. Chapter 1 IMP Notes PDF)' : (isImage ? 'Image / Diagram Title' : (isTheory ? 'Topic Title' : 'Question Title'))}" style="width:100%;padding:8px;border:1px solid #CBD5E1;border-radius:8px;margin-bottom:8px;box-sizing:border-box;" />
      ${isPyq ? `
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin-bottom:8px;">
          <input id="v417Year" value="${esc(isEdit ? (existingItem.examYear || '') : '')}" placeholder="Year (2026)" style="padding:8px;border:1px solid #CBD5E1;border-radius:8px;" />
          <select id="v417Sess" style="padding:8px;border:1px solid #CBD5E1;border-radius:8px;"><option ${isEdit && existingItem.examSession === 'Summer' ? 'selected' : ''}>Summer</option><option ${isEdit && existingItem.examSession === 'Winter' ? 'selected' : ''}>Winter</option></select>
          <input id="v417Marks" value="${esc(isEdit ? (existingItem.marks || '') : '')}" placeholder="Marks (7)" style="padding:8px;border:1px solid #CBD5E1;border-radius:8px;" />
        </div>
        <label style="display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700;margin-bottom:8px;"><input type="checkbox" id="v417VerifiedPyq" ${!isEdit || existingItem.verifiedPyq ? 'checked' : ''} /> Mark as Verified PYQ (Developer only)</label>
      ` : ''}
      ${isMedia ? `
        <textarea id="v417Stmt" rows="2" placeholder="${isPdf ? 'Optional PDF description / notes...' : 'Optional image caption / explanation...'}" style="width:100%;padding:8px;border:1px solid #CBD5E1;border-radius:8px;margin-bottom:8px;box-sizing:border-box;">${esc(isEdit ? (existingItem.statement || '') : '')}</textarea>
      ` : isTheory ? `
        <textarea id="v417Eng" rows="3" placeholder="English Explanation & Concept Overview..." style="width:100%;padding:8px;border:1px solid #CBD5E1;border-radius:8px;margin-bottom:8px;box-sizing:border-box;">${esc(isEdit ? (existingItem.englishOverview || '') : '')}</textarea>
        <textarea id="v417Guj" rows="2" placeholder="ગુજરાતી સારાંશ (Gujarati Explanation)..." style="width:100%;padding:8px;border:1px solid #CBD5E1;border-radius:8px;margin-bottom:8px;box-sizing:border-box;">${esc(isEdit ? (existingItem.gujaratiOverview || '') : '')}</textarea>
        <textarea id="v417Formulas" rows="2" placeholder="Essential Formulas & Relations..." style="width:100%;padding:8px;border:1px solid #CBD5E1;border-radius:8px;margin-bottom:8px;box-sizing:border-box;">${esc(isEdit ? (existingItem.formulas || '') : '')}</textarea>
      ` : `
        <textarea id="v417Stmt" rows="3" placeholder="Complete Question Statement..." style="width:100%;padding:8px;border:1px solid #CBD5E1;border-radius:8px;margin-bottom:8px;box-sizing:border-box;">${esc(isEdit ? (existingItem.statement || '') : '')}</textarea>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px;">
          <input id="v417Dim" value="${esc(isEdit ? (existingItem.dimensions || '') : '')}" placeholder="Dimensions (e.g. AB = 70 mm)" style="padding:8px;border:1px solid #CBD5E1;border-radius:8px;" />
          <input id="v417Ang" value="${esc(isEdit ? (existingItem.angles || '') : '')}" placeholder="Angles (e.g. θ = 30°)" style="padding:8px;border:1px solid #CBD5E1;border-radius:8px;" />
        </div>
        <textarea id="v417Sol" rows="2" placeholder="Solution / Step-by-Step Construction..." style="width:100%;padding:8px;border:1px solid #CBD5E1;border-radius:8px;margin-bottom:8px;box-sizing:border-box;">${esc(isEdit ? (existingItem.solutionText || existingItem.stepsText || '') : '')}</textarea>
      `}
      <div style="background:${isMedia ? '#EFF6FF' : '#F8FAFC'};border:${isMedia ? '2px dashed #2563EB' : '1px dashed #93C5FD'};border-radius:10px;padding:10px;margin-bottom:8px;">
        <label style="display:block;font-size:12px;font-weight:800;color:#1E40AF;margin-bottom:5px;">☁️ Upload PDF, Sheet or Image to Cloudinary ${isMedia && !existingFileUrl ? '(or paste URL below)' : '(optional)'}</label>
        ${existingFileUrl ? `<div style="margin-bottom:7px;padding:6px 8px;border-radius:7px;background:#ECFDF5;border:1px solid #A7F3D0;font-size:11px;color:#065F46;font-weight:700;">Current file preserved: <strong>${esc(existingBadge)}</strong> • <a href="${esc(existingFileUrl)}" target="_blank" rel="noopener noreferrer" style="color:#0B65D8;text-decoration:underline;">Open</a><div style="font-weight:500;color:#047857;margin-top:2px;">Leave file &amp; URL blank to keep existing file untouched.</div></div>` : ''}
        <input id="v417AttFile" type="file" accept="${isPdf ? '.pdf,application/pdf' : (isImage ? 'image/*' : '.pdf,image/*')}" style="width:100%;font-size:12px;" />
        <div id="v417AttFileStatus" style="font-size:11px;color:#475569;margin-top:4px;">Direct unsigned upload to Cloudinary (PDF, PNG, JPG, WEBP)</div>
        <div id="v417UploadProgressWrap" style="display:none;margin-top:7px;">
          <div style="width:100%;height:10px;background:#E2E8F0;border-radius:999px;overflow:hidden;">
            <div id="v417UploadProgressBar" style="width:0%;height:100%;background:linear-gradient(90deg,#1D4ED8,#22C55E);transition:width 0.15s ease;"></div>
          </div>
          <div id="v417UploadProgressLabel" style="font-size:11px;font-weight:800;color:#1E40AF;margin-top:3px;">0%</div>
        </div>
      </div>
      <label style="display:block;font-size:11px;font-weight:800;color:#334155;margin-bottom:3px;">🔗 Paste Direct URL (YouTube Unlisted, GitHub Releases PDF, Drive)</label>
      <input id="v417AttUrl" placeholder="${existingFileUrl ? 'Optional new URL (leave blank to keep existing file)' : 'https://youtu.be/... or https://github.com/.../sheet.pdf'}" style="width:100%;padding:8px;border:1px solid #CBD5E1;border-radius:8px;margin-bottom:8px;box-sizing:border-box;" />
      <div style="display:flex;gap:14px;flex-wrap:wrap;margin-bottom:8px;">
        <label style="display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700;color:#92400E;"><input type="checkbox" id="v417IsLocked" ${isEdit && existingItem.isLocked ? 'checked' : ''} /> 🔒 Lock (Pro / Hide)</label>
        <label style="display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700;color:#6D28D9;"><input type="checkbox" id="v417PremiumOnly" ${isEdit && existingItem.premiumOnly ? 'checked' : ''} /> ⭐ Premium Only</label>
      </div>
      ${(!isTheory && !isMedia) ? `<label style="display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700;color:#0F296B;margin-bottom:10px;"><input type="checkbox" id="v417InteractiveSheet" ${!isEdit || existingItem.interactiveSheetEnabled !== false ? 'checked' : ''} /> 📐 Enable Interactive Sheet Drawing for this question</label>` : ''}
      <div style="display:flex;gap:8px;">
        <button type="button" id="v417SavePub" style="flex:1;padding:10px;border:none;border-radius:10px;background:#1D4ED8;color:#FFFFFF;font-weight:800;cursor:pointer;">${isEdit ? '💾 Save &amp; Publish' : '✅ Publish Now'}</button>
        <button type="button" id="v417SaveDraft" style="flex:1;padding:10px;border:1px solid #CBD5E1;border-radius:10px;background:#F8FAFC;font-weight:800;cursor:pointer;">${isEdit ? '📝 Save as Draft' : '📝 Save Draft'}</button>
      </div>
    `, (wrap) => {
      let isSubmitting = false;
      const modalContentId = isEdit
        ? String(existingItem.contentId || existingItem.id)
        : `CNT_${effCategory}_${effChapterId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

      function setProgress(pct, label, color) {
        const pWrap = document.getElementById('v417UploadProgressWrap');
        const pBar = document.getElementById('v417UploadProgressBar');
        const pLbl = document.getElementById('v417UploadProgressLabel');
        if (pWrap) pWrap.style.display = 'block';
        if (pBar) {
          pBar.style.width = `${Math.max(0, Math.min(100, Number(pct || 0)))}%`;
          if (color) pBar.style.background = color;
        }
        if (pLbl) {
          pLbl.textContent = label || `${pct}%`;
          if (color === '#DC2626') pLbl.style.color = '#DC2626';
          else if (pct >= 100) pLbl.style.color = '#065F46';
          else pLbl.style.color = '#1E40AF';
        }
      }

      async function submit(status) {
        if (isSubmitting) return;
        isSubmitting = true;
        const pubBtn = document.getElementById('v417SavePub');
        const drfBtn = document.getElementById('v417SaveDraft');
        if (pubBtn) pubBtn.disabled = true;
        if (drfBtn) drfBtn.disabled = true;

        const pastedUrl = String(document.getElementById('v417AttUrl')?.value || '').trim();
        const fileInp = document.getElementById('v417AttFile');
        const chosenFile = fileInp && fileInp.files && fileInp.files[0] ? fileInp.files[0] : null;

        const payload = {
          contentId: modalContentId,
          folderId: isEdit && existingItem.folderId ? existingItem.folderId : undefined,
          chapterId: document.getElementById('v417CntCh').value,
          category: effCategory,
          customFolderId: effCustomFolderId,
          questionNumber: document.getElementById('v417QNo')?.value || (isEdit ? (existingItem.questionNumber || '') : ''),
          assignmentNumber: document.getElementById('v417AssignNo')?.value || (isEdit ? (existingItem.assignmentNumber || '') : ''),
          title: (document.getElementById('v417Title')?.value || '').trim(),
          statement: document.getElementById('v417Stmt')?.value ?? (isEdit ? (existingItem.statement || '') : ''),
          dimensions: document.getElementById('v417Dim')?.value ?? (isEdit ? (existingItem.dimensions || '') : ''),
          angles: document.getElementById('v417Ang')?.value ?? (isEdit ? (existingItem.angles || '') : ''),
          solutionText: document.getElementById('v417Sol')?.value ?? (isEdit ? (existingItem.solutionText || '') : ''),
          examYear: document.getElementById('v417Year')?.value ?? (isEdit ? (existingItem.examYear || '') : ''),
          examSession: document.getElementById('v417Sess')?.value ?? (isEdit ? (existingItem.examSession || '') : ''),
          marks: document.getElementById('v417Marks')?.value ?? (isEdit ? (existingItem.marks || '') : ''),
          verifiedPyq: isPyq ? Boolean(document.getElementById('v417VerifiedPyq')?.checked) : Boolean(isEdit && existingItem.verifiedPyq),
          englishOverview: document.getElementById('v417Eng')?.value ?? (isEdit ? (existingItem.englishOverview || '') : ''),
          gujaratiOverview: document.getElementById('v417Guj')?.value ?? (isEdit ? (existingItem.gujaratiOverview || '') : ''),
          formulas: document.getElementById('v417Formulas')?.value ?? (isEdit ? (existingItem.formulas || '') : ''),
          stepsText: document.getElementById('v417Sol')?.value ?? (isEdit ? (existingItem.stepsText || '') : ''),
          interactiveSheetEnabled: (!isTheory && !isMedia) ? Boolean(document.getElementById('v417InteractiveSheet')?.checked) : Boolean(isEdit ? existingItem.interactiveSheetEnabled !== false : false),
          isLocked: Boolean(document.getElementById('v417IsLocked')?.checked),
          premiumOnly: Boolean(document.getElementById('v417PremiumOnly')?.checked),
          status,
          isPublished: status === 'published',
          preserveExistingFile: true,
          notifyStudents: !isEdit && status === 'published'
        };

        if (!payload.title) {
          isSubmitting = false;
          if (pubBtn) pubBtn.disabled = false;
          if (drfBtn) drfBtn.disabled = false;
          return window.alert('Please enter a title.');
        }

        if (isMedia && !chosenFile && !pastedUrl && !existingFileUrl) {
          isSubmitting = false;
          if (pubBtn) pubBtn.disabled = false;
          if (drfBtn) drfBtn.disabled = false;
          return window.alert(isPdf ? 'Please select a PDF file or paste a PDF URL.' : 'Please select an Image file or paste an Image URL.');
        }

        if (chosenFile && !pastedUrl) {
          try {
            const stEl = document.getElementById('v417AttFileStatus');
            if (stEl) stEl.textContent = `Uploading ${chosenFile.name} to Cloudinary…`;
            setProgress(0, `Uploading to Cloudinary… 0%`);
            const uploaded = await uploadFileToCloudinary(chosenFile, (pct) => {
              setProgress(pct, pct >= 100 ? `Uploaded to Cloudinary (100%)` : `Uploading to Cloudinary… ${pct}%`);
            });
            payload.fileUrl = uploaded.secureUrl;
            payload.attachmentUrl = uploaded.secureUrl;
            payload.cloudinaryPublicId = uploaded.publicId;
            payload.fileProvider = 'cloudinary';
            if (uploaded.thumbnailUrl) payload.thumbnailUrl = uploaded.thumbnailUrl;
            if (stEl) stEl.textContent = `✓ Uploaded to Cloudinary: ${chosenFile.name}`;
          } catch (upErr) {
            setProgress(0, `Upload failed: ${upErr.message || 'Retry'}`, '#DC2626');
            isSubmitting = false;
            if (pubBtn) pubBtn.disabled = false;
            if (drfBtn) drfBtn.disabled = false;
            return window.alert('Cloudinary upload failed: ' + (upErr.message || 'Please check network and retry.'));
          }
        } else if (pastedUrl) {
          payload.fileUrl = pastedUrl;
          payload.attachmentUrl = pastedUrl;
          payload.fileProvider = (window.EGD_CLOUDINARY && window.EGD_CLOUDINARY.inferFileProvider(pastedUrl)) || '';
          payload.cloudinaryPublicId = '';
        } else if (isEdit && existingFileUrl) {
          payload.preserveExistingFile = true;
          if (existingThumbUrl) payload.thumbnailUrl = existingThumbUrl;
          if (existingPublicId) payload.cloudinaryPublicId = existingPublicId;
          if (existingProvider) payload.fileProvider = existingProvider;
        }

        const draftId = String(payload.contentId || `cnt_egd_${Date.now().toString(36)}`);
        payload.contentId = draftId;
        const [res, rtRes] = await Promise.all([
          api('/api/admin/content/upsert', 'POST', payload).catch(() => ({ ok: false, status: 0, data: {} })),
          mirrorContentToRtdb(draftId, {
            ...payload,
            isPublished: status === 'published',
            published: status === 'published',
            status,
            subjectId: payload.subjectId || 'egd',
            subjectChapterId: payload.subjectChapterId || `egd_ch${payload.chapterId || '1'}`
          })
        ]);
        if (res.ok || rtRes.ok) {
          if (typeof window.showToast === 'function') {
            window.showToast(rtRes.ok
              ? (isEdit ? 'Content updated & LIVE for ALL students!' : (status === 'published' ? 'Published & LIVE for ALL students!' : 'Saved as draft.'))
              : 'Saved to Firestore (RTDB live sync pending: check login / database rules).');
          }
          wrap.remove();
          refreshViewAfterContentMutation(payload.chapterId, effCustomFolderId);
        } else {
          isSubmitting = false;
          if (pubBtn) pubBtn.disabled = false;
          if (drfBtn) drfBtn.disabled = false;
          window.alert(res.data.error || 'Could not save content.');
        }
      }
      document.getElementById('v417SavePub').onclick = () => submit('published');
      document.getElementById('v417SaveDraft').onclick = () => submit('draft');
    });
  }

  async function toggleContentPublish(item) {
    if (!isDeveloperAuthorizedNow() || !item) return;
    const cid = String(item.contentId || item.id || '').trim();
    if (!cid) return;
    const currentlyPublished = item.isPublished !== false && String(item.status || 'published').toLowerCase() !== 'draft';
    const nextPublished = !currentlyPublished;
    const patchBody = {
      contentId: cid,
      chapterId: String(item.chapterId || '1'),
      customFolderId: String(item.customFolderId || ''),
      category: String(item.category || 'SHEET_QUESTION').toUpperCase(),
      title: String(item.title || 'Untitled'),
      status: nextPublished ? 'published' : 'draft',
      isPublished: nextPublished,
      published: nextPublished,
      isLocked: Boolean(item.isLocked),
      preserveExistingFile: true,
      notifyStudents: false
    };
    const [res, rtRes] = await Promise.all([
      api('/api/admin/content/upsert', 'POST', patchBody).catch(() => ({ ok: false, status: 0, data: {} })),
      mirrorContentToRtdb(cid, { ...item, ...patchBody })
    ]);
    if (res.ok || rtRes.ok) {
      if (typeof window.showToast === 'function') window.showToast(nextPublished ? 'Item published & LIVE!' : 'Moved to Draft (unpublished).');
      refreshViewAfterContentMutation(item.chapterId, item.customFolderId);
    } else {
      window.alert(res.data?.error || 'Could not update publish status.');
    }
  }

  async function toggleContentLock(item) {
    if (!isDeveloperAuthorizedNow() || !item) return;
    const cid = String(item.contentId || item.id || '').trim();
    if (!cid) return;
    const nextLocked = !Boolean(item.isLocked);
    const patchBody = {
      contentId: cid,
      chapterId: String(item.chapterId || '1'),
      customFolderId: String(item.customFolderId || ''),
      category: String(item.category || 'SHEET_QUESTION').toUpperCase(),
      title: String(item.title || 'Untitled'),
      isLocked: nextLocked,
      isPro: nextLocked,
      premiumOnly: nextLocked,
      preserveExistingFile: true,
      notifyStudents: false
    };
    const [res, rtRes] = await Promise.all([
      api('/api/admin/content/upsert', 'POST', patchBody).catch(() => ({ ok: false, status: 0, data: {} })),
      mirrorContentToRtdb(cid, { ...item, ...patchBody })
    ]);
    if (res.ok || rtRes.ok) {
      if (typeof window.showToast === 'function') window.showToast(nextLocked ? '🔒 Item locked (Pro / hidden).' : '🔓 Item unlocked (Free).');
      refreshViewAfterContentMutation(item.chapterId, item.customFolderId);
    } else {
      window.alert(res.data?.error || 'Could not update lock status.');
    }
  }

  async function deleteContentItem(item) {
    if (!isDeveloperAuthorizedNow() || !item) return;
    const cid = String(item.contentId || item.id || '').trim();
    if (!cid) return;
    const label = item.title || cid;
    if (!window.confirm(`Remove "${label}" permanently from Firestore?\n\nLegacy files will never cause deletion errors.`)) return;
    const [res, rtRes] = await Promise.all([
      api('/api/admin/content/delete', 'POST', {
        contentId: cid,
        folderId: String(item.folderId || ''),
        confirmed: true
      }).catch(() => ({ ok: false, status: 0, data: {} })),
      mirrorContentToRtdb(cid, {
        ...item,
        isDeleted: true,
        isArchived: true,
        __deleted: true,
        isPublished: false,
        published: false,
        status: 'archived',
        deletedAt: new Date().toISOString()
      })
    ]);
    if (res.ok || rtRes.ok) {
      if (typeof window.showToast === 'function') window.showToast(`Removed "${label}".`);
      refreshViewAfterContentMutation(item.chapterId, item.customFolderId);
    } else {
      window.alert(res.data?.error || 'Could not delete item.');
    }
  }

  function editContentItem(item) {
    if (!isDeveloperAuthorizedNow() || !item) return;
    openAddContentModal(
      String(item.chapterId || '1'),
      String(item.category || 'SHEET_QUESTION').toUpperCase(),
      String(item.customFolderId || ''),
      '',
      item
    );
  }

  // --------------------------------------------------------------------------
  // 3. ALL REGISTERED FIREBASE AUTH USERS MODAL (DEVELOPER ONLY, PAGINATED)
  // --------------------------------------------------------------------------
  async function openAllFirebaseAuthUsersModal(page = 1, q = '', role = 'ALL', provider = 'ALL', status = 'ALL') {
    if (!verifiedDevRole) return;
    openModal('👥 All Registered Firebase Auth Users', '<div id="v417UsersBody" style="font-size:12.5px;color:#64748B;">Loading all Firebase Authentication accounts...</div>');
    const qs = new URLSearchParams({ page: String(page), pageSize: '50', q, role, provider, status });
    const res = await api(`/api/admin/auth-users?${qs.toString()}`, 'GET');
    const box = document.getElementById('v417UsersBody');
    if (!box) return;
    if (!res.ok) {
      box.innerHTML = `<div style="color:#DC2626;font-weight:700;">${esc(res.data.error || 'Access denied.')}</div>`;
      return;
    }
    const st = res.data.stats || {};
    const users = res.data.users || [];
    box.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:10px;">
        <div style="background:#EFF6FF;border-radius:8px;padding:7px;"><div style="font-size:10px;color:#1E40AF;">Total Users</div><div style="font-size:16px;font-weight:900;">${st.totalUsers || 0}</div></div>
        <div style="background:#ECFDF5;border-radius:8px;padding:7px;"><div style="font-size:10px;color:#065F46;">Students</div><div style="font-size:16px;font-weight:900;">${st.totalStudents || 0}</div></div>
        <div style="background:#FEF3C7;border-radius:8px;padding:7px;"><div style="font-size:10px;color:#92400E;">Verified</div><div style="font-size:16px;font-weight:900;">${st.verifiedAccounts || 0}</div></div>
      </div>
      <div style="display:flex;gap:6px;margin-bottom:8px;">
        <input id="v417UserQ" value="${esc(q)}" placeholder="Search Name, Email, or UID..." style="flex:1;padding:7px;border:1px solid #CBD5E1;border-radius:8px;font-size:12px;" />
        <button type="button" id="v417UserSearchBtn" style="padding:7px 12px;border:none;border-radius:8px;background:#1D4ED8;color:#FFFFFF;font-size:12px;font-weight:800;cursor:pointer;">Search</button>
      </div>
      <div>${users.map((u) => `
        <div style="border:1px solid #E2E8F0;border-radius:10px;padding:8px 10px;margin-bottom:7px;font-size:11.5px;background:#F8FAFC;">
          <div style="display:flex;justify-content:space-between;gap:6px;">
            <strong>${esc(u.displayName)}</strong>
            <span style="font-size:10px;font-weight:800;padding:2px 6px;border-radius:99px;background:${u.role === 'DEVELOPER' ? '#DBEAFE' : '#E2E8F0'};">${esc(u.role)} • ${esc(u.status)}</span>
          </div>
          <div>✉️ ${esc(u.email)} • ${u.emailVerified ? '✓ Verified' : 'Unverified'} • ${esc(u.provider)}</div>
          <div style="font-family:monospace;font-size:10px;color:#1E40AF;word-break:break-all;">UID: ${esc(u.uid)}</div>
          <div style="color:#64748B;font-size:10.5px;">Joined: ${u.createdAt ? esc(u.createdAt.slice(0, 10)) : 'Not Available'} • Last Sign-in: ${u.lastSignInAt ? esc(u.lastSignInAt.slice(0, 16).replace('T', ' ')) : 'Not Available'}</div>
        </div>
      `).join('')}</div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;font-size:11.5px;">
        <span>Page ${res.data.page} / ${res.data.totalPages} (${res.data.totalFiltered} matched)</span>
        <div style="display:flex;gap:6px;">
          ${page > 1 ? '<button type="button" id="v417PrevPg" style="padding:5px 10px;border:1px solid #CBD5E1;border-radius:7px;background:#fff;cursor:pointer;">Prev</button>' : ''}
          ${page < res.data.totalPages ? '<button type="button" id="v417NextPg" style="padding:5px 10px;border:1px solid #CBD5E1;border-radius:7px;background:#fff;cursor:pointer;">Next</button>' : ''}
        </div>
      </div>
    `;
    document.getElementById('v417UserSearchBtn').onclick = () => openAllFirebaseAuthUsersModal(1, document.getElementById('v417UserQ').value, role, provider, status);
    const prev = document.getElementById('v417PrevPg');
    const next = document.getElementById('v417NextPg');
    if (prev) prev.onclick = () => openAllFirebaseAuthUsersModal(page - 1, q, role, provider, status);
    if (next) next.onclick = () => openAllFirebaseAuthUsersModal(page + 1, q, role, provider, status);
  }

  // --------------------------------------------------------------------------
  // 4. ROLE-BASED NOTIFICATION BELL (DEVELOPER = COMPOSER+LOGS, STUDENT = READ-ONLY INBOX)
  // --------------------------------------------------------------------------
  const DEFAULT_APK_URL = 'https://github.com/shivangmanvar337-design/EGD360DRAWING/releases/download/v4.2.5/EGD-PRO-RELEASE.apk';
  const BUILTIN_NOTIF_FOLDERS = [
    ['QUESTIONS', '📁 QUESTIONS (Sheet & Assignment)'],
    ['Sheet Questions', '📐 Sheet Questions'],
    ['Assignment Questions', '📝 Assignment Questions'],
    ['PYQ', '🎓 PYQ (Previous Year Questions)'],
    ['Theory', '📘 Theory'],
    ['AI Solved Questions', '🤖 AI Solved Questions']
  ];
  const STUDENT_CACHE_TTL_MS = 60000;
  let studentDropdownCache = { at: 0, students: [], source: 'none' };

  function normalizeStudentRecord(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const uid = String(raw.uid || raw.id || '').trim();
    if (!uid) return null;
    const rawEmail = String(raw.email || '').trim();
    const email = (rawEmail && rawEmail !== 'Not Available') ? rawEmail : 'No Email';
    const candidateNames = [raw.displayName, raw.fullName, raw.name];
    let name = '';
    for (const c of candidateNames) {
      const s = String(c || '').trim();
      if (s && s !== 'Not Available') { name = s; break; }
    }
    if (!name) name = email !== 'No Email' ? email.split('@')[0] : 'Student';
    const role = String(raw.role || (uid === PRIMARY_DEV_UID ? 'DEVELOPER' : 'STUDENT')).toUpperCase();
    return {
      uid,
      name,
      email,
      role,
      label: `${name} — ${email} — ${uid}`
    };
  }

  async function loadStudentsForDropdown(forceRefresh = false) {
    const now = Date.now();
    if (!forceRefresh && studentDropdownCache.students.length > 0 && (now - studentDropdownCache.at) < STUDENT_CACHE_TTL_MS) {
      return { ok: true, students: studentDropdownCache.students, source: studentDropdownCache.source, cached: true };
    }

    const byUid = new Map();
    let source = 'none';
    let lastError = '';

    // 1. Primary source: paginated Firebase Auth users (Admin-only)
    try {
      let page = 1;
      let totalPages = 1;
      const maxPages = 20;
      let authOk = false;
      while (page <= totalPages && page <= maxPages) {
        const res = await api(`/api/admin/auth-users?page=${page}&pageSize=200&role=ALL`, 'GET');
        if (!res.ok || !Array.isArray(res.data && res.data.users)) {
          lastError = (res.data && res.data.error) || `HTTP ${res.status}`;
          break;
        }
        authOk = true;
        for (const u of res.data.users) {
          const norm = normalizeStudentRecord(u);
          if (norm) byUid.set(norm.uid, norm);
        }
        totalPages = Math.max(1, Number(res.data.totalPages || 1));
        page++;
      }
      if (authOk) source = 'auth-users';
    } catch (err) {
      lastError = (err && err.message) || 'Network error loading Auth users';
    }

    // 2. Fallback source: Premium dashboard merged user registry (RTDB + Firestore)
    if (byUid.size === 0) {
      try {
        const dash = await api('/api/admin/premium/dashboard', 'GET');
        if (dash.ok && Array.isArray(dash.data && dash.data.users)) {
          for (const u of dash.data.users) {
            const norm = normalizeStudentRecord(u);
            if (norm) byUid.set(norm.uid, norm);
          }
          source = 'dashboard';
          lastError = '';
        } else if (!lastError) {
          lastError = (dash.data && dash.data.error) || `HTTP ${dash.status}`;
        }
      } catch (err) {
        if (!lastError) lastError = (err && err.message) || 'Network error loading users';
      }
    }

    const students = Array.from(byUid.values()).sort((a, b) => {
      if (a.role !== b.role) return a.role === 'STUDENT' ? -1 : 1;
      const nameCmp = a.name.toLowerCase().localeCompare(b.name.toLowerCase());
      if (nameCmp !== 0) return nameCmp;
      return a.email.toLowerCase().localeCompare(b.email.toLowerCase());
    });

    if (students.length > 0 || source !== 'none') {
      studentDropdownCache = { at: now, students, source };
      return { ok: true, students, source, cached: false };
    }
    return { ok: false, students: [], source: 'none', error: lastError || 'Unable to load students list.' };
  }

  function buildStudentDropdownOptionsHtml(students, filterQuery = '', selectedUid = '') {
    const q = String(filterQuery || '').trim().toLowerCase();
    const sel = String(selectedUid || '').trim();
    const filtered = q
      ? students.filter((u) => u.label.toLowerCase().includes(q) || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || u.uid.toLowerCase().includes(q))
      : students;
    const onlyStudents = filtered.filter((u) => u.role !== 'DEVELOPER');
    const devs = filtered.filter((u) => u.role === 'DEVELOPER');

    let html = `<option value="">${filtered.length ? '-- Select Student (Name — Email — UID) --' : '-- No matching students found --'}</option>`;
    if (onlyStudents.length) {
      html += `<optgroup label="Students (${onlyStudents.length})">` +
        onlyStudents.map((u) => `<option value="${esc(u.uid)}" ${u.uid === sel ? 'selected' : ''}>${esc(u.label)}</option>`).join('') +
        '</optgroup>';
    }
    if (devs.length) {
      html += `<optgroup label="Developer Account (Testing)">` +
        devs.map((u) => `<option value="${esc(u.uid)}" ${u.uid === sel ? 'selected' : ''}>${esc(u.label)}</option>`).join('') +
        '</optgroup>';
    }
    return { html, count: filtered.length };
  }

  async function populateNotifFolders(chSel, fldSel, apkInp, targetVal) {
    if (!fldSel) return;
    if (targetVal === 'APP_UPDATE') {
      fldSel.innerHTML = '<option value="APP_UPDATE" selected>🚀 App Update (Latest APK Download)</option>';
      fldSel.value = 'APP_UPDATE';
      if (apkInp && !apkInp.value.trim()) apkInp.value = window.__egdLatestApkUrl || DEFAULT_APK_URL;
      return;
    }
    if (apkInp && apkInp.value.trim() === (window.__egdLatestApkUrl || DEFAULT_APK_URL)) apkInp.value = '';
    if (targetVal === '8') {
      fldSel.innerHTML = '<option value="GTU Syllabus" selected>📘 GTU Syllabus PDF</option>';
      fldSel.value = 'GTU Syllabus';
      return;
    }
    fldSel.innerHTML = BUILTIN_NOTIF_FOLDERS.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('') +
      '<option value="" disabled>— Loading custom folders… —</option>';
    try {
      const res = await api('/api/folders?chapterId=' + encodeURIComponent(targetVal), 'GET');
      if (chSel && chSel.value !== targetVal) return;
      const custom = (res.ok && Array.isArray(res.data && res.data.folders)) ? res.data.folders.filter(f => f && f.deleting !== true) : [];
      const customOpts = custom.map(f => `<option value="CUSTOM::${esc(f.folderId)}">📂 ${esc(f.name || 'Custom Folder')}</option>`).join('');
      fldSel.innerHTML = BUILTIN_NOTIF_FOLDERS.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('') + customOpts;
    } catch (_) {
      if (chSel && chSel.value === targetVal) {
        fldSel.innerHTML = BUILTIN_NOTIF_FOLDERS.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('');
      }
    }
  }

  async function resolveNotifImageUrl(imgUrlInpId, imgFileInpId, statusElId) {
    let imageUrl = String((document.getElementById(imgUrlInpId)?.value || '')).trim();
    const imgFileInp = document.getElementById(imgFileInpId);
    const imgFile = imgFileInp && imgFileInp.files && imgFileInp.files[0] ? imgFileInp.files[0] : null;
    if (imgFile && !imageUrl) {
      const stEl = document.getElementById(statusElId);
      if (stEl) stEl.textContent = 'Uploading photo ' + imgFile.name + ' to Cloudinary (0%)…';
      const uploaded = await uploadFileToCloudinary(imgFile, (pct) => {
        if (stEl) stEl.textContent = pct >= 100
          ? '✓ Photo uploaded to Cloudinary (100%)'
          : 'Uploading photo ' + imgFile.name + ' to Cloudinary (' + pct + '%)…';
      });
      imageUrl = uploaded.secureUrl;
    }
    return imageUrl;
  }

  function refreshLiveApkVersion(chSel, apkInp) {
    fetch('/version.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(v => {
      const liveUrl = v && (v.apkDownloadUrl || v.downloadUrl || (v.android && v.android.apkUrl));
      if (liveUrl) {
        window.__egdLatestApkUrl = String(liveUrl);
        if (chSel && chSel.value === 'APP_UPDATE' && apkInp) apkInp.value = String(liveUrl);
      }
    }).catch(() => {});
  }

  function openSendIndividualNotificationModal(preselectedUid = '') {
    if (!isDeveloperAuthorizedNow()) return;
    const cleanPreselected = String(preselectedUid || '').trim();
    openModal('🔔 Send Individual Notification (By UID)', `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:10px;">
        <button type="button" id="v417SwitchToAllBtn" style="padding:8px 10px;border:1px solid #CBD5E1;border-radius:9px;background:#F8FAFC;color:#334155;font-size:12px;font-weight:800;cursor:pointer;">📢 All Students</button>
        <button type="button" style="padding:8px 10px;border:1.5px solid #1D4ED8;border-radius:9px;background:#1D4ED8;color:#FFFFFF;font-size:12px;font-weight:900;cursor:default;">🎯 Individual (By UID)</button>
      </div>
      <div style="background:#EFF6FF;border:1px solid #BFDBFE;border-radius:12px;padding:12px;margin-bottom:12px;box-sizing:border-box;">
        <div style="font-weight:900;font-size:13.5px;color:#1E3A8A;margin-bottom:8px;">🎯 Send Individual Notification (By UID)</div>
        <div style="background:#FFFFFF;border:1.5px solid #93C5FD;border-radius:10px;padding:9px 10px;margin-bottom:8px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:5px;">
            <label for="v417IndStudentSelect" style="font-size:11.5px;font-weight:900;color:#1E3A8A;">Select Student (Name — Email — UID)</label>
            <button type="button" id="v417IndStudentRefreshBtn" style="padding:3px 8px;border:1px solid #BFDBFE;border-radius:7px;background:#EFF6FF;color:#1E40AF;font-size:10.5px;font-weight:800;cursor:pointer;">↻ Refresh</button>
          </div>
          <input id="v417IndStudentFilter" type="search" placeholder="Search / filter by Name, Email, or UID..." style="width:100%;padding:7px 9px;border:1px solid #CBD5E1;border-radius:8px;margin-bottom:6px;box-sizing:border-box;font-size:12px;" />
          <select id="v417IndStudentSelect" style="width:100%;padding:9px 10px;border:1px solid #CBD5E1;border-radius:8px;box-sizing:border-box;background:#FFFFFF;font-size:12px;font-weight:700;">
            <option value="">Loading students…</option>
          </select>
          <div id="v417IndStudentStatus" style="font-size:10.5px;color:#475569;margin-top:4px;">Automatically loading registered students…</div>
        </div>
        <label for="v417IndUidInp" style="display:block;font-size:11.5px;font-weight:800;color:#1E3A8A;margin-bottom:4px;">Target Student UID (auto-filled when you select a student)</label>
        <input id="v417IndUidInp" value="${esc(cleanPreselected)}" placeholder="Select a student above or paste Firebase UID..." style="width:100%;padding:9px 10px;border:1px solid #CBD5E1;border-radius:9px;margin-bottom:4px;box-sizing:border-box;font-size:12px;font-family:monospace;background:#FFFFFF;" />
        <div id="v417IndSelectedChip" style="font-size:11px;color:#065F46;font-weight:700;min-height:15px;margin-bottom:7px;"></div>
        <input id="v417IndTitle" placeholder="Notification Title" style="width:100%;padding:9px 10px;border:1px solid #CBD5E1;border-radius:9px;margin-bottom:7px;box-sizing:border-box;font-size:13px;" />
        <textarea id="v417IndMsg" rows="2" placeholder="Notification Message..." style="width:100%;padding:9px 10px;border:1px solid #CBD5E1;border-radius:9px;margin-bottom:8px;box-sizing:border-box;font-size:13px;"></textarea>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px;">
          <div>
            <label style="display:block;font-size:11px;font-weight:800;color:#1E3A8A;margin-bottom:3px;">Platform</label>
            <select id="v417IndPlatform" style="width:100%;padding:8px 9px;border:1px solid #CBD5E1;border-radius:9px;box-sizing:border-box;background:#FFFFFF;font-size:12px;font-weight:700;">
              <option value="both">Android + Website</option>
              <option value="android">Android Only</option>
              <option value="web">Website Only</option>
            </select>
          </div>
          <div>
            <label style="display:block;font-size:11px;font-weight:800;color:#1E3A8A;margin-bottom:3px;">Target Chapter</label>
            <select id="v417IndCh" style="width:100%;padding:8px 9px;border:1px solid #CBD5E1;border-radius:9px;box-sizing:border-box;background:#FFFFFF;font-size:12px;font-weight:700;">
              ${Object.entries(CHAPTER_TITLES).map(([id, lbl]) => `<option value="${id}">${esc(lbl)}</option>`).join('')}
              <option value="APP_UPDATE">🚀 App Update (Latest APK)</option>
            </select>
          </div>
        </div>
        <label style="display:block;font-size:11.5px;font-weight:800;color:#1E3A8A;margin-bottom:4px;">Select Folder</label>
        <select id="v417IndFolder" style="width:100%;padding:9px 10px;border:1px solid #CBD5E1;border-radius:9px;margin-bottom:8px;box-sizing:border-box;background:#FFFFFF;font-size:13px;font-weight:700;"></select>
        <div style="margin-bottom:8px;padding:8px 10px;background:#ECFDF5;border:1px solid #6EE7B7;border-radius:9px;">
          <label style="display:block;font-size:11px;font-weight:800;color:#065F46;margin-bottom:4px;">🔗 Link / APK URL (optional)</label>
          <input id="v417IndApkUrl" value="" placeholder="https://... (auto-filled for App Update)" style="width:100%;padding:8px;border:1px solid #A7F3D0;border-radius:8px;box-sizing:border-box;font-size:12px;background:#FFFFFF;" />
        </div>
        <div style="margin-bottom:9px;padding:8px 10px;background:#F8FAFC;border:1px dashed #93C5FD;border-radius:9px;">
          <label style="display:block;font-size:11px;font-weight:800;color:#1E40AF;margin-bottom:4px;">📷 Attach Notification Photo (optional)</label>
          <input id="v417IndImgFile" type="file" accept="image/*" style="width:100%;font-size:12px;margin-bottom:5px;" />
          <input id="v417IndImgUrl" placeholder="Or paste Photo / Image URL (https://...)" style="width:100%;padding:7px 8px;border:1px solid #CBD5E1;border-radius:8px;box-sizing:border-box;font-size:12px;background:#FFFFFF;" />
          <div id="v417IndImgStatus" style="font-size:10.5px;color:#475569;margin-top:3px;">Photo is delivered only to the selected student.</div>
        </div>
        <button type="button" id="v417IndSendBtn" style="width:100%;padding:11px 14px;border:none;border-radius:10px;background:linear-gradient(135deg,#0B65D8,#1D4ED8);color:#FFFFFF;font-size:13.5px;font-weight:900;cursor:pointer;box-sizing:border-box;">🚀 Send to Selected Student</button>
      </div>
      <div id="v417IndNotifLogs" style="font-size:12px;color:#64748B;">Loading notification history...</div>
    `, () => {
      if (window.egdNotifications && typeof window.egdNotifications.renderDeveloperNotificationPanel === 'function') {
        window.egdNotifications.renderDeveloperNotificationPanel(document.getElementById('v417IndNotifLogs'));
      }

      const switchAllBtn = document.getElementById('v417SwitchToAllBtn');
      const filterInp = document.getElementById('v417IndStudentFilter');
      const studentSel = document.getElementById('v417IndStudentSelect');
      const refreshBtn = document.getElementById('v417IndStudentRefreshBtn');
      const statusEl = document.getElementById('v417IndStudentStatus');
      const uidInp = document.getElementById('v417IndUidInp');
      const chipEl = document.getElementById('v417IndSelectedChip');
      const chSel = document.getElementById('v417IndCh');
      const fldSel = document.getElementById('v417IndFolder');
      const apkInp = document.getElementById('v417IndApkUrl');
      const platSel = document.getElementById('v417IndPlatform');
      const sendBtn = document.getElementById('v417IndSendBtn');

      let loadedStudents = [];

      if (switchAllBtn) switchAllBtn.onclick = () => openDeveloperNotificationManagement();

      function updateSelectedChip(uid) {
        if (!chipEl) return;
        const clean = String(uid || '').trim();
        if (!clean) { chipEl.textContent = ''; return; }
        const match = loadedStudents.find((u) => u.uid === clean);
        if (match) {
          chipEl.style.color = '#065F46';
          chipEl.textContent = `✓ Selected: ${match.name} — ${match.email}`;
        } else {
          chipEl.style.color = '#92400E';
          chipEl.textContent = `Custom UID entered: ${clean}`;
        }
      }

      function renderStudentSelect() {
        if (!studentSel) return;
        const curUid = uidInp ? uidInp.value.trim() : '';
        const { html, count } = buildStudentDropdownOptionsHtml(loadedStudents, filterInp ? filterInp.value : '', curUid);
        studentSel.innerHTML = html;
        if (curUid && loadedStudents.some((u) => u.uid === curUid)) {
          studentSel.value = curUid;
        }
        updateSelectedChip(curUid);
        if (statusEl && loadedStudents.length > 0) {
          const q = filterInp ? filterInp.value.trim() : '';
          statusEl.style.color = '#065F46';
          statusEl.textContent = q
            ? `Showing ${count} of ${loadedStudents.length} student(s). Select one to auto-fill UID.`
            : `Loaded ${loadedStudents.length} account(s). Select any student to auto-fill UID.`;
        }
      }

      async function loadAndRenderStudents(forceRefresh = false) {
        if (statusEl) {
          statusEl.style.color = '#475569';
          statusEl.textContent = 'Loading registered students…';
        }
        if (refreshBtn) refreshBtn.disabled = true;
        if (studentSel && loadedStudents.length === 0) {
          studentSel.innerHTML = '<option value="">Loading students…</option>';
        }
        const res = await loadStudentsForDropdown(forceRefresh);
        if (refreshBtn) refreshBtn.disabled = false;
        if (!document.getElementById('v417IndStudentSelect')) return;

        if (res.ok) {
          loadedStudents = res.students || [];
          renderStudentSelect();
          if (loadedStudents.length === 0 && statusEl) {
            statusEl.style.color = '#92400E';
            statusEl.textContent = 'No registered students found. You can still enter a UID manually.';
          }
        } else {
          loadedStudents = [];
          studentSel.innerHTML = '<option value="">-- Could not load student list (enter UID manually) --</option>';
          if (statusEl) {
            statusEl.style.color = '#DC2626';
            statusEl.textContent = `${res.error || 'Could not load students.'} You can still paste a UID below.`;
          }
        }
      }

      if (studentSel) {
        studentSel.addEventListener('change', () => {
          const pickedUid = String(studentSel.value || '').trim();
          if (uidInp) uidInp.value = pickedUid;
          updateSelectedChip(pickedUid);
        });
      }
      if (uidInp) {
        uidInp.addEventListener('input', () => {
          const typed = String(uidInp.value || '').trim();
          if (studentSel) {
            studentSel.value = loadedStudents.some((u) => u.uid === typed) ? typed : '';
          }
          updateSelectedChip(typed);
        });
      }
      if (filterInp) {
        filterInp.addEventListener('input', renderStudentSelect);
      }
      if (refreshBtn) {
        refreshBtn.onclick = () => loadAndRenderStudents(true);
      }

      refreshLiveApkVersion(chSel, apkInp);
      if (chSel) {
        chSel.addEventListener('change', () => populateNotifFolders(chSel, fldSel, apkInp, chSel.value));
        populateNotifFolders(chSel, fldSel, apkInp, chSel.value);
      }

      // Automatically load Select Student Dropdown (Name — Email — UID) on modal open
      loadAndRenderStudents(false);

      if (sendBtn) {
        sendBtn.onclick = async () => {
          const targetUid = String((uidInp && uidInp.value) || '').trim();
          const title = (document.getElementById('v417IndTitle')?.value || '').trim();
          const message = (document.getElementById('v417IndMsg')?.value || '').trim();
          const platform = platSel ? platSel.value : 'both';
          const targetChapterId = chSel ? chSel.value : '1';
          const rawFolder = fldSel ? fldSel.value : '';
          const isAppUpdate = targetChapterId === 'APP_UPDATE' || rawFolder === 'APP_UPDATE';
          const rawLink = String((apkInp && apkInp.value) || '').trim();
          const finalLink = isAppUpdate ? (rawLink || window.__egdLatestApkUrl || DEFAULT_APK_URL) : rawLink;
          const isCustom = rawFolder.startsWith('CUSTOM::');
          const folderId = isCustom ? rawFolder.slice('CUSTOM::'.length) : '';
          const targetFolder = isAppUpdate ? 'APP_UPDATE' : (isCustom ? (fldSel.options[fldSel.selectedIndex]?.textContent || 'Custom Folder') : rawFolder);

          if (!targetUid) return window.alert('Please select a student from the dropdown or enter a valid Firebase UID.');
          if (!title || !message) return window.alert('Enter both title and message.');

          sendBtn.disabled = true;
          sendBtn.textContent = 'Sending…';
          try {
            const imageUrl = await resolveNotifImageUrl('v417IndImgUrl', 'v417IndImgFile', 'v417IndImgStatus');
            const res = await api('/api/admin/send-notification', 'POST', {
              title,
              message,
              imageUrl,
              targetChapterId: isAppUpdate ? 'APP_UPDATE' : targetChapterId,
              targetFolder,
              folderId,
              category: isAppUpdate ? 'App and Website Updates' : 'General Announcements',
              type: isAppUpdate ? 'APP_UPDATE' : 'MANUAL',
              apkDownloadUrl: isAppUpdate ? finalLink : '',
              targetUrl: finalLink,
              deepLink: finalLink,
              platform,
              audience: 'individual',
              recipientType: 'individual',
              targetUid
            });
            if (res.ok) {
              const accepted = Number(res.data?.report?.successCount ?? res.data?.report?.sent ?? 0);
              const matched = loadedStudents.find((u) => u.uid === targetUid);
              const who = matched ? `${matched.name} (${targetUid})` : targetUid;
              if (typeof window.showToast === 'function') {
                window.showToast(
                  accepted > 0
                    ? `Sent to ${who} (FCM accepted: ${accepted}).`
                    : `Saved to ${who}'s inbox (0 active push devices found).`
                );
              }
              if (window.egdNotifications) window.egdNotifications.renderDeveloperNotificationPanel(document.getElementById('v417IndNotifLogs'));
            } else {
              window.alert((res.data && res.data.error) || 'Failed to send individual notification.');
            }
          } catch (err) {
            window.alert((err && err.message) || 'Failed to send individual notification.');
          } finally {
            sendBtn.disabled = false;
            sendBtn.textContent = '🚀 Send to Selected Student';
          }
        };
      }
    });
  }

  function openDeveloperNotificationManagement() {
    if (!isDeveloperAuthorizedNow()) return;
    openModal('🔔 Developer Notification Management', `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:10px;">
        <button type="button" style="padding:8px 10px;border:1.5px solid #1D4ED8;border-radius:9px;background:#1D4ED8;color:#FFFFFF;font-size:12px;font-weight:900;cursor:default;">📢 All Students</button>
        <button type="button" id="v417SwitchToIndividualBtn" style="padding:8px 10px;border:1px solid #93C5FD;border-radius:9px;background:#EFF6FF;color:#1E3A8A;font-size:12px;font-weight:800;cursor:pointer;">🎯 Individual (By UID)</button>
      </div>
      <div style="background:#EFF6FF;border:1px solid #BFDBFE;border-radius:12px;padding:12px;margin-bottom:12px;box-sizing:border-box;">
        <div style="font-weight:900;font-size:13.5px;color:#1E3A8A;margin-bottom:8px;">📢 Send Manual Notification (All Students)</div>
        <input id="v417NotifTitle" placeholder="Notification Title" style="width:100%;padding:9px 10px;border:1px solid #CBD5E1;border-radius:9px;margin-bottom:7px;box-sizing:border-box;font-size:13px;" />
        <textarea id="v417NotifMsg" rows="2" placeholder="Notification Message..." style="width:100%;padding:9px 10px;border:1px solid #CBD5E1;border-radius:9px;margin-bottom:8px;box-sizing:border-box;font-size:13px;"></textarea>
        <label style="display:block;font-size:11.5px;font-weight:800;color:#1E3A8A;margin-bottom:4px;">Select Chapter / Target</label>
        <select id="v417NotifCh" style="width:100%;padding:9px 10px;border:1px solid #CBD5E1;border-radius:9px;margin-bottom:8px;box-sizing:border-box;background:#FFFFFF;font-size:13px;font-weight:700;">
          ${Object.entries(CHAPTER_TITLES).map(([id, lbl]) => `<option value="${id}">${esc(lbl)}</option>`).join('')}
          <option value="APP_UPDATE">🚀 App Update (Latest APK)</option>
        </select>
        <label style="display:block;font-size:11.5px;font-weight:800;color:#1E3A8A;margin-bottom:4px;">Select Folder</label>
        <select id="v417NotifFolder" style="width:100%;padding:9px 10px;border:1px solid #CBD5E1;border-radius:9px;margin-bottom:8px;box-sizing:border-box;background:#FFFFFF;font-size:13px;font-weight:700;"></select>
        <div id="v417ApkUrlWrap" style="margin-bottom:8px;padding:8px 10px;background:#ECFDF5;border:1px solid #6EE7B7;border-radius:9px;">
          <label id="v417NotifLinkLabel" style="display:block;font-size:11px;font-weight:800;color:#065F46;margin-bottom:4px;">🔗 Link / APK URL (optional — opens automatically when student taps notification)</label>
          <input id="v417NotifApkUrl" value="" placeholder="https://... (auto-filled for App Update)" style="width:100%;padding:8px;border:1px solid #A7F3D0;border-radius:8px;box-sizing:border-box;font-size:12px;background:#FFFFFF;" />
        </div>
        <div style="margin-bottom:9px;padding:8px 10px;background:#F8FAFC;border:1px dashed #93C5FD;border-radius:9px;">
          <label style="display:block;font-size:11px;font-weight:800;color:#1E40AF;margin-bottom:4px;">📷 Attach Notification Photo (optional)</label>
          <input id="v417NotifImgFile" type="file" accept="image/*" style="width:100%;font-size:12px;margin-bottom:5px;" />
          <input id="v417NotifImgUrl" placeholder="Or paste Photo / Image URL (https://...)" style="width:100%;padding:7px 8px;border:1px solid #CBD5E1;border-radius:8px;box-sizing:border-box;font-size:12px;background:#FFFFFF;" />
          <div id="v417NotifImgStatus" style="font-size:10.5px;color:#475569;margin-top:3px;">Photo appears inside the notification for all students.</div>
        </div>
        <button type="button" id="v417NotifSendBtn" style="width:100%;padding:11px 14px;border:none;border-radius:10px;background:linear-gradient(135deg,#0B65D8,#1D4ED8);color:#FFFFFF;font-size:13.5px;font-weight:900;cursor:pointer;box-sizing:border-box;">🚀 Send to All Students</button>
      </div>
      <div id="v417DevNotifLogs" style="font-size:12px;color:#64748B;">Loading notification history...</div>
    `, () => {
      if (window.egdNotifications && typeof window.egdNotifications.renderDeveloperNotificationPanel === 'function') {
        window.egdNotifications.renderDeveloperNotificationPanel(document.getElementById('v417DevNotifLogs'));
      }
      const switchIndBtn = document.getElementById('v417SwitchToIndividualBtn');
      if (switchIndBtn) switchIndBtn.onclick = () => openSendIndividualNotificationModal();

      const chSel = document.getElementById('v417NotifCh');
      const fldSel = document.getElementById('v417NotifFolder');
      const apkInp = document.getElementById('v417NotifApkUrl');

      refreshLiveApkVersion(chSel, apkInp);
      if (chSel) {
        chSel.addEventListener('change', () => populateNotifFolders(chSel, fldSel, apkInp, chSel.value));
        populateNotifFolders(chSel, fldSel, apkInp, chSel.value);
      }

      document.getElementById('v417NotifSendBtn').onclick = async () => {
        const title = (document.getElementById('v417NotifTitle').value || '').trim();
        const message = (document.getElementById('v417NotifMsg').value || '').trim();
        const targetChapterId = chSel ? chSel.value : '1';
        const rawFolder = fldSel ? fldSel.value : '';
        const isAppUpdate = targetChapterId === 'APP_UPDATE' || rawFolder === 'APP_UPDATE';
        const rawLink = String((apkInp && apkInp.value) || '').trim();
        const finalLink = isAppUpdate ? (rawLink || window.__egdLatestApkUrl || DEFAULT_APK_URL) : rawLink;
        const isCustom = rawFolder.startsWith('CUSTOM::');
        const folderId = isCustom ? rawFolder.slice('CUSTOM::'.length) : '';
        const targetFolder = isAppUpdate ? 'APP_UPDATE' : (isCustom ? (fldSel.options[fldSel.selectedIndex]?.textContent || 'Custom Folder') : rawFolder);
        if (!title || !message) return window.alert('Enter both title and message.');
        const sendBtn = document.getElementById('v417NotifSendBtn');
        if (sendBtn) { sendBtn.disabled = true; sendBtn.textContent = 'Sending…'; }
        try {
          const imageUrl = await resolveNotifImageUrl('v417NotifImgUrl', 'v417NotifImgFile', 'v417NotifImgStatus');
          const res = await api('/api/admin/send-notification', 'POST', {
            title,
            message,
            imageUrl,
            targetChapterId: isAppUpdate ? 'APP_UPDATE' : targetChapterId,
            targetFolder,
            folderId,
            category: isAppUpdate ? 'App and Website Updates' : 'General Announcements',
            type: isAppUpdate ? 'APP_UPDATE' : 'MANUAL',
            apkDownloadUrl: isAppUpdate ? finalLink : '',
            targetUrl: finalLink,
            deepLink: finalLink,
            platform: 'both',
            audience: 'all'
          });
          if (res.ok) {
            if (typeof window.showToast === 'function') window.showToast(isAppUpdate ? 'App Update notification sent with APK link!' : 'Notification accepted by FCM!');
            if (window.egdNotifications) window.egdNotifications.renderDeveloperNotificationPanel(document.getElementById('v417DevNotifLogs'));
          } else {
            window.alert((res.data && res.data.error) || 'Failed to send notification.');
          }
        } finally {
          if (sendBtn) { sendBtn.disabled = false; sendBtn.textContent = '🚀 Send to All Students'; }
        }
      };
    });
  }

  // Intercept Users button (Developer) & Notification Bell (Role-based)
  document.addEventListener('click', function onV417Click(ev) {
    const btn = ev.target && ev.target.closest ? ev.target.closest('button, .photo-top-icon-btn') : null;
    if (!btn) return;
    const txt = (btn.textContent || '').trim();
    if (verifiedDevRole && /3\.\s*Users|All Users/i.test(txt)) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      openAllFirebaseAuthUsersModal(1);
      return;
    }
    if (txt.includes('🔔') && window.STATE && window.STATE.isAuthenticated) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      if (verifiedDevRole) openDeveloperNotificationManagement();
      else if (window.egdNotifications) window.egdNotifications.open();
    }
  }, true);

  window.openSendIndividualNotificationModal = openSendIndividualNotificationModal;

  window.egdProductionV417 = {
    verifyServerDeveloperRole,
    openAddFolderModal,
    openAddContentModal,
    editContentItem,
    toggleContentPublish,
    toggleContentLock,
    deleteContentItem,
    uploadFileToCloudinary,
    openAllFirebaseAuthUsersModal,
    openDeveloperNotificationManagement,
    openSendIndividualNotificationModal,
    loadStudentsForDropdown,
    buildStudentDropdownOptionsHtml
  };

  if (typeof MutationObserver !== 'undefined') {
    const obs = new MutationObserver(() => scheduleEnforceRoleVisibility());
    const startObs = () => {
      const target = document.getElementById('appView') || document.body;
      if (target) obs.observe(target, { childList: true });
      verifyServerDeveloperRole();
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startObs);
    else startObs();
  }
})();
