/* Android-only virtual QUESTIONS folder: merges Sheet + Assignment presentation
 * while retaining original question IDs/categories and all solution/attachment links.
 * No Firestore/RTDB records are rewritten or deleted by this presentation layer.
 */
(function installAndroidQuestionsFolderV422() {
  if (window.__egdAndroidQuestionsFolderV422) return;
  window.__egdAndroidQuestionsFolderV422 = true;
  const WORKER = () => String(window.EGD_FCM_WORKER_URL || 'https://egd-pro-fcm-backend.shivangmanvar337.workers.dev').replace(/\/$/, '');
  const safe = v => String(v ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  const CACHE_LS_KEY = 'egd_android_q_cache_v1';
  let cached = new Map();
  let inFlight = new Map();
  try {
    const raw = localStorage.getItem(CACHE_LS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      Object.entries(parsed || {}).forEach(([k, v]) => { if (v && Array.isArray(v.items)) cached.set(k, v); });
    }
  } catch (_) {}
  function persistCache() {
    try {
      const obj = {};
      cached.forEach((v, k) => { obj[k] = v; });
      localStorage.setItem(CACHE_LS_KEY, JSON.stringify(obj));
    } catch (_) {}
  }
  function categoryName(v) {
    const c = String(v || '').toUpperCase();
    if (c === 'SHEET_QUESTION' || c === 'SHEET QUESTIONS') return 'Sheet Questions';
    if (c === 'ASSIGNMENT_QUESTION' || c === 'ASSIGNMENT QUESTIONS') return 'Assignment Questions';
    if (c === 'PYQ') return 'PYQ';
    if (c === 'THEORY') return 'Theory';
    return String(v || '');
  }
  function baseQuestions(chapterId) {
    const local = typeof window.getAllQuestions === 'function' ? window.getAllQuestions() : [];
    const extra = Array.isArray(window.STATE?.publishedContent) ? window.STATE.publishedContent : [];
    const all = [...local, ...extra].filter(q => Number(q.chapterId) === Number(chapterId) && ['Sheet Questions','Assignment Questions'].includes(categoryName(q.category || q.folder)));
    const seen = new Set();
    return all.filter(q => {
      const id = String(q.questionId || q.contentId || q.id || '').trim();
      if (!id || seen.has(id)) return false;
      seen.add(id); return true;
    });
  }
  async function fetchCentralQuestions(chapterId, force = false) {
    const key = String(chapterId);
    const previous = cached.get(key);
    if (!force && previous && Date.now() - previous.time < 45000) return previous.items;
    if (!force && inFlight.has(key)) return inFlight.get(key);
    const promise = (async () => {
      const token = typeof window.refreshFirebaseIdTokenForFcm === 'function'
        ? await window.refreshFirebaseIdTokenForFcm(false).catch(() => '')
        : String((window.STATE && STATE.user && STATE.user.idToken) || localStorage.getItem('egd_id_token') || '');
      if (!token) return previous ? previous.items : [];
      let response = null;
      let lastErr = null;
      const maxAttempts = 3;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), 12000) : null;
        try {
          response = await fetch(WORKER() + '/api/content/list?chapterId=' + encodeURIComponent(key), {
            headers: { Authorization:'Bearer ' + token, Accept:'application/json' },
            cache:'no-store',
            signal: controller ? controller.signal : undefined
          });
          if (response.ok) break;
          if ((response.status === 429 || response.status >= 500) && attempt < maxAttempts - 1) {
            await new Promise(r => setTimeout(r, 400 * Math.pow(3, attempt)));
            continue;
          }
          break;
        } catch (err) {
          lastErr = (err && err.name === 'AbortError') ? new Error('Timed out on slow internet.') : err;
          if (attempt < maxAttempts - 1) {
            await new Promise(r => setTimeout(r, 400 * Math.pow(3, attempt)));
            continue;
          }
          throw lastErr;
        } finally {
          if (timer) clearTimeout(timer);
        }
      }
      if (!response || !response.ok) throw new Error(`Content sync failed (HTTP ${response ? response.status : 0}).`);
      const data = await response.json().catch(() => ({}));
      const mapped = (Array.isArray(data.items) ? data.items : []).filter(x => !String(x.customFolderId || '').trim() && String(x.chapterId) === key && ['SHEET_QUESTION','ASSIGNMENT_QUESTION'].includes(String(x.category || '').toUpperCase())).map(x => {
        const effUrl = String(x.fileUrl || x.attachmentUrl || '');
        return {
          questionId: String(x.contentId || ''), contentId: String(x.contentId || ''), id: String(x.contentId || ''),
          chapterId: Number(x.chapterId || chapterId), category: categoryName(x.category), folder: categoryName(x.category),
          title: String(x.title || ''), questionText: String(x.statement || ''), description: String(x.statement || ''),
          originalNumber: String(x.questionNumber || x.assignmentNumber || x.contentId || ''),
          givenData: { dimensions: x.dimensions ? [x.dimensions] : [], angles: x.angles ? [x.angles] : [] },
          requiredConstruction: String(x.solutionText || x.stepsText || ''), solutionText: String(x.solutionText || ''),
          stepsText: String(x.stepsText || ''), fileUrl: effUrl, attachmentUrl: effUrl,
          attachmentDataUrl: effUrl, thumbnailUrl: String(x.thumbnailUrl || ''),
          fileProvider: String(x.fileProvider || ''), marks: String(x.marks || ''), centralized: true,
          published: x.isPublished === true || x.status === 'published'
        };
      });
      cached.set(key, { time:Date.now(), items:mapped });
      persistCache();
      return mapped;
    })().finally(() => { inFlight.delete(key); });
    inFlight.set(key, promise);
    return promise;
  }
  function mergeQuestions(chapterId, remote) {
    const local = baseQuestions(chapterId);
    const ids = new Set(local.map(q => String(q.questionId || q.contentId || q.id)));
    for (const q of remote || []) {
      const id = String(q.questionId || q.contentId || q.id || '');
      if (id && !ids.has(id)) { local.push(q); ids.add(id); }
    }
    local.sort((a,b) => {
      const aCat = categoryName(a.category || a.folder), bCat = categoryName(b.category || b.folder);
      if (aCat !== bCat) return aCat === 'Sheet Questions' ? -1 : 1;
      return String(a.questionId || a.originalNumber || '').localeCompare(String(b.questionId || b.originalNumber || ''), undefined, {numeric:true});
    });
    return local;
  }
  function transformChapterDetail(chapter) {
    const app = document.getElementById('appView');
    const shell = app && app.querySelector('.photo-app-shell');
    if (!shell || shell.dataset.egdQuestionsFolderDone === '1') return;
    const rows = Array.from(shell.querySelectorAll(':scope > .photo-folder-row-card'));
    const sheet = rows.find(x => /SHEET QUESTIONS/i.test(x.textContent || ''));
    const assign = rows.find(x => /ASSIGNMENT QUESTIONS/i.test(x.textContent || ''));
    if (!sheet || !assign) return;
    const chId = Number(chapter?.id || window.STATE?.selectedChapterId || 1);
    const local = baseQuestions(chId);
    const sheetCount = local.filter(q => categoryName(q.category || q.folder) === 'Sheet Questions').length;
    const assignCount = local.filter(q => categoryName(q.category || q.folder) === 'Assignment Questions').length;
    const card = document.createElement('div');
    card.className = 'photo-folder-row-card';
    card.dataset.egdAndroidQuestionsFolder = '1';
    card.style.cursor = 'pointer';
    card.onclick = () => window.openQuestionList(chId, 'QUESTIONS');
    card.innerHTML = `<div style="display:flex;align-items:center;gap:14px;min-width:0;"><div style="font-size:36px;line-height:1;">📁</div><div style="min-width:0;"><div style="font-size:17px;font-weight:900;color:#0F296B;">QUESTIONS</div><div data-egd-q-summary="1" style="font-size:12.5px;color:#1D4ED8;font-weight:700;">${sheetCount + assignCount} Questions • ${sheetCount} Sheet • ${assignCount} Assignment • All construction solutions retained</div></div></div><div class="photo-chevron-circle" style="background:#1D4ED8;width:34px;height:34px;font-size:18px;">›</div>`;
    sheet.insertAdjacentElement('beforebegin', card);
    sheet.remove(); assign.remove();
    const banner = shell.querySelector('.photo-wave-banner-2');
    if (banner) banner.querySelectorAll('div').forEach(el => {
      if (el.children.length === 0 && /Folders:/i.test(el.textContent || '')) el.textContent = '3 Folders: QUESTIONS • PYQ • THEORY • Question-Specific Steps';
    });
    // Remove the legacy desktop duplicate folder grid from Android only. The native photo folder cards are the single source of chapter navigation.
    app.querySelectorAll(':scope > .folder-grid').forEach(grid => {
      const duplicateRows = Array.from(grid.querySelectorAll('.folder-card'));
      duplicateRows.filter(x => /SHEET QUESTIONS|ASSIGNMENT QUESTIONS/i.test(x.textContent || '')).forEach(x => x.remove());
      const questionCard = document.createElement('div');
      questionCard.className = 'folder-card';
      questionCard.style.cssText = '--card-accent:#1D4ED8;--card-bg:#DBEAFE;cursor:pointer;';
      questionCard.innerHTML = `<div><div class="folder-icon-row"><div class="folder-icon">📁</div><span class="folder-badge">${sheetCount + assignCount} Questions</span></div><div class="folder-title">QUESTIONS</div><div class="folder-desc">All Sheet Questions and Assignment Questions in one folder. Original IDs, solutions, steps and attachments are retained.</div></div><div class="folder-footer"><span>${sheetCount} Sheet • ${assignCount} Assignment</span><span>Open QUESTIONS →</span></div>`;
      questionCard.onclick = () => window.openQuestionList(chId, 'QUESTIONS');
      grid.insertBefore(questionCard, grid.firstChild);
    });
    shell.dataset.egdQuestionsFolderDone = '1';
    // Refresh displayed totals from Firestore as well as the bundled question bank.
    fetchCentralQuestions(chId).then(remote => {
      const all = mergeQuestions(chId, remote);
      const sc = all.filter(q => categoryName(q.category || q.folder) === 'Sheet Questions').length;
      const ac = all.filter(q => categoryName(q.category || q.folder) === 'Assignment Questions').length;
      const summary = shell.querySelector('[data-egd-q-summary=\"1\"]');
      if (summary) summary.textContent = `${sc + ac} Questions • ${sc} Sheet • ${ac} Assignment • All construction solutions retained`;
      const badge = app.querySelector('.folder-grid .folder-card .folder-badge');
      if (badge) badge.textContent = `${sc + ac} Questions`;
    }).catch(() => {});
  }
  function buildStyledQuestionCard(q, index, chapterId) {
    const id = String(q.questionId || q.contentId || q.id || `Q${index + 1}`);
    const cat = categoryName(q.category || q.folder);
    const shortCat = cat === 'Sheet Questions' ? 'Sheet' : (cat === 'Assignment Questions' ? 'Assignment' : (cat || 'Question'));
    const dims = (q.givenData?.dimensions || []).filter(Boolean).join(', ');
    const angles = (q.givenData?.angles || []).filter(Boolean).join(', ');
    const qBody = String(q.questionText || q.description || q.statement || q.title || '').trim();
    const effUrl = (window.EGD_CLOUDINARY && typeof window.EGD_CLOUDINARY.getItemFileUrl === 'function')
      ? window.EGD_CLOUDINARY.getItemFileUrl(q)
      : String(q.fileUrl || q.attachmentUrl || '').trim();
    const mediaInfo = (window.EGD_CLOUDINARY && typeof window.EGD_CLOUDINARY.classifyMediaUrl === 'function')
      ? window.EGD_CLOUDINARY.classifyMediaUrl(effUrl, q.category)
      : { isImage: Boolean(effUrl && (/^data:image\//i.test(effUrl) || /\.(png|jpe?g|webp|gif)(\?|$)/i.test(effUrl) || (effUrl.includes('res.cloudinary.com') && effUrl.includes('/image/upload/') && !/\.pdf(\?|$)/i.test(effUrl)))), isYoutube: Boolean(effUrl && /youtu\.be|youtube\.com/i.test(effUrl)), isPdf: Boolean(effUrl && (/\.pdf(\?|$)/i.test(effUrl) || (effUrl.includes('res.cloudinary.com') && effUrl.includes('/raw/upload/')))) };
    const isImgAtt = Boolean(effUrl && mediaInfo.isImage);
    const isYtAtt = Boolean(effUrl && mediaInfo.isYoutube);
    const isPdfAtt = Boolean(effUrl && !isImgAtt && !isYtAtt);
    const rightPill = q.marks ? `${safe(q.marks)} Marks` : safe(shortCat);

    const card = document.createElement('article');
    card.className = 'q-card';
    card.style.cssText = 'background:#FFFFFF;border:1.5px solid #DBEAFE;border-radius:16px;padding:14px;margin-bottom:12px;box-shadow:0 3px 12px rgba(15,65,130,0.06);display:block;';
    card.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">
        <span style="background:#0038A8;color:#FFFFFF;padding:4px 11px;border-radius:99px;font-size:11.5px;font-weight:800;letter-spacing:0.15px;">#${index + 1} • ${safe(shortCat)} • ${safe(id)}</span>
        <span style="background:#FEF3C7;color:#92400E;padding:4px 10px;border-radius:99px;font-size:11.5px;font-weight:800;white-space:nowrap;">${rightPill}</span>
      </div>
      <div style="background:#F1F5F9;border-left:3.5px solid #1D4ED8;border-radius:8px;padding:11px 12px;font-size:13.5px;font-weight:700;line-height:1.5;color:#0F172A;margin-bottom:12px;white-space:pre-wrap;">${safe(qBody || q.title || id)}</div>
      ${isImgAtt ? `<div style="margin-bottom:10px;"><img src="${safe(effUrl)}" alt="${safe(q.title || id)}" loading="lazy" style="width:100%;max-height:240px;object-fit:contain;border-radius:10px;border:1px solid #E2E8F0;background:#F8FAFC;" /></div>` : ''}
      <div style="display:flex;gap:10px;align-items:center;">
        <button type="button" data-view-answer="1" style="flex:1;background:linear-gradient(135deg,#0038A8,#1D4ED8);color:#FFFFFF;border:none;border-radius:11px;padding:10px 12px;font-size:13px;font-weight:800;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;">💡 View Answer</button>
        <button type="button" data-open-cad="1" style="flex:1;background:linear-gradient(135deg,#15803D,#22C55E);color:#FFFFFF;border:none;border-radius:11px;padding:10px 12px;font-size:13px;font-weight:800;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;">☰ Interactive CAD</button>
      </div>
      ${isYtAtt ? `<div style="margin-top:9px;"><a href="${safe(effUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;gap:6px;padding:7px 12px;border-radius:9px;background:#FEE2E2;color:#991B1B;font-size:12px;font-weight:800;text-decoration:none;">▶️ Watch Video</a></div>` : (isPdfAtt ? `<div style="margin-top:9px;"><a href="${safe(effUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;gap:6px;padding:7px 12px;border-radius:9px;background:#E0F2FE;color:#075985;font-size:12px;font-weight:800;text-decoration:none;">📄 Open PDF Attachment</a></div>` : '')}
      ${(q.centralized && typeof window.isVerifiedDeveloper === 'function' && window.isVerifiedDeveloper() && window.egdProductionV417) ? `
        <div class="egd-v417-dev-only" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;padding-top:9px;border-top:1px dashed #CBD5E1;">
          <button type="button" data-dev-toggle-pub="1" style="flex:1;min-width:86px;border:1px solid #BFDBFE;border-radius:8px;padding:5px 7px;background:${q.published === false ? '#DCFCE7' : '#FEF3C7'};color:${q.published === false ? '#166534' : '#92400E'};font-size:11px;font-weight:800;cursor:pointer;">${q.published === false ? '✅ Publish' : '📝 Draft'}</button>
          <button type="button" data-dev-toggle-lock="1" style="flex:1;min-width:86px;border:1px solid #FDE68A;border-radius:8px;padding:5px 7px;background:${q.isLocked ? '#DBEAFE' : '#FFFBEB'};color:${q.isLocked ? '#1E40AF' : '#92400E'};font-size:11px;font-weight:800;cursor:pointer;">${q.isLocked ? '🔓 Unlock' : '🔒 Lock'}</button>
          <button type="button" data-dev-edit="1" style="flex:1;min-width:64px;border:1px solid #CBD5E1;border-radius:8px;padding:5px 7px;background:#F8FAFC;color:#0F172A;font-size:11px;font-weight:800;cursor:pointer;">✏️ Edit</button>
          <button type="button" data-dev-delete="1" style="border:1px solid #FECACA;border-radius:8px;padding:5px 9px;background:#FEF2F2;color:#DC2626;font-size:11px;font-weight:800;cursor:pointer;">🗑️</button>
        </div>
      ` : ''}
    `;

    const devPubBtn = card.querySelector('[data-dev-toggle-pub]');
    if (devPubBtn) devPubBtn.onclick = () => window.egdProductionV417.toggleContentPublish(q);
    const devLockBtn = card.querySelector('[data-dev-toggle-lock]');
    if (devLockBtn) devLockBtn.onclick = () => window.egdProductionV417.toggleContentLock(q);
    const devEditBtn = card.querySelector('[data-dev-edit]');
    if (devEditBtn) devEditBtn.onclick = () => window.egdProductionV417.editContentItem(q);
    const devDelBtn = card.querySelector('[data-dev-delete]');
    if (devDelBtn) devDelBtn.onclick = () => window.egdProductionV417.deleteContentItem(q);

    card.querySelector('[data-view-answer]').onclick = () => {
      const stepsList = Array.isArray(q.steps) && q.steps.length
        ? q.steps.map((s, i) => `${i + 1}. ${typeof s === 'string' ? s : (s.title || s.instruction || s.text || '')}`).filter(Boolean).join('\n')
        : '';
      const answerBody = String(q.solutionText || q.stepsText || stepsList || q.requiredConstruction || 'Open Interactive CAD for full step-by-step engineering construction.').trim();
      const overlay = document.createElement('div');
      overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483604;background:rgba(15,23,42,.68);display:flex;align-items:center;justify-content:center;padding:14px;';
      overlay.innerHTML = `<section style="width:min(94vw,560px);max-height:86vh;overflow:auto;background:#FFFFFF;border-radius:18px;padding:18px;box-shadow:0 20px 60px rgba(0,0,0,.28);">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;margin-bottom:10px;">
          <strong style="color:#0F296B;font-size:15.5px;">💡 ${safe(id)} — ${safe(q.title || shortCat)}</strong>
          <button type="button" data-close="1" style="width:32px;height:32px;border:0;border-radius:9px;background:#EFF6FF;color:#1D4ED8;font-size:20px;font-weight:900;cursor:pointer;">×</button>
        </div>
        ${dims || angles ? `<div style="background:#EFF6FF;border:1px solid #BFDBFE;border-radius:10px;padding:8px 10px;font-size:12px;color:#1E3A8A;margin-bottom:10px;"><b>Dimensions:</b> ${safe(dims || '—')} &nbsp;•&nbsp; <b>Angles:</b> ${safe(angles || '—')}</div>` : ''}
        <div style="font-size:13px;line-height:1.6;color:#0F172A;white-space:pre-wrap;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;padding:12px;margin-bottom:12px;">${safe(answerBody)}</div>
        ${effUrl ? `<div style="margin-bottom:10px;"><a href="${safe(effUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;padding:8px 12px;border-radius:9px;background:${isYtAtt ? '#FEE2E2;color:#991B1B' : '#E0F2FE;color:#075985'};font-weight:800;font-size:12.5px;text-decoration:none;">${isYtAtt ? '▶️ Watch Video' : '📄 Open Attachment'}</a></div>` : ''}
        <button type="button" data-launch-cad="1" style="width:100%;background:linear-gradient(135deg,#15803D,#22C55E);color:#FFFFFF;border:none;border-radius:11px;padding:11px;font-size:13px;font-weight:800;cursor:pointer;">☰ Open Full Interactive CAD Diagram</button>
      </section>`;
      overlay.querySelector('[data-close]').onclick = () => overlay.remove();
      overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
      overlay.querySelector('[data-launch-cad]').onclick = () => {
        overlay.remove();
        card.querySelector('[data-open-cad]').click();
      };
      document.body.appendChild(overlay);
    };

    card.querySelector('[data-open-cad]').onclick = () => {
      if (!q.centralized && typeof window.openWorkspace === 'function') {
        window.openWorkspace(id);
      } else if (window.egdInteractiveSheet && typeof window.egdInteractiveSheet.openForQuestion === 'function') {
        window.egdInteractiveSheet.openForQuestion({
          id, questionId: id, chapterId: Number(chapterId || q.chapterId || 1),
          title: q.title || id, questionText: qBody, solutionText: q.solutionText || q.stepsText || '',
          givenData: q.givenData || { dimensions: [], angles: [] }
        });
      } else if (typeof window.openWorkspace === 'function') {
        window.openWorkspace(`CH${Number(chapterId || q.chapterId || 1)}-Q1`);
      }
    };
    return card;
  }

  let currentFilter = 'ALL', currentSearch = '';
  let currentChapterId = '';
  function renderQuestionsPage(chapter, questions, loading = false) {
    currentChapterId = String(chapter.id);
    const app = document.getElementById('appView');
    if (!app) return;
    const filtered = questions.filter(q => {
      const cat = categoryName(q.category || q.folder);
      const categoryOk = currentFilter === 'ALL' || cat === currentFilter;
      const hay = `${q.questionId || q.contentId || q.id || ''} ${q.title || ''} ${q.questionText || q.description || ''} ${cat}`.toLowerCase();
      return categoryOk && hay.includes(currentSearch.toLowerCase());
    });
    const sheetTotal = questions.filter(q => categoryName(q.category || q.folder) === 'Sheet Questions').length;
    const assignTotal = questions.filter(q => categoryName(q.category || q.folder) === 'Assignment Questions').length;
    const rows = filtered.map((q, idx) => buildStyledQuestionCard(q, idx, chapter.id) || (() => { const wrap = document.createElement('div'); wrap.innerHTML = typeof window.renderQuestionCardHTML === 'function' ? window.renderQuestionCardHTML(q) : ''; return wrap.firstElementChild || wrap; })());

    app.innerHTML = `<div class="photo-app-shell" style="background:#EFF6FF;min-height:100svh;padding-bottom:24px;margin-bottom:0;">
      <div class="photo-top-bar" style="background:linear-gradient(135deg,#002B7F,#0047B3);color:#FFFFFF;padding:12px 14px;border-bottom:4px solid #FACC15;display:flex;align-items:center;gap:10px;">
        <button class="photo-top-icon-btn" type="button" onclick="openChapterDetail(${Number(chapter.id)})" style="background:rgba(255,255,255,0.18);color:#FFFFFF;border:none;border-radius:10px;width:38px;height:38px;flex:0 0 38px;font-size:18px;font-weight:900;cursor:pointer;">←</button>
        <div style="flex:1;min-width:0;">
          <div style="font-size:15px;font-weight:900;color:#FACC15;line-height:1.25;">${safe(chapter.title)}</div>
          <div style="font-size:11px;color:#E0F2FE;font-weight:600;">Sheet &amp; Assignment Questions ${loading ? '• Syncing…' : '• Interactive CAD'}</div>
        </div>
        <span style="background:#FACC15;color:#0F172A;padding:5px 10px;border-radius:99px;font-size:11px;font-weight:900;white-space:nowrap;flex:0 0 auto;">${questions.length} Qs</span>
      </div>
      <div style="padding:12px 14px;">
        <input id="egdQuestionsSearch" class="search-input" placeholder="Search questions by topic, ID or type..." value="${safe(currentSearch)}" style="width:100%;box-sizing:border-box;padding:10px 12px;border-radius:10px;border:1.5px solid #93C5FD;font-size:13px;background:#FFFFFF;color:#0F172A;margin-bottom:10px;"/>
        <div style="display:flex;gap:7px;flex-wrap:wrap;margin-bottom:12px;">
          <button type="button" data-qfilter="ALL" style="padding:6px 13px;border-radius:99px;border:none;font-size:12px;font-weight:800;cursor:pointer;background:${currentFilter==='ALL'?'#1D4ED8':'#DBEAFE'};color:${currentFilter==='ALL'?'#FFFFFF':'#0F296B'};">All (${questions.length})</button>
          <button type="button" data-qfilter="Sheet Questions" style="padding:6px 13px;border-radius:99px;border:none;font-size:12px;font-weight:800;cursor:pointer;background:${currentFilter==='Sheet Questions'?'#1D4ED8':'#DBEAFE'};color:${currentFilter==='Sheet Questions'?'#FFFFFF':'#0F296B'};">Sheet (${sheetTotal})</button>
          <button type="button" data-qfilter="Assignment Questions" style="padding:6px 13px;border-radius:99px;border:none;font-size:12px;font-weight:800;cursor:pointer;background:${currentFilter==='Assignment Questions'?'#1D4ED8':'#DBEAFE'};color:${currentFilter==='Assignment Questions'?'#FFFFFF':'#0F296B'};">Assignment (${assignTotal})</button>
        </div>
        <div id="egdQuestionsResults"></div>
      </div>
    </div>`;

    const resultHost = document.getElementById('egdQuestionsResults');
    if (resultHost) {
      if (!rows.length) resultHost.innerHTML = '<div style="padding:24px;text-align:center;border:1px dashed #93C5FD;border-radius:14px;background:#FFFFFF;color:#64748B;font-weight:700;">No questions found in this folder.</div>';
      else rows.forEach(row => resultHost.appendChild(row));
    }
    app.querySelectorAll('[data-qfilter]').forEach(btn => btn.onclick = () => { currentFilter = btn.dataset.qfilter; renderQuestionsPage(chapter, questions, loading); });
    const input = document.getElementById('egdQuestionsSearch');
    if (input) input.oninput = () => { currentSearch = input.value; renderQuestionsPage(chapter, questions, loading); const next = document.getElementById('egdQuestionsSearch'); if (next) { next.focus(); next.setSelectionRange(currentSearch.length, currentSearch.length); } };
    setTimeout(() => { if (typeof window.syncEgdV422PlusUI === 'function') window.syncEgdV422PlusUI(); }, 80);
  }
  window.openAndroidQuestionsFolder = async function(chapterId, forceRefresh = false) {
    const fallbackTitles = {1:'Chapter 1 – Scales',2:'Chapter 2 – Curves',3:'Chapter 3 – Projection of Straight Lines',4:'Chapter 4 – Projection of Planes',5:'Chapter 5 – Projection of Solids',6:'Chapter 6 – Orthographic Projection',7:'Chapter 7 – AutoCAD'};
    const chNum = Number(chapterId) || 1;
    const chList = (window.EGD_DATA && Array.isArray(window.EGD_DATA.chapters)) ? window.EGD_DATA.chapters : (typeof EGD_DATA !== 'undefined' && Array.isArray(EGD_DATA.chapters) ? EGD_DATA.chapters : []);
    const ch = chList.find(x => Number(x.id) === chNum) || { id: chNum, title: fallbackTitles[chNum] || ('Chapter ' + chNum) };
    window.STATE.screen='QUESTION_LIST'; window.STATE.selectedChapterId=Number(chapterId); window.STATE.selectedCategory='QUESTIONS';
    currentFilter='ALL'; currentSearch='';
    const cachedEntry = cached.get(String(chapterId));
    const initial = mergeQuestions(chapterId, cachedEntry ? cachedEntry.items : []);
    const isFresh = !forceRefresh && cachedEntry && (Date.now() - cachedEntry.time < 45000);
    renderQuestionsPage(ch, initial, !isFresh);
    if (isFresh) return;
    try {
      const remote = await fetchCentralQuestions(chapterId, forceRefresh);
      if (String(window.STATE.selectedCategory)==='QUESTIONS' && String(window.STATE.selectedChapterId)===String(chapterId)) {
        renderQuestionsPage(ch, mergeQuestions(chapterId, remote), false);
      }
    } catch(err) {
      if (typeof window.showToast==='function') window.showToast('Could not sync latest questions: ' + (err.message || 'Network error'));
      if (String(window.STATE.selectedCategory)==='QUESTIONS' && String(window.STATE.selectedChapterId)===String(chapterId)) {
        renderQuestionsPage(ch, initial, false);
        const host = document.getElementById('egdQuestionsResults');
        if (host) {
          const retryBar = document.createElement('div');
          retryBar.style.cssText = 'margin-bottom:10px;padding:10px 12px;border-radius:12px;background:#FEF2F2;border:1px solid #FECACA;color:#991B1B;font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:space-between;gap:8px;';
          retryBar.innerHTML = '<span>⚠️ Slow/offline sync — showing cached questions.</span><button type="button" style="border:0;border-radius:8px;padding:6px 12px;background:#DC2626;color:#fff;font-weight:800;cursor:pointer;">↻ Retry</button>';
          retryBar.querySelector('button').onclick = () => window.openAndroidQuestionsFolder(chapterId, true);
          host.insertBefore(retryBar, host.firstChild);
        }
      }
    }
  };
  const priorOpenQuestionList=window.openQuestionList;
  window.openQuestionList=function(chapterId,category,...args){
    if(String(category||'').toUpperCase()==='QUESTIONS') return window.openAndroidQuestionsFolder(chapterId);
    return typeof priorOpenQuestionList==='function'?priorOpenQuestionList.call(this,chapterId,category,...args):false;
  };
  const priorRenderChapterDetail=window.renderChapterDetail;
  if(typeof priorRenderChapterDetail==='function'){
    const wrapped=function(chapter,...args){const result=priorRenderChapterDetail.call(this,chapter,...args);setTimeout(()=>transformChapterDetail(chapter),30);return result;};
    wrapped.__egdAndroidQuestionsFolderV422=true; window.renderChapterDetail=wrapped;
  }
  const priorOpenChapterDetail=window.openChapterDetail;
  if(typeof priorOpenChapterDetail==='function'){
    const wrapped=function(chapterId,...args){const result=priorOpenChapterDetail.call(this,chapterId,...args);setTimeout(()=>{const ch=(window.EGD_DATA?.chapters||[]).find(x=>Number(x.id)===Number(chapterId));transformChapterDetail(ch);},90);return result;};
    window.openChapterDetail=wrapped;
  }
  // Keep Android-only behavior scoped to Android WebView; Website never loads this asset.
})();
