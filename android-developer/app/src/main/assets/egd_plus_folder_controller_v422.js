/* EGD v4.2.2 — Single PLUS controller, folder-specific Add Content menu,
 * and Developer-only Three-Dot (Publish / Unpublish / Lock / Unlock) controller
 * for ALL built-in Chapters, built-in Folders, and Custom Folders.
 * Zero subtree MutationObserver loops; strictly idempotent DOM updates.
 */
(function installEgdV422SinglePlusAndFolderAddMenu() {
  if (window.__egdV422SinglePlusAndFolderAddMenu) return;
  window.__egdV422SinglePlusAndFolderAddMenu = true;
  const DEV_UID = 'wndMxxj8LmOGBYkJX7gklU9J9ty1';
  const RTDB_URL = 'https://gen-lang-client-0312185195-default-rtdb.firebaseio.com';
  const BUILTIN_STATE_CACHE_KEY = 'egd_builtin_folder_states_v1';
  const ALLOWED = new Set(['ALL_CHAPTERS','CHAPTER_DETAIL','CUSTOM_FOLDER','QUESTION_LIST','CHAPTER_THEORY']);
  const CATEGORIES = [
    ['SHEET_QUESTION','📐 Sheet Question'],
    ['ASSIGNMENT_QUESTION','📝 Assignment Question'],
    ['PYQ','🎓 GTU PYQ'],
    ['THEORY','📘 Theory'],
    ['PDF','📄 PDF Document'],
    ['IMAGE','🖼️ Image / Diagram']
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

  // -------------------- Built-in Folder & Chapter State Store --------------------
  let builtinStates = {};
  let builtinStatesFetchInFlight = null;
  try {
    const raw = localStorage.getItem(BUILTIN_STATE_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') builtinStates = parsed;
    }
  } catch (_) {}

  function saveLocalBuiltinStates() {
    try { localStorage.setItem(BUILTIN_STATE_CACHE_KEY, JSON.stringify(builtinStates)); } catch (_) {}
  }

  function getBuiltinState(key) {
    const rec = builtinStates && builtinStates[key];
    return {
      published: rec && typeof rec.published === 'boolean' ? rec.published : true,
      locked: rec && typeof rec.locked === 'boolean' ? rec.locked : false
    };
  }

  async function getFreshIdToken() {
    try {
      if (typeof window.getFreshFirebaseIdToken === 'function') {
        const t = await window.getFreshFirebaseIdToken();
        if (t) return t;
      }
      if (window.firebase && firebase.auth && firebase.auth().currentUser) {
        return await firebase.auth().currentUser.getIdToken();
      }
      if (window.STATE && STATE.user && STATE.user.idToken) return STATE.user.idToken;
    } catch (_) {}
    return '';
  }

  async function fetchBuiltinStatesFromRtdb(force = false) {
    if (builtinStatesFetchInFlight && !force) return builtinStatesFetchInFlight;
    builtinStatesFetchInFlight = (async () => {
      try {
        const tok = await getFreshIdToken();
        if (!tok) return builtinStates;
        const r = await fetch(`${RTDB_URL}/public_chapter_folders/__builtin_states.json?auth=${encodeURIComponent(tok)}`);
        if (!r.ok) return builtinStates;
        const data = await r.json().catch(() => null);
        if (data && typeof data === 'object') {
          builtinStates = data;
          saveLocalBuiltinStates();
        } else if (data === null) {
          builtinStates = {};
          saveLocalBuiltinStates();
        }
        schedule();
      } catch (_) {}
      finally { builtinStatesFetchInFlight = null; }
      return builtinStates;
    })();
    return builtinStatesFetchInFlight;
  }

  async function mutateBuiltinState(key, label, patch) {
    if (!isDev()) { toast('Access denied. Verified Developer only.'); return false; }
    const current = getBuiltinState(key);
    const next = {
      published: typeof patch.published === 'boolean' ? patch.published : current.published,
      locked: typeof patch.locked === 'boolean' ? patch.locked : current.locked,
      label: String(label || key),
      updatedAt: new Date().toISOString(),
      updatedBy: DEV_UID
    };
    const tok = await getFreshIdToken();
    if (!tok) { toast('Fresh developer sign-in token required.'); return false; }
    try {
      const r = await fetch(`${RTDB_URL}/public_chapter_folders/__builtin_states/${encodeURIComponent(key)}.json?auth=${encodeURIComponent(tok)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next)
      });
      if (!r.ok) throw new Error(`Firebase save failed (HTTP ${r.status})`);
      builtinStates[key] = next;
      saveLocalBuiltinStates();
      if (patch.published === true) toast(`Published “${label}”.`);
      else if (patch.published === false) toast(`Unpublished “${label}” (hidden from students).`);
      else if (patch.locked === true) toast(`Locked “${label}”.`);
      else if (patch.locked === false) toast(`Unlocked “${label}”.`);
      schedule();
      return true;
    } catch (err) {
      toast('Could not update folder state: ' + (err.message || 'Network error'));
      return false;
    }
  }

  window.getEgdBuiltinFolderState = getBuiltinState;
  window.refreshEgdBuiltinFolderStates = fetchBuiltinStatesFromRtdb;

  function closeBuiltinDropdown() {
    const existing = document.getElementById('egdV422BuiltinDropdown');
    if (existing) existing.remove();
  }

  function openBuiltinDropdown(anchorBtn, key, label) {
    if (!isDev()) { closeBuiltinDropdown(); return; }
    const existing = document.getElementById('egdV422BuiltinDropdown');
    if (existing && existing.dataset.key === key) { existing.remove(); return; }
    closeBuiltinDropdown();
    document.querySelectorAll('[data-egd-v422-folder-menu="open"]').forEach(m => { m.style.display = 'none'; m.dataset.egdV422FolderMenu = 'closed'; });

    const menu = document.createElement('div');
    menu.id = 'egdV422BuiltinDropdown';
    menu.dataset.key = key;
    menu.dataset.egdV422FolderMenu = 'open';
    const rect = anchorBtn.getBoundingClientRect();
    const menuW = 176;
    const menuH = 194;
    const left = Math.max(10, Math.min(window.innerWidth - menuW - 10, rect.right - menuW));
    const top = (rect.bottom + 6 + menuH > window.innerHeight - 10)
      ? Math.max(10, rect.top - menuH - 6)
      : (rect.bottom + 6);
    menu.style.cssText = `position:fixed;left:${left}px;top:${top}px;width:${menuW}px;z-index:2147483610;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:14px;box-shadow:0 14px 36px rgba(15,23,42,.22);padding:6px;box-sizing:border-box;`;

    const items = [
      { action: 'PUBLISH', text: 'Publish', icon: '✓', iconBg: '#16A34A', color: '#166534', patch: { published: true } },
      { action: 'UNPUBLISH', text: 'Unpublish', icon: '⊘', iconBg: '#EF4444', color: '#DC2626', patch: { published: false } },
      { action: 'LOCK', text: 'Lock', icon: '🔒', iconBg: '#EFF6FF', color: '#1D4ED8', patch: { locked: true } },
      { action: 'UNLOCK', text: 'Unlock', icon: '🔓', iconBg: '#ECFDF5', color: '#15803D', patch: { locked: false } }
    ];

    items.forEach((it, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.egdBuiltinAction = it.action;
      btn.style.cssText = `display:flex;align-items:center;gap:10px;width:100%;padding:10px 11px;border:0;${idx < items.length - 1 ? 'border-bottom:1px solid #F1F5F9;' : ''}border-radius:8px;background:#FFFFFF;color:${it.color};font-size:13.5px;font-weight:800;cursor:pointer;text-align:left;`;
      const badgeColor = (it.action === 'PUBLISH' || it.action === 'UNPUBLISH') ? '#FFFFFF' : it.color;
      btn.innerHTML = `<span style="width:22px;height:22px;border-radius:50%;background:${it.iconBg};color:${badgeColor};display:inline-flex;align-items:center;justify-content:center;font-size:12px;font-weight:900;flex:0 0 22px;">${it.icon}</span><span>${it.text}</span>`;
      btn.onclick = async e => {
        e.preventDefault();
        e.stopPropagation();
        closeBuiltinDropdown();
        await mutateBuiltinState(key, label, it.patch);
      };
      menu.appendChild(btn);
    });
    document.body.appendChild(menu);
  }

  document.addEventListener('click', e => {
    const menu = document.getElementById('egdV422BuiltinDropdown');
    if (menu && !menu.contains(e.target) && !(e.target && e.target.closest && e.target.closest('[data-egd-builtin-menu-btn="1"]'))) {
      closeBuiltinDropdown();
    }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeBuiltinDropdown(); });

  function attachStatusAndThreeDot(card, key, label) {
    if (!card || !key) return;
    const dev = isDev();
    const st = getBuiltinState(key);
    const sig = `${dev ? 1 : 0}:${st.published ? 1 : 0}:${st.locked ? 1 : 0}`;
    if (card.dataset.egdBuiltinKey === key && card.dataset.egdBuiltinSig === sig) {
      if (!dev || card.querySelector('[data-egd-builtin-menu-btn="1"]')) return;
    }
    card.dataset.egdBuiltinKey = key;
    card.dataset.egdBuiltinSig = sig;

    card.querySelectorAll('[data-egd-builtin-status-row="1"]').forEach(el => el.remove());

    if (!dev) {
      card.querySelectorAll('[data-egd-builtin-menu-btn="1"]').forEach(el => el.remove());
      if (st.published === false) {
        card.style.display = 'none';
        return;
      }
      card.style.display = '';
      if (st.locked === true) {
        card.dataset.egdStudentLocked = '1';
        card.style.opacity = '0.78';
        const titleTarget = card.querySelector('div > div') || card.firstElementChild;
        if (titleTarget) {
          const pill = document.createElement('div');
          pill.dataset.egdBuiltinStatusRow = '1';
          pill.style.cssText = 'display:flex;gap:5px;flex-wrap:wrap;margin-top:4px;';
          pill.innerHTML = '<span style="display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;background:#FEE2E2;color:#991B1B;font-size:10.5px;font-weight:900;">🔒 Locked</span>';
          titleTarget.appendChild(pill);
        }
      } else {
        delete card.dataset.egdStudentLocked;
        card.style.opacity = '';
      }
      return;
    }

    card.style.display = '';
    card.style.opacity = '';
    delete card.dataset.egdStudentLocked;

    if (!st.published || st.locked) {
      const titleTarget = card.querySelector('div > div:last-child') || card.firstElementChild;
      if (titleTarget) {
        const pillRow = document.createElement('div');
        pillRow.dataset.egdBuiltinStatusRow = '1';
        pillRow.style.cssText = 'display:flex;gap:5px;flex-wrap:wrap;margin-top:5px;';
        pillRow.innerHTML = `${!st.published ? '<span style="display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;background:#FEF3C7;color:#92400E;font-size:10.5px;font-weight:900;">Unpublished</span>' : ''}${st.locked ? '<span style="display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;background:#FEE2E2;color:#991B1B;font-size:10.5px;font-weight:900;">🔒 Locked</span>' : ''}`;
        titleTarget.appendChild(pillRow);
      }
    }

    let btn = card.querySelector('[data-egd-builtin-menu-btn="1"]');
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.egdBuiltinMenuBtn = '1';
      btn.textContent = '⋮';
      btn.title = 'Publish / Unpublish / Lock / Unlock';
      btn.setAttribute('aria-label', 'Manage ' + label);
      btn.style.cssText = 'width:34px;height:38px;min-width:34px;flex:0 0 34px;border:0;border-radius:10px;background:transparent;color:#1D4ED8;font-size:24px;line-height:1;font-weight:900;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;margin-left:4px;';
      btn.onclick = e => {
        e.preventDefault();
        e.stopPropagation();
        openBuiltinDropdown(btn, key, label);
      };
      card.appendChild(btn);
    }
  }

  function applyBuiltinMenusAndVisibility() {
    const root = document.getElementById('appView');
    if (!root) return;
    const ctx = screenContext();
    if (!isDev()) {
      closeBuiltinDropdown();
      root.querySelectorAll('[data-egd-builtin-menu-btn="1"]').forEach(el => el.remove());
    }

    if (ctx.screen === 'ALL_CHAPTERS') {
      const rows = Array.from(root.querySelectorAll('.mob-ch-row'));
      rows.forEach(row => {
        const oc = String(row.getAttribute('onclick') || '');
        const chMatch = oc.match(/openChapterDetail\((\d+)\)/);
        if (chMatch) {
          const chId = chMatch[1];
          const titleEl = row.querySelector('div[style*="font-weight:800"]');
          attachStatusAndThreeDot(row, `BUILTIN_CH_${chId}`, titleEl ? titleEl.textContent.trim() : `Chapter ${chId}`);
        } else if (/openSyllabusFolder/i.test(oc) || /Syllabus/i.test(row.textContent || '')) {
          attachStatusAndThreeDot(row, 'BUILTIN_SYLLABUS', 'Syllabus (Complete Syllabus PDF)');
        }
      });
    } else if (ctx.screen === 'CHAPTER_DETAIL') {
      const chId = String(ctx.chapterId || '1');
      const cards = Array.from(root.querySelectorAll('.photo-folder-row-card'));
      cards.forEach(card => {
        const txt = String(card.textContent || '');
        const oc = String(card.getAttribute('onclick') || '');
        let key = '';
        let label = '';
        if (card.dataset.egdAndroidQuestionsFolder === '1' || (/\bQUESTIONS\b/.test(txt) && !/SHEET QUESTIONS|ASSIGNMENT QUESTIONS|AI SOLVED/i.test(txt))) {
          key = `BUILTIN_CH_${chId}_QUESTIONS`; label = `Chapter ${chId} • QUESTIONS`;
        } else if (/SHEET QUESTIONS/i.test(txt) || /'Sheet Questions'/i.test(oc)) {
          key = `BUILTIN_CH_${chId}_SHEET`; label = `Chapter ${chId} • Sheet Questions`;
        } else if (/ASSIGNMENT QUESTIONS/i.test(txt) || /'Assignment Questions'/i.test(oc)) {
          key = `BUILTIN_CH_${chId}_ASSIGNMENT`; label = `Chapter ${chId} • Assignment Questions`;
        } else if (/AI SOLVED QUESTIONS/i.test(txt)) {
          key = `BUILTIN_CH_${chId}_AI_SOLVED`; label = `Chapter ${chId} • AI Solved Questions`;
        } else if (/\bPYQ\b/i.test(txt) || /'PYQ'/i.test(oc)) {
          key = `BUILTIN_CH_${chId}_PYQ`; label = `Chapter ${chId} • PYQ`;
        } else if (/\bTHEORY\b/i.test(txt) || /openChapterTheory/i.test(oc)) {
          key = `BUILTIN_CH_${chId}_THEORY`; label = `Chapter ${chId} • Theory`;
        }
        if (key) attachStatusAndThreeDot(card, key, label);
      });
    }
  }

  function canStudentOpenBuiltin(key) {
    if (isDev()) return true;
    const st = getBuiltinState(key);
    if (st.published === false) { toast('This folder is currently unpublished.'); return false; }
    if (st.locked === true) { toast('This folder is currently locked.'); return false; }
    return true;
  }

  function activeHeader() {
    const root = document.getElementById('appView');
    return root && (root.querySelector('.photo-top-bar, .mob-appbar') || root.querySelector('#gtuPyqBankScreen > div:first-child'));
  }
  function isLegacyPlus(el) {
    if (!el || el.id === 'egdCanonicalHeaderPlus' || (el.dataset && (el.dataset.egdFolderAddContent === '1' || el.dataset.egdBuiltinMenuBtn === '1'))) return false;
    const text = String(el.textContent || '').replace(/\s+/g,'').trim();
    const label = `${el.title || ''} ${el.getAttribute && (el.getAttribute('aria-label') || '')} ${el.id || ''} ${el.className || ''} ${el.getAttribute && (el.getAttribute('data-action') || '')}`.toLowerCase();
    const iconPlus = !!el.querySelector?.('svg[data-lucide="plus"],svg.lucide-plus,.lucide-plus,[data-icon="plus"],i.icon-plus');
    return /^[+＋]$/.test(text) || /^\+\s*(add|create)?/i.test(text) || iconPlus || /(?:add[-_ ]?(?:folder|content)|(?:dev|developer)[-_ ]?plus|egd.*plus)/i.test(label) ||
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
    const scr = String(s.screen || '');
    const chId = scr === 'CUSTOM_FOLDER'
      ? String(s.customFolderChapterId || s.selectedChapterId || '1')
      : String(s.selectedChapterId || '1');
    return {
      screen: scr,
      chapterId: chId,
      folderId: scr === 'CUSTOM_FOLDER' ? String(s.customFolderId || '') : '',
      category: scr === 'PYQ_LIST' ? 'PYQ' : (scr === 'CHAPTER_THEORY' ? 'THEORY' : String(s.selectedCategory || ''))
    };
  }
  function openCategoryPicker(chapterId, folderId = '', folderName = '', allowedIds = null) {
    if (!isDev()) { toast('Developer authorization required.'); return; }
    const allowedCats = Array.isArray(allowedIds) && allowedIds.length
      ? CATEGORIES.filter(([id]) => allowedIds.includes(id))
      : CATEGORIES;
    if (allowedCats.length === 1 && window.egdProductionV417 && typeof window.egdProductionV417.openAddContentModal === 'function') {
      window.egdProductionV417.openAddContentModal(String(chapterId || '1'), allowedCats[0][0], String(folderId || ''), String(folderName || ''));
      return;
    }
    const previous = document.getElementById('egdV422FolderAddPicker');
    if (previous) previous.remove();
    const layer = document.createElement('div');
    layer.id = 'egdV422FolderAddPicker';
    layer.style.cssText = 'position:fixed;inset:0;z-index:2147483605;background:rgba(15,23,42,.60);display:flex;align-items:center;justify-content:center;padding:14px;';
    layer.innerHTML = `<section style="width:min(94vw,440px);background:#fff;border-radius:18px;padding:17px;box-shadow:0 20px 60px rgba(0,0,0,.28);"><header style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;"><strong style="font-size:16px;color:#0F296B;">＋ Add Content</strong><button type="button" data-close="1" aria-label="Close" style="width:34px;height:34px;border:0;border-radius:10px;background:#EFF6FF;color:#1D4ED8;font-size:22px;">×</button></header><div style="font-size:12px;color:#64748B;margin-bottom:12px;">Chapter ${esc(chapterId)}${folderName ? ' • Folder: ' + esc(folderName) : ''}</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:9px;">${allowedCats.map(([id,label]) => `<button type="button" data-category="${id}" style="padding:14px 8px;border:1px solid #BFDBFE;border-radius:12px;background:#F8FBFF;color:#123477;font-weight:900;min-height:54px;">${label}</button>`).join('')}</div><div style="font-size:11px;color:#64748B;margin-top:12px;">Opens directly in this folder context. Does not redirect to Developer Dashboard.</div></section>`;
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
          window.egdProductionV417.openAddContentModal(String(chapterId || '1'), category, String(folderId || ''), String(folderName || ''));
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

    document.querySelectorAll(
      '#devPlusFab,#developerPlusFab,#devPlusAddBtn,.dev-only-fab,.dev-plus-fab,.devPlusFab,.egd-v417-header-plus,' +
      '[data-egd-v421-plus="1"],[data-egd-v422-plus="1"],[data-egd-legacy-plus="1"]'
    ).forEach(el => el.remove());

    const canonicals = Array.from(document.querySelectorAll('#egdCanonicalHeaderPlus'));
    if ((!ALLOWED.has(ctx.screen) && ctx.screen !== 'PYQ_LIST') || !header) {
      canonicals.forEach(el => el.remove());
      removeLegacyPlusIn(root);
      return;
    }

    canonicals.forEach(el => { if (!header.contains(el)) el.remove(); });
    let plus = header.querySelector('#egdCanonicalHeaderPlus');
    removeLegacyPlusIn(header);

    const headerControls = Array.from(header.querySelectorAll('button,a,[role="button"],.photo-top-icon-btn,.mob-appbar-btn'));
    const isBackControl = el => {
      const label = `${el.getAttribute?.('aria-label') || ''} ${el.title || ''} ${el.getAttribute?.('data-action') || ''} ${el.textContent || ''}`.toLowerCase();
      return /\bback\b|\bgo back\b|←|⟵/i.test(label) || /history\.back|goBack|navigateBack/i.test(el.getAttribute?.('onclick') || '');
    };
    const backButton = headerControls.find(isBackControl) || headerControls[0] || null;

    headerControls.forEach(el => {
      if (el !== backButton && el !== plus) el.remove();
    });

    header.style.display = 'flex';
    header.style.alignItems = 'center';
    header.style.gap = '10px';
    const title = Array.from(header.children).find(el => el !== backButton && el !== plus && !el.matches('button,a,[role="button"]'));
    if (title) { title.style.flex = '1 1 auto'; title.style.minWidth = '0'; title.style.textAlign = 'left'; }

    if (!isDev()) {
      if (plus) plus.remove();
      root.querySelectorAll('#egdCanonicalHeaderPlus,[data-egd-canonical-plus="1"]').forEach(el => el.remove());
      if (backButton) backButton.style.flex = '0 0 auto';
      return;
    }

    if (!plus) {
      plus = document.createElement('button');
      plus.id = 'egdCanonicalHeaderPlus';
      plus.dataset.egdCanonicalPlus = '1';
      plus.type = 'button';
      plus.className = header.classList.contains('photo-top-bar') ? 'photo-top-icon-btn' : 'mob-appbar-btn';
    }
    plus.type = 'button';
    plus.title = (ctx.screen === 'ALL_CHAPTERS' || ctx.screen === 'CHAPTER_DETAIL') ? 'Add Folder' : 'Add Content';
    plus.setAttribute('aria-label', plus.title);
    plus.textContent = '+';
    plus.style.cssText = 'width:44px;height:44px;min-width:44px;flex:0 0 44px;border:1.5px solid rgba(255,255,255,.38);border-radius:13px;background:linear-gradient(135deg,#0B65D8,#0645B7);color:#fff;font-size:29px;line-height:1;font-weight:900;box-shadow:0 4px 12px rgba(0,40,120,.22);cursor:pointer;display:inline-flex;align-items:center;justify-content:center;margin-left:auto;';
    plus.onclick = () => {
      if (!isDev()) { plus.remove(); toast('Verified Developer only.'); return; }
      const current = screenContext();
      if (current.screen === 'ALL_CHAPTERS' || current.screen === 'CHAPTER_DETAIL') {
        if (typeof window.openEgdV421CreateFolderDialog === 'function') window.openEgdV421CreateFolderDialog(current.screen === 'ALL_CHAPTERS' ? 'ALL' : current.chapterId);
        else toast('Create Folder form is unavailable.');
        return;
      }
      const catUpper = String(current.category || '').toUpperCase();
      if (current.screen === 'CUSTOM_FOLDER' && current.folderId) {
        openCategoryPicker(current.chapterId, current.folderId, window.STATE.customFolderName || 'Custom Folder', ['SHEET_QUESTION', 'ASSIGNMENT_QUESTION', 'PYQ', 'THEORY', 'PDF', 'IMAGE']);
      } else if (current.screen === 'QUESTION_LIST' && catUpper === 'QUESTIONS') {
        openCategoryPicker(current.chapterId, '', 'QUESTIONS', ['SHEET_QUESTION', 'ASSIGNMENT_QUESTION', 'PDF', 'IMAGE']);
      } else if (current.screen === 'CHAPTER_THEORY' || catUpper === 'THEORY') {
        openCategoryPicker(current.chapterId, '', 'Theory', ['THEORY', 'PDF', 'IMAGE']);
      } else if (current.screen === 'PYQ_LIST' || catUpper === 'PYQ') {
        openCategoryPicker(current.chapterId, '', 'PYQ', ['PYQ', 'PDF', 'IMAGE']);
      } else if (catUpper.includes('SHEET')) {
        openCategoryPicker(current.chapterId, '', 'Sheet Questions', ['SHEET_QUESTION', 'PDF', 'IMAGE']);
      } else if (catUpper.includes('ASSIGNMENT')) {
        openCategoryPicker(current.chapterId, '', 'Assignment Questions', ['ASSIGNMENT_QUESTION', 'PDF', 'IMAGE']);
      } else {
        openCategoryPicker(current.chapterId, current.folderId || '', window.STATE.customFolderName || '', ['SHEET_QUESTION', 'ASSIGNMENT_QUESTION', 'PYQ', 'THEORY', 'PDF', 'IMAGE']);
      }
    };
    if (!plus.isConnected || !header.contains(plus)) header.appendChild(plus);
    if (backButton && backButton !== plus) backButton.style.flex = '0 0 auto';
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
  let isApplying = false;
  function runApply() {
    if (isApplying) return;
    isApplying = true;
    try {
      normalizeHeader();
      ensureFolderPlusButtons();
      applyBuiltinMenusAndVisibility();
    } finally {
      isApplying = false;
    }
  }
  function schedule() {
    if (queued || isApplying) return;
    queued = true;
    setTimeout(() => { queued = false; runApply(); }, 60);
  }
  window.syncEgdV422PlusUI = function() { schedule(); };
  window.injectDeveloperPlusFab = function() { runApply(); return isDev(); };

  // Observe ONLY direct child replacements of #appView (screen switches) — NEVER subtree:true on body/document!
  const app = document.getElementById('appView');
  if (app && typeof MutationObserver !== 'undefined') {
    new MutationObserver(() => { if (!isApplying) schedule(); }).observe(app, { childList: true });
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { schedule(); fetchBuiltinStatesFromRtdb(true); } });
  window.addEventListener('focus', schedule);
  window.addEventListener('popstate', () => { closeBuiltinDropdown(); schedule(); });
  window.addEventListener('hashchange', () => { closeBuiltinDropdown(); schedule(); });

  const oldOpenAll = window.openAllChapters;
  if (typeof oldOpenAll === 'function' && !oldOpenAll.__egdV422SinglePlusWrap) {
    const wrappedAll = function(...args) {
      closeBuiltinDropdown();
      const result = oldOpenAll.apply(this, args);
      runApply();
      setTimeout(runApply, 120);
      return result;
    };
    wrappedAll.__egdV422SinglePlusWrap = true;
    window.openAllChapters = wrappedAll;
  }
  const oldOpenChapter = window.openChapterDetail;
  if (typeof oldOpenChapter === 'function' && !oldOpenChapter.__egdV422SinglePlusWrap) {
    const wrapped = function(chId, ...rest) {
      if (!canStudentOpenBuiltin(`BUILTIN_CH_${chId}`)) return;
      if (window.STATE) { STATE.selectedChapterId = Number(chId) || chId; STATE.customFolderChapterId = ''; STATE.customFolderId = ''; }
      closeBuiltinDropdown();
      const result = oldOpenChapter.apply(this, [chId, ...rest]);
      runApply(); setTimeout(runApply, 150);
      return result;
    };
    wrapped.__egdV422SinglePlusWrap = true; window.openChapterDetail = wrapped;
  }
  const oldOpenQuestionList = window.openQuestionList;
  if (typeof oldOpenQuestionList === 'function' && !oldOpenQuestionList.__egdV422SinglePlusWrap) {
    const wrapped = function(chId, cat, ...rest) {
      const up = String(cat || '').toUpperCase();
      const key = up === 'QUESTIONS' ? `BUILTIN_CH_${chId}_QUESTIONS`
        : up.includes('SHEET') ? `BUILTIN_CH_${chId}_SHEET`
        : up.includes('ASSIGNMENT') ? `BUILTIN_CH_${chId}_ASSIGNMENT`
        : up === 'PYQ' ? `BUILTIN_CH_${chId}_PYQ` : '';
      if (key && !canStudentOpenBuiltin(key)) return;
      closeBuiltinDropdown();
      const result = oldOpenQuestionList.apply(this, [chId, cat, ...rest]);
      schedule();
      return result;
    };
    wrapped.__egdV422SinglePlusWrap = true; window.openQuestionList = wrapped;
  }
  const oldOpenTheory = window.openChapterTheory;
  if (typeof oldOpenTheory === 'function' && !oldOpenTheory.__egdV422SinglePlusWrap) {
    const wrapped = function(chId, ...rest) {
      if (!canStudentOpenBuiltin(`BUILTIN_CH_${chId}_THEORY`)) return;
      closeBuiltinDropdown();
      const result = oldOpenTheory.apply(this, [chId, ...rest]);
      schedule();
      return result;
    };
    wrapped.__egdV422SinglePlusWrap = true; window.openChapterTheory = wrapped;
  }
  const oldOpenPyq = window.openChapterPyqBank;
  if (typeof oldOpenPyq === 'function' && !oldOpenPyq.__egdV422SinglePlusWrap) {
    const wrappedPyq = function(u, ...rest) {
      const chKey = Number(u || 1) <= 7 ? Number(u || 1) : 6;
      if (!canStudentOpenBuiltin(`BUILTIN_CH_${chKey}_PYQ`)) return;
      closeBuiltinDropdown();
      const result = oldOpenPyq.apply(this, [u, ...rest]);
      runApply(); setTimeout(runApply, 120);
      return result;
    };
    wrappedPyq.__egdV422SinglePlusWrap = true; window.openChapterPyqBank = wrappedPyq;
  }
  const oldOpenSyllabus = window.openSyllabusFolder;
  if (typeof oldOpenSyllabus === 'function' && !oldOpenSyllabus.__egdV422SinglePlusWrap) {
    const wrapped = function(...args) {
      if (!canStudentOpenBuiltin('BUILTIN_SYLLABUS')) return;
      closeBuiltinDropdown();
      const result = oldOpenSyllabus.apply(this, args);
      schedule();
      return result;
    };
    wrapped.__egdV422SinglePlusWrap = true; window.openSyllabusFolder = wrapped;
  }

  setInterval(() => { if (document.visibilityState !== 'hidden') schedule(); }, 900);
  setTimeout(() => { fetchBuiltinStatesFromRtdb(false); schedule(); }, 250);
})();
