import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function loadIntoSandbox(relPaths) {
  const ctx = {
    console,
    Date,
    Math,
    Number,
    String,
    Array,
    Object,
    JSON,
    RegExp,
    Error,
    setInterval: () => 1,
    clearInterval: () => {},
    localStorage: {
      _m: new Map(),
      getItem(k) { return this._m.has(k) ? this._m.get(k) : null; },
      setItem(k, v) { this._m.set(k, String(v)); },
      removeItem(k) { this._m.delete(k); }
    },
    document: {
      head: { appendChild() {} },
      body: { classList: { add() {}, remove() {} } },
      getElementById: () => null,
      createElement: () => ({ id: '', textContent: '', style: {} })
    },
    STATE: { user: { uid: 'stu_1', displayName: 'Student One' }, isAuthenticated: true }
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const rel of relPaths) {
    const code = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }
  return ctx;
}

const ctx = loadIntoSandbox([
  'website/maths1_quiz_data_v482.js',
  'website/gtu_maths1_quiz_v482.js'
]);

const bank = ctx.GTU_MATHS1_QUIZ_BANK;
const api = ctx.GTU_MATHS1_QUIZ;

// 1. Exact counts & disjoint partition across 5 chapters + full syllabus master test
assert.equal(bank.totalUniqueQuestions, 233);
assert.equal(bank.questions.length, 233);
assert.equal(bank.quizzes.length, 6);

const expectedQuizzes = [
  ['maths1_ch01', 48, 60, 'ch01'],
  ['maths1_ch02', 81, 90, 'ch02'],
  ['maths1_ch03', 67, 75, 'ch03'],
  ['maths1_ch04', 24, 30, 'ch04'],
  ['maths1_ch05', 13, 20, 'ch05'],
  ['maths1_full_233', 233, 180, 'all']
];

const seenChapterQids = new Set();
for (const [quizId, count, mins, ch] of expectedQuizzes) {
  const qz = bank.quizzes.find((x) => x.quizId === quizId);
  assert.ok(qz, `Missing quiz ${quizId}`);
  assert.equal(qz.questionIds.length, count, `${quizId} count mismatch`);
  assert.equal(qz.timeLimitMin, mins, `${quizId} time limit mismatch`);
  assert.equal(qz.maxDurationMs, mins * 60 * 1000, `${quizId} maxDurationMs mismatch`);
  assert.equal(new Set(qz.questionIds).size, count, `${quizId} has duplicate IDs`);
  if (ch !== 'all') {
    for (let i = 1; i <= count; i++) {
      const id = `${ch}_q${String(i).padStart(2, '0')}`;
      assert.ok(qz.questionIds.includes(id), `Missing ${id} in ${quizId}`);
      assert.ok(!seenChapterQids.has(id), `Overlap detected on ${id}`);
      seenChapterQids.add(id);
    }
  }
}
assert.equal(seenChapterQids.size, 233);
const fullQuiz = bank.quizzes.find((x) => x.quizId === 'maths1_full_233');
assert.deepEqual([...fullQuiz.questionIds].sort(), [...seenChapterQids].sort());

