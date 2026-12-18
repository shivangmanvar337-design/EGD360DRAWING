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
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 12000) : null;
      let response;
      try {
        response = await fetch(WORKER() + '/api/content/list?chapterId=' + encodeURIComponent(key), {
          headers: { Authorization:'Bearer ' + token, Accept:'application/json' },
          cache:'no-store',
          signal: controller ? controller.signal : undefined
        });
      } catch (err) {
        if (err && err.name === 'AbortError') throw new Error('Timed out on slow internet.');
        throw err;
      } finally {
        if (timer) clearTimeout(timer);
      }
      if (!response.ok) throw new Error(`Content sync failed (HTTP ${response.status}).`);
      const data = await response.json().catch(() => ({}));
      const mapped = (Array.isArray(data.items) ? data.items : []).filter(x => !String(x.customFolderId || '').trim() && String(x.chapterId) === key && ['SHEET_QUESTION','ASSIGNMENT_QUESTION'].includes(String(x.category || '').toUpperCase())).map(x => ({
        questionId: String(x.contentId || ''), contentId: String(x.contentId || ''), id: String(x.contentId || ''),
        chapterId: Number(x.chapterId || chapterId), category: categoryName(x.category), folder: categoryName(x.category),
        title: String(x.title || ''), questionText: String(x.statement || ''), description: String(x.statement || ''),
        originalNumber: String(x.questionNumber || x.assignmentNumber || x.contentId || ''),
        givenData: { dimensions: x.dimensions ? [x.dimensions] : [], angles: x.angles ? [x.angles] : [] },
        requiredConstruction: String(x.solutionText || x.stepsText || ''), solutionText: String(x.solutionText || ''),
        stepsText: String(x.stepsText || ''), attachmentUrl: String(x.attachmentUrl || ''),
        attachmentDataUrl: String(x.attachmentUrl || ''), marks: String(x.marks || ''), centralized: true,
        published: x.isPublished === true || x.status === 'published'
      }));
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
  function centralCard(q) {
    const id = String(q.questionId || q.contentId || q.id || '');
    const cat = categoryName(q.category || q.folder);
    const dims = (q.givenData?.dimensions || []).filter(Boolean).join(', ');
    const angles = (q.givenData?.angles || []).filter(Boolean).join(', ');
    const card = document.createElement('article');
    card.className = 'q-card';
    card.innerHTML = `<div style="flex:1;min-width:0;"><div class="q-meta-row"><span class="badge badge-blue">${safe(id)}</span><span class="badge badge-purple">${safe(cat)}</span><span class="badge badge-slate">Central Content</span></div><div class="q-title">${safe(q.title || id)}</div><div class="q-text">${safe(q.questionText || q.description || '')}</div>${dims || angles ? `<div style="font-size:12px;color:#64748B;margin-top:7px;"><b>Dimensions:</b> ${safe(dims || '—')} &nbsp; <b>Angles:</b> ${safe(angles || '—')}</div>` : ''}</div><div class="q-actions"><button class="btn btn-primary" data-view-answer="1">💡 View Answer</button>${q.attachmentUrl ? '<a class="btn btn-outline" href="'+safe(q.attachmentUrl)+'" target="_blank" rel="noopener">📄 Open PDF / Image</a>' : ''}</div>`;
    card.querySelector('[data-view-answer]').onclick = () => {
      const overlay = document.createElement('div'); overlay.style.cssText='position:fixed;inset:0;z-index:2147483604;background:rgba(15,23,42,.65);display:flex;align-items:center;justify-content:center;padding:14px;';
      overlay.innerHTML = `<section style="width:min(94vw,560px);max-height:85vh;overflow:auto;background:#fff;border-radius:16px;padding:17px;"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center;"><b style="color:#0F296B;">${safe(q.title || id)}</b><button data-close="1" style="border:0;border-radius:9px;padding:6px 10px;">×</button></div><p style="font-size:13px;line-height:1.5;white-space:pre-wrap;">${safe(q.solutionText || q.stepsText || 'No answer has been added to this record yet.')}</p>${q.attachmentUrl ? `<a href="${safe(q.attachmentUrl)}" target="_blank" rel="noopener">Open attachment</a>` : ''}</section>`;
      overlay.querySelector('[data-close]').onclick=()=>overlay.remove(); overlay.addEventListener('click',e=>{if(e.target===overlay)overlay.remove();}); document.body.appendChild(overlay);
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
    const rows = filtered.map(q => q.centralized ? centralCard(q) : (() => { const wrap=document.createElement('div'); wrap.innerHTML=typeof window.renderQuestionCardHTML==='function'?window.renderQuestionCardHTML(q):''; return wrap.firstElementChild || wrap; })());
    app.innerHTML = `<div class="photo-app-shell" style="padding-bottom:18px;margin-bottom:20px;"><div class="photo-top-bar"><button class="photo-top-icon-btn" onclick="openChapterDetail(${Number(chapter.id)})">←</button><div style="font-size:17px;font-weight:900;min-width:0;">${safe(chapter.title)} • QUESTIONS</div></div><div style="padding:14px 16px;"><div style="display:flex;gap:7px;flex-wrap:wrap;margin-bottom:10px;"><button data-qfilter="ALL" class="btn ${currentFilter==='ALL'?'btn-primary':'btn-outline'}">All (${questions.length})</button><button data-qfilter="Sheet Questions" class="btn ${currentFilter==='Sheet Questions'?'btn-primary':'btn-outline'}">Sheet (${questions.filter(q=>categoryName(q.category||q.folder)==='Sheet Questions').length})</button><button data-qfilter="Assignment Questions" class="btn ${currentFilter==='Assignment Questions'?'btn-primary':'btn-outline'}">Assignment (${questions.filter(q=>categoryName(q.category||q.folder)==='Assignment Questions').length})</button></div><input id="egdQuestionsSearch" class="search-input" placeholder="Search questions, ID or topic..." value="${safe(currentSearch)}" style="width:100%;box-sizing:border-box;margin-bottom:12px;"/><div style="font-size:12px;font-weight:900;color:#1E40AF;margin-bottom:10px;">${filtered.length} QUESTIONS ${loading?'• Syncing latest published content…':''}</div><div id="egdQuestionsResults"></div></div></div>`;
    const resultHost = document.getElementById('egdQuestionsResults');
    if (resultHost) {
      if (!rows.length) resultHost.innerHTML = '<div style="padding:24px;text-align:center;border:1px dashed #BFDBFE;border-radius:14px;background:#F8FBFF;color:#64748B;">No questions found in this folder.</div>';
      else rows.forEach(row => resultHost.appendChild(row));
    }
    app.querySelectorAll('[data-qfilter]').forEach(btn => btn.onclick=()=>{currentFilter=btn.dataset.qfilter;renderQuestionsPage(chapter,questions,loading);});
    const input=document.getElementById('egdQuestionsSearch'); if(input) input.oninput=()=>{currentSearch=input.value;renderQuestionsPage(chapter,questions,loading);const next=document.getElementById('egdQuestionsSearch');if(next){next.focus();next.setSelectionRange(currentSearch.length,currentSearch.length);}};
    setTimeout(()=>{if(typeof window.injectDeveloperPlusFab==='function')window.injectDeveloperPlusFab();},80);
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
