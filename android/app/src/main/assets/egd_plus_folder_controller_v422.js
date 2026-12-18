/* EGD v4.2.2 — Single PLUS controller and folder-specific Add Content menu.
 * This final controller supersedes legacy injectors; it does not rely on CSS-only hiding.
 */
(function installEgdV422SinglePlusAndFolderAddMenu() {
  if (window.__egdV422SinglePlusAndFolderAddMenu) return;
  window.__egdV422SinglePlusAndFolderAddMenu = true;
  const DEV_UID = 'wndMxxj8LmOGBYkJX7gklU9J9ty1';
  const ALLOWED = new Set(['ALL_CHAPTERS','CHAPTER_DETAIL','CUSTOM_FOLDER','QUESTION_LIST','CHAPTER_THEORY']);
  const CATEGORIES = [
    ['SHEET_QUESTION','📐 Sheet Question'],
    ['ASSIGNMENT_QUESTION','📝 Assignment Question'],
    ['PYQ','🎓 GTU PYQ'],
    ['THEORY','📘 Theory']
  ];
  const esc = v => String(v ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  const toast = msg => { if (typeof window.showToast === 'function') window.showToast(msg); };
  function isDev() {
    try {
      const s = window.STATE || {}, u = s.user || {};
      return !!(s.isAuthenticated && String(u.uid || '') === DEV_UID &&
        u.backendAdminVerified === true && String(u.backendAdminUid || '') === DEV_UID);
    } catch (_) { return false; }
  }
  function activeHeader() {
    const root = document.getElementById('appView');
    return root && root.querySelector('.photo-top-bar, .mob-appbar');
  }
  function isLegacyPlus(el) {
    if (!el || el.id === 'egdCanonicalHeaderPlus') return false;
    const text = String(el.textContent || '').replace(/\s+/g,'').trim();
    const label = `${el.title || ''} ${el.getAttribute && (el.getAttribute('aria-label') || '')} ${el.id || ''} ${el.className || ''} ${el.getAttribute && (el.getAttribute('data-action') || '')}`.toLowerCase();
    return /^[+＋]$/.test(text) || /(?:add[-_ ]?(?:folder|content)|(?:dev|developer)[-_ ]?plus|egd.*plus)/i.test(label) ||
      !!(el.dataset && (el.dataset.egdV421Plus === '1' || el.dataset.egdV422Plus === '1' || el.dataset.egdLegacyPlus === '1'));
  }
  function removeLegacyPlusIn(root) {
    if (!root) return;
    root.querySelectorAll('#devPlusFab,#developerPlusFab,#devPlusAddBtn,.dev-only-fab,.dev-plus-fab,.devPlusFab,[data-egd-v421-plus="1"],[data-egd-v422-plus="1"],[data-egd-legacy-plus="1"]').forEach(el => el.remove());
    root.querySelectorAll('button,a,[role="button"],.photo-top-icon-btn,.mob-appbar-btn').forEach(el => {
      if (el.id !== 'egdCanonicalHeaderPlus' && isLegacyPlus(el)) el.remove();
    });
  }
  function screenContext() {
    const s = window.STATE || {};
    return { screen: String(s.screen || ''), chapterId: String(s.customFolderChapterId || s.selectedChapterId || '1'), folderId: String(s.customFolderId || ''), category: String(s.selectedCategory || '') };
  }
  function openCategoryPicker(chapterId, folderId = '', folderName = '') {
    if (!isDev()) { toast('Developer authorization required.'); return; }
    const previous = document.getElementById('egdV422FolderAddPicker');
    if (previous) previous.remove();
    const layer = document.createElement('div');
    layer.id = 'egdV422FolderAddPicker';
    layer.style.cssText = 'position:fixed;inset:0;z-index:2147483605;background:rgba(15,23,42,.60);display:flex;align-items:center;justify-content:center;padding:14px;';
    layer.innerHTML = `<section style="width:min(94vw,440px);background:#fff;border-radius:18px;padding:17px;box-shadow:0 20px 60px rgba(0,0,0,.28);"><header style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;"><strong style="font-size:16px;color:#0F296B;">＋ Add Content</strong><button type="button" data-close="1" aria-label="Close" style="width:34px;height:34px;border:0;border-radius:10px;background:#EFF6FF;color:#1D4ED8;font-size:22px;">×</button></header><div style="font-size:12px;color:#64748B;margin-bottom:12px;">Chapter ${esc(chapterId)}${folderName ? ' • Folder: ' + esc(folderName) : ''}</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:9px;">${CATEGORIES.map(([id,label]) => `<button type="button" data-category="${id}" style="padding:14px 8px;border:1px solid #BFDBFE;border-radius:12px;background:#F8FBFF;color:#123477;font-weight:900;min-height:54px;">${label}</button>`).join('')}</div><div style="font-size:11px;color:#64748B;margin-top:12px;">This form opens here. It does not navigate to Developer Dashboard.</div></section>`;
    layer.querySelector('[data-close]').onclick = () => layer.remove();
    layer.addEventListener('click', e => { if (e.target === layer) layer.remove(); });
    layer.querySelectorAll('[data-category]').forEach(btn => btn.addEventListener('click', async () => {
      if (!isDev()) { layer.remove(); toast('Access denied.'); return; }
      const category = btn.dataset.category;
      try {
        if (window.egdProductionV417 && typeof window.egdProductionV417.verifyServerDeveloperRole === 'function') {
          const verified = await window.egdProductionV417.verifyServerDeveloperRole();
          if (!verified) throw new Error('Server did not verify the Developer role.');
        }
        if (!isDev()) throw new Error('Developer authorization expired. Sign in again.');
        if (window.egdProductionV417 && typeof window.egdProductionV417.openAddContentModal === 'function') {
          layer.remove();
          window.egdProductionV417.openAddContentModal(String(chapterId || '1'), category, String(folderId || ''));
        } else throw new Error('Content form is unavailable. Reload the app.');
      } catch (err) { toast(err.message || 'Could not open content form.'); }
    }));
    document.body.appendChild(layer);
  }
  window.openEgdV422FolderAddContentPicker = openCategoryPicker;

  function normalizeHeader() {
    const root = document.getElementById('appView');
    if (!root) return;
    const ctx = screenContext();
    const header = activeHeader();
    // Purge legacy floating/header IDs globally, but keep per-folder PLUS controls.
    document.querySelectorAll('#devPlusFab,#developerPlusFab,#devPlusAddBtn,.dev-only-fab,.dev-plus-fab,.devPlusFab,[data-egd-v421-plus="1"],[data-egd-v422-plus="1"],[data-egd-legacy-plus="1"]').forEach(el => {
      if (!el.closest('[data-egd-managed-folder]')) el.remove();
    });
    // Purge duplicate IDs and old buttons even if a legacy screen wrapper just injected them.
    const allCanonical = Array.from(document.querySelectorAll('#egdCanonicalHeaderPlus'));
    allCanonical.slice(1).forEach(el => el.remove());
    if (!ALLOWED.has(ctx.screen) || !header) {
      allCanonical.forEach(el => el.remove());
      removeLegacyPlusIn(root);
      return;
    }
    const existing = header.querySelector('#egdCanonicalHeaderPlus') || null;
    removeLegacyPlusIn(header);
    // Remove PLUS-like controls from the header, without touching its Back or other navigation actions.
    header.querySelectorAll('button,a,[role="button"],.photo-top-icon-btn,.mob-appbar-btn').forEach(el => {
      if (el !== existing && isLegacyPlus(el)) el.remove();
    });
    if (!isDev()) {
      if (existing) existing.remove();
      root.querySelectorAll('#egdCanonicalHeaderPlus,[data-egd-canonical-plus="1"]').forEach(el => el.remove());
      return;
    }
    let plus = existing;
    if (!plus) {
      plus = document.createElement('button');
      plus.id = 'egdCanonicalHeaderPlus';
      plus.dataset.egdCanonicalPlus = '1';
      plus.type = 'button';
      plus.className = header.classList.contains('photo-top-bar') ? 'photo-top-icon-btn' : 'mob-appbar-btn';
    }
    plus.textContent = '+';
    plus.title = ctx.screen === 'ALL_CHAPTERS' || ctx.screen === 'CHAPTER_DETAIL' ? 'Add Folder' : 'Add Content';
    plus.setAttribute('aria-label', plus.title);
    plus.style.cssText = 'width:44px;height:44px;min-width:44px;flex:0 0 44px;border:1.5px solid rgba(255,255,255,.38);border-radius:13px;background:linear-gradient(135deg,#0B65D8,#0645B7);color:#fff;font-size:29px;line-height:1;font-weight:900;box-shadow:0 4px 12px rgba(0,40,120,.22);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;margin-left:auto;';
    plus.onclick = () => {
      if (!isDev()) { plus.remove(); toast('Verified Developer only.'); return; }
      const current = screenContext();
      if (current.screen === 'ALL_CHAPTERS' || current.screen === 'CHAPTER_DETAIL') {
        if (typeof window.openEgdV421CreateFolderDialog === 'function') window.openEgdV421CreateFolderDialog(current.screen === 'CHAPTER_DETAIL' ? current.chapterId : '');
        else toast('Create Folder form is unavailable.');
        return;
      }
      openCategoryPicker(current.chapterId, current.screen === 'CUSTOM_FOLDER' ? current.folderId : '', current.screen === 'CUSTOM_FOLDER' ? (window.STATE.customFolderName || '') : '');
    };
    if (!plus.isConnected || !header.contains(plus)) header.appendChild(plus);
    // After insertion, remove any racing legacy duplicates. Never infer the Back button by array position.
    header.querySelectorAll('button,a,[role="button"],.photo-top-icon-btn,.mob-appbar-btn').forEach(el => {
      if (el !== plus && isLegacyPlus(el)) el.remove();
    });
  }

  function ensureFolderPlusButtons() {
    const host = document.getElementById('egdV422CustomFolderCards');
    if (!host) return;
    const developer = isDev();
    host.querySelectorAll('[data-egd-folder-add-content="1"]').forEach(el => { if (!developer) el.remove(); });
    if (!developer) return;
    host.querySelectorAll('[data-egd-managed-folder]').forEach(card => {
      const actions = card.querySelector('div[style*="position:relative"][style*="display:flex"]');
      if (!actions || actions.querySelector('[data-egd-folder-add-content="1"]')) return;
      const folderId = String(card.dataset.egdManagedFolder || '');
      const chapterId = String(card.dataset.egdChapterId || (window.STATE && STATE.selectedChapterId) || '1');
      const folderName = String(card.dataset.egdFolderName || 'Custom Folder');
      const add = document.createElement('button');
      add.type = 'button'; add.dataset.egdFolderAddContent = '1';
      add.textContent = '+'; add.title = 'Add content to this folder'; add.setAttribute('aria-label', 'Add content to ' + folderName);
      add.style.cssText = 'width:40px;height:42px;flex:0 0 40px;border:1px solid #BFDBFE;border-radius:12px;background:linear-gradient(135deg,#0B65D8,#0645B7);color:#fff;font-size:26px;font-weight:900;cursor:pointer;margin-right:5px;';
      add.onclick = e => { e.preventDefault(); e.stopPropagation(); if (!isDev()) { add.remove(); return; } openCategoryPicker(chapterId, folderId, folderName); };
      const menuButton = actions.querySelector('button[title="Manage this folder"]');
      actions.insertBefore(add, menuButton || actions.firstChild);
    });
  }

  let queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    setTimeout(() => { queued = false; normalizeHeader(); ensureFolderPlusButtons(); }, 60);
  }
  // Replace the shared legacy entry point: all old wrappers now route back into one controller.
  window.injectDeveloperPlusFab = function() { normalizeHeader(); ensureFolderPlusButtons(); return isDev(); };
  const app = document.getElementById('appView');
  if (app && typeof MutationObserver !== 'undefined') new MutationObserver(schedule).observe(app, { childList:true, subtree:true, attributes:true, attributeFilter:['class','data-egd-managed-folder'] });
  if (document.body && typeof MutationObserver !== 'undefined') new MutationObserver(schedule).observe(document.body, { childList:true, subtree:true });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') schedule(); });
  window.addEventListener('focus', schedule);
  const oldOpenChapter = window.openChapterDetail;
  if (typeof oldOpenChapter === 'function' && !oldOpenChapter.__egdV422SinglePlusWrap) {
    const wrapped = function(...args) { const result = oldOpenChapter.apply(this,args); schedule(); return result; };
    wrapped.__egdV422SinglePlusWrap = true; window.openChapterDetail = wrapped;
  }
  const oldOpenQuestionList = window.openQuestionList;
  if (typeof oldOpenQuestionList === 'function' && !oldOpenQuestionList.__egdV422SinglePlusWrap) {
    const wrapped = function(...args) { const result = oldOpenQuestionList.apply(this,args); schedule(); return result; };
    wrapped.__egdV422SinglePlusWrap = true; window.openQuestionList = wrapped;
  }
  setInterval(() => { if (document.visibilityState !== 'hidden') schedule(); }, 900);
  setTimeout(schedule, 250);
})();