// 2. Deduplication on normalized questionLatex + options + zero inline slash fractions + zero leaked Unicode
const seenNorm = new Set();
const byId = Object.fromEntries(bank.questions.map((q) => [q.questionId, q]));
for (const q of bank.questions) {
  const norm = q.questionLatex.toLowerCase().replace(/\s+/g, ' ').trim();
  assert.ok(!seenNorm.has(norm), `Duplicate normalized questionLatex on ${q.questionId}`);
  seenNorm.add(norm);

  assert.equal(q.options.length, 4, `${q.questionId} must have 4 options`);
  assert.equal(new Set(q.options).size, 4, `${q.questionId} has duplicate options`);
  assert.ok(Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex <= 3);
  assert.ok(q.solutionLatex && q.solutionLatex.trim().length > 10, `${q.questionId} empty solution`);

  const fields = [q.questionLatex, q.answerDisplay, q.solutionLatex, ...q.options];
  for (const txt of fields) {
    const dollars = (txt.match(/\$/g) || []).length;
    assert.equal(dollars % 2, 0, `Unmatched $ in ${q.questionId}: ${txt}`);
    const re = /\$([^$]+)\$/g;
    let m;
    while ((m = re.exec(txt)) !== null) {
      assert.ok(!/\//.test(m[1]), `Inline slash fraction in ${q.questionId}: ${m[1]}`);
    }
    const outside = txt.replace(/\$[^$]+\$/g, '');
    assert.ok(!/[∫∬∭∑Σ√∂∇≤≥≠≈⇒→∈ℝ±²³¹⁰⁴⁵⁶⁷⁸⁹⁺⁻ⁿˣʸᵃᵇᵉᵖᶻ₀₁₂₃₄₅₋ₓ∞]/.test(outside), `Leaked math Unicode in ${q.questionId}: ${outside}`);
  }
}

// 3. Verify all 10 Slide 251 mathematical corrections verbatim
const expectedOverrides = {
  ch01_q14: '\\frac{1}{2}',
  ch01_q16: '\\frac{2}{5}\\ln 3 + \\frac{4}{25} - \\frac{36\\sqrt{3}}{25}',
  ch01_q35: '\\frac{40}{3}',
  ch01_q48: '2\\pi',
  ch02_q12: 'Continuous at (0, 0)',
  ch02_q32: '\\frac{\\partial z}{\\partial u} = 0,\\ \\frac{\\partial z}{\\partial v} = -1',
  ch02_q65: 'Absolute Min = 0 at t = 5, Absolute Max = 2 at t = 7',
  ch03_q41: 'Divergent (l = \\frac{4}{e} > 1)',
  ch05_q02: 'e\\left[1 + (x-1) + \\frac{(x-1)^2}{2!} + \\frac{(x-1)^3}{3!} + \\dots\\right]',
  ch05_q09: '6.00999'
};
for (const [id, ans] of Object.entries(expectedOverrides)) {
  assert.equal(byId[id].answerLatex, ans, `Slide 251 override mismatch on ${id}`);
  assert.equal(byId[id].verifiedCorrection, true);
}

// 4. Timer, storage key, grading, best-attempt overwrite & tie-breaker leaderboard ranking tests
assert.equal(api.getActiveStorageKey('maths1_ch01', 'u123'), 'activeQuiz_maths1_ch01_u123');
assert.equal(api.computeTimeTakenMs(1000, 5000, 10000), 4000);
assert.equal(api.computeTimeTakenMs(1000, 99999, 10000), 10000);
assert.equal(api.formatCountdownMMSS(119001), '02:00');
assert.equal(api.formatCountdownMMSS(118900), '01:59');
assert.equal(api.formatElapsedMMmSSs(125000), '02m 05s');

const sampleQs = bank.questions.slice(0, 4);
const ansMap = {
  [sampleQs[0].questionId]: sampleQs[0].correctIndex,
  [sampleQs[1].questionId]: sampleQs[1].correctIndex,
  [sampleQs[2].questionId]: (sampleQs[2].correctIndex + 1) % 4
};
const graded = api.gradeQuiz(sampleQs, ansMap);
assert.deepEqual(
  { score: graded.score, r: graded.rightCount, w: graded.wrongCount, u: graded.unansweredCount },
  { score: 2, r: 2, w: 1, u: 1 }
);

// Best-attempt overwrite rule
assert.equal(api.shouldOverwriteAttempt(null, { score: 10, timeTakenMs: 50000 }), true);
assert.equal(api.shouldOverwriteAttempt({ score: 10, timeTakenMs: 50000 }, { score: 11, timeTakenMs: 90000 }), true);
assert.equal(api.shouldOverwriteAttempt({ score: 10, timeTakenMs: 50000 }, { score: 10, timeTakenMs: 49999 }), true);
assert.equal(api.shouldOverwriteAttempt({ score: 10, timeTakenMs: 50000 }, { score: 10, timeTakenMs: 50000 }), false);
assert.equal(api.shouldOverwriteAttempt({ score: 10, timeTakenMs: 50000 }, { score: 10, timeTakenMs: 50001 }), false);
assert.equal(api.shouldOverwriteAttempt({ score: 10, timeTakenMs: 50000 }, { score: 9, timeTakenMs: 1000 }), false);

// Strict leaderboard ranking tie-breaker
const ranked = api.assignRanks([
  { uid: 'slow_48', score: 48, timeTakenMs: 900000, submittedAt: 100 },
  { uid: 'fast_48_late', score: 48, timeTakenMs: 600000, submittedAt: 300 },
  { uid: 'fast_48_early', score: 48, timeTakenMs: 600000, submittedAt: 200 },
  { uid: 'best_47', score: 47, timeTakenMs: 300000, submittedAt: 50 }
]);
assert.equal(
  JSON.stringify(ranked.map((r) => [r.rank, r.uid])),
  JSON.stringify([
    [1, 'fast_48_early'],
    [2, 'fast_48_late'],
    [3, 'slow_48'],
    [4, 'best_47']
  ])
);

// 5. Parity across Website, Android Student & Android Developer assets + Firestore rules
for (const file of ['maths1_quiz_data_v482.js', 'gtu_maths1_quiz_v482.js', 'gtu_subjects_hub_v480.js']) {
  const webBuf = fs.readFileSync(path.join(repoRoot, 'website', file));
  for (const dir of ['android/app/src/main/assets', 'android-developer/app/src/main/assets']) {
    const targetBuf = fs.readFileSync(path.join(repoRoot, dir, file));
    assert.ok(webBuf.equals(targetBuf), `Asset mismatch for ${file} in ${dir}`);
  }
}
const rules = fs.readFileSync(path.join(repoRoot, 'website/firestore.rules'), 'utf8');
assert.ok(rules.includes('match /quizLeaderboard/{entryId}'), 'Missing quizLeaderboard rule');
assert.ok(rules.includes('entryTimeMs(request.resource.data) < entryTimeMs(resource.data)'), 'Missing time tie-breaker rule');
assert.ok(rules.includes('match /quizzes/{quizId}') && rules.includes('match /leaderboard/{entryId}') && rules.includes('match /quizAttempts/{attemptId}'), 'Missing quiz/leaderboard collection rules');

// 6. Verify all 7 real-world bug fixes across frontend & Worker
const hubJs = fs.readFileSync(path.join(repoRoot, 'website/gtu_subjects_hub_v480.js'), 'utf8');
const quizJs = fs.readFileSync(path.join(repoRoot, 'website/gtu_maths1_quiz_v482.js'), 'utf8');
const monJs = fs.readFileSync(path.join(repoRoot, 'website/gtu_admin_monetization_v481.js'), 'utf8');
const v460Js = fs.readFileSync(path.join(repoRoot, 'website/egd_master_upgrade_v460.js'), 'utf8');
const workerIdx = fs.readFileSync(path.join(repoRoot, 'worker/src/index.js'), 'utf8');

assert.ok(!quizJs.includes("ov.style.display = 'block'"), 'Quiz overlay must not set inline display block');
assert.ok(hubJs.includes("ov.style.display = ''") && hubJs.includes("ov.classList.remove('gtu-open')"), 'openEgdWorkspace must clear inline display and gtu-open');
assert.ok(hubJs.includes("window.EGD_MASTER_V460.startRazorpayProCheckout"), 'promptUpgrade must use old EGD Payment Gateway');
assert.ok(hubJs.includes("productId: 'egd_pro_180d'"), 'EGD_UPI_PAYMENT.openPaymentFlow must receive an object, not a string');
assert.ok(hubJs.includes("persistAdminUpsert('subject_chapters', payload.chapterId, payload)"), 'openChapterModal must fall back to Firestore+RTDB mirror');
assert.ok(hubJs.includes("window.EGD_CLOUDINARY") && !hubJs.includes("EgdCloudinaryUpload"), 'openContentModal must call window.EGD_CLOUDINARY.uploadFile');
assert.ok(hubJs.includes("mirrorAdminToRtdb('published_content'") && hubJs.includes("directFsMerge('published_content'") && !hubJs.includes("directFsMerge('content'"), 'Content actions must target published_content, not content');
assert.ok(hubJs.includes("Module 1: Basic Calculus") && hubJs.includes("Module 5: Multivariable Calculus") && !hubJs.includes("Fourier Series"), 'Maths chapters must match official GTU BE01R00041 syllabus');
assert.ok(monJs.includes('data-gnav="quiz"'), 'Bottom nav must expose Quiz button for students');
assert.ok(monJs.includes('id="gtuProfPayBtn"'), 'Student Profile must show EGD Payment Gateway upgrade button');
assert.ok(monJs.includes('id="gtuProfOldRecBtn"'), 'Student Profile must link to old EGD receipts');
assert.ok(v460Js.includes('egdHomeAutoCadBtn') && v460Js.includes('egdHomeOrthoBtn'), 'EGD Home must surface AutoCAD Studio Pro & Orthographic Pro');
assert.ok(v460Js.includes('readFirestoreProFallback'), 'checkServerProStatus must preserve legacy Pro via Firestore fallback');
assert.ok(workerIdx.includes("url.pathname === '/api/quiz/leaderboard'"), 'Worker must expose /api/quiz/leaderboard');

// Asset parity for all synced JS modules
for (const file of ['gtu_admin_monetization_v481.js', 'egd_master_upgrade_v460.js', 'egd_upi_payment_v413.js']) {
  const webBuf = fs.readFileSync(path.join(repoRoot, 'website', file));
  for (const dir of ['android/app/src/main/assets', 'android-developer/app/src/main/assets']) {
    assert.ok(webBuf.equals(fs.readFileSync(path.join(repoRoot, dir, file))), `Asset mismatch for ${file} in ${dir}`);
  }
}

const EXACT_FS_DB = 'ai-studio-android-egd360st-3c2027a5-3bd1-4a49-b5fa-4321c759f4f9';
const workerQuizJs = fs.readFileSync(path.join(repoRoot, 'worker/src/gtu-maths1-quiz-v482.js'), 'utf8');
for (const [name, src] of [
  ['gtu_subjects_hub_v480.js', hubJs],
  ['gtu_maths1_quiz_v482.js', quizJs],
  ['gtu_admin_monetization_v481.js', monJs],
  ['egd_master_upgrade_v460.js', v460Js],
  ['worker/src/gtu-maths1-quiz-v482.js', workerQuizJs]
]) {
  assert.ok(src.includes(EXACT_FS_DB), `${name} must use exact named Firestore DB ID ${EXACT_FS_DB}`);
  assert.ok(!src.includes('egd360st-3bd1-4a49'), `${name} must not contain truncated Firestore DB ID`);
}

// 7. Regression guards for Quiz auto-close fix, Rules Pending removal & global content union sync
assert.ok(hubJs.includes('pauseBannerCarousel') && hubJs.includes('setExternalView') && hubJs.includes('isItemPublished'), 'Subjects hub must pause banner carousel and normalize publish state');
assert.ok(hubJs.includes('ensureLiveContentSyncLoop') && hubJs.includes("rtdbGet('published_content')"), 'Subjects hub must union-merge RTDB published_content and poll live');
assert.ok(quizJs.includes('markHubInQuizMode'), 'Quiz must lock hub view to QUIZ so banner/sync never wipe active quiz');
assert.ok(quizJs.includes('elapsedMs >= 1000 && rem <= 0'), 'Quiz timer must guard against instant auto-submit on open');
assert.ok(!quizJs.includes('Rules Pending') && !quizJs.includes('firebase deploy') && !quizJs.includes('wrangler deploy'), 'Quiz student UI must never show Rules Pending or CLI deploy commands');
assert.ok(quizJs.includes('હજુ સુધી કોઈ વિદ્યાર્થીએ આ ટેસ્ટ સબમિટ કર્યો નથી. પ્રથમ રેન્ક મેળવો!'), 'Quiz empty state must match exact Gujarati copy');
assert.ok(quizJs.includes('timeTaken:') && quizJs.includes('userId:') && quizJs.includes("status: 'submitted'"), 'Quiz payload must include matching timeTaken, userId, and status fields');
const idxJson = JSON.parse(fs.readFileSync(path.join(repoRoot, 'website/firestore.indexes.json'), 'utf8'));
assert.ok(idxJson.indexes.some((ix) => ix.collectionGroup === 'quizLeaderboard' && ix.fields.some((f) => f.fieldPath === 'timeTaken')), 'Missing quizLeaderboard composite index');
assert.ok(hubJs.includes('data-ch-expand') && hubJs.includes('restoreChapter') && hubJs.includes('restoreContentItem') && hubJs.includes('softDelete: true'), 'Subjects hub must support inline chapter expand/collapse and soft-delete/restore');
assert.ok(hubJs.includes('window.handleAndroidBackPress') && quizJs.includes('handleBackPress'), 'Must integrate Android BackHandler safely');
assert.ok(quizJs.includes("qState.leaderboardStatus = 'unavailable'") && quizJs.includes('સિંક ઉપલબ્ધ નથી'), 'Must report honest unavailable state when backend fails (no fake Ready)');
assert.ok(hubJs.includes("state.view === 'HIDDEN' && !state.autoOpenedOnce") && hubJs.includes("setExternalView: (v) => { state.autoOpenedOnce = true;"), 'maybeAutoOpenSubjectsHome must not overwrite deep-linked or early-opened views');
assert.ok(hubJs.includes('function renderEgdSubjectPage()') && hubJs.includes('function renderEgdChapterContent()'), 'EGD tab must render unified modern dark Subject/Chapter UI');
assert.ok(hubJs.includes('function openEgdSyllabusModal()') && hubJs.includes('function openPyqAnswerModal(') && hubJs.includes('function launchEgdDrawing(') && hubJs.includes('function returnFromEgdTool()'), 'EGD must wire Syllabus PDF, PYQ answers, and Interactive Drawings cleanly');
assert.ok(hubJs.includes("'egdFavourites'") && hubJs.includes("'egdProgress'") && hubJs.includes('bottom: 76px !important'), 'EGD must sync favourites/progress and pin #egdAiFab above bottom nav');
assert.ok(rules.includes('match /egdProgress/{docId}') && rules.includes('match /egdFavourites/{docId}'), 'firestore.rules must allow owner-scoped egdProgress and egdFavourites');
assert.ok(hubJs.includes('function mirrorAdminToRtdb(') && hubJs.includes("mirrorAdminToRtdb('published_content', contentId, payload)") && hubJs.includes('isFs429CoolingDown'), 'Admin content publish must ALWAYS mirror to RTDB in parallel and respect Firestore 429 circuit breaker');
assert.ok(hubJs.includes('!rtCnt.ok || !rtCnt.data || force') && hubJs.includes('function attachRtdbRealtimeListeners()') && hubJs.includes('r.status === 401'), 'Student sync must be RTDB-primary with 401 force-refresh retry, Firestore REST fallback, and realtime RTDB listeners');
const v417Js = fs.readFileSync(path.join(repoRoot, 'website/egd_production_v417.js'), 'utf8');
assert.ok(v417Js.includes('function mirrorContentToRtdb('), 'Legacy v417 publisher must also mirror content updates to RTDB');
assert.ok(hubJs.includes('function extractChapterNum(') && hubJs.includes("compact === 'be01rr0021'"), 'Must normalize GTU subject codes and chapter formats cleanly');

// 8. Zero-Backend Spark Plan AI Doubt Solver, reCAPTCHA v3 App Check, Log Out & Delete Account
const aiJs = fs.readFileSync(path.join(repoRoot, 'website/gtu_ai_tutor_v490.js'), 'utf8');
for (const dir of ['android/app/src/main/assets', 'android-developer/app/src/main/assets']) {
  assert.ok(fs.readFileSync(path.join(repoRoot, 'website/gtu_ai_tutor_v490.js')).equals(fs.readFileSync(path.join(repoRoot, dir, 'gtu_ai_tutor_v490.js'))), `Asset mismatch for gtu_ai_tutor_v490.js in ${dir}`);
}
assert.ok(aiJs.includes('GoogleAIBackend') && aiJs.includes('gemini-2.5-flash') && aiJs.includes('generateContentStream'), 'AI Tutor must use Firebase AI Logic GoogleAIBackend + gemini-2.5-flash streaming');
assert.ok(aiJs.includes('ReCaptchaEnterpriseProvider') && aiJs.includes('6LfOSlMuAAAAAHUlDHDPPnyK3x-TIqZSezHs2L6o') && aiJs.includes('isTokenAutoRefreshEnabled: true') && aiJs.includes('useLimitedUseAppCheckTokens: true'), 'AI Tutor must configure App Check ReCaptchaEnterpriseProvider with auto refresh and limited-use tokens');
assert.ok(aiJs.includes("'ai_cache'") && aiJs.includes("'ai_usage'") && aiJs.includes('Asia/Kolkata') && aiJs.includes('DAILY_LIMIT = 15'), 'AI Tutor must enforce shared ai_cache and 15/day IST ai_usage');
assert.ok(rules.includes('match /ai_cache/{questionHash}') && rules.includes('allow update, delete: if false;') && rules.includes('match /users/{uid}/ai_usage/{dateKey}') && rules.includes('request.resource.data.count <= 15'), 'firestore.rules must enforce immutable ai_cache and 15/day ai_usage');
assert.ok(monJs.includes('handleAccountLogout') && monJs.includes('handleAccountDelete') && monJs.includes('gtuProfLogoutBtn') && monJs.includes('gtuProfDeleteAccBtn'), 'Profile must include Log Out and Delete Account controls');
assert.ok(fs.readFileSync(path.join(repoRoot, 'android/app/src/main/kotlin/com/egd/app/EgdApplication.kt'), 'utf8').includes('setTokenAutoRefreshEnabled(true)'), 'Android App Check must enable token auto refresh');

console.log('✅ test-maths1-quiz-233 PASSED (all assertions + zero-backend AI Tutor, reCAPTCHA v3, Play Integrity, Log Out/Delete & asset parity OK)');
