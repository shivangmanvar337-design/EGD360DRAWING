import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname || path.dirname(new URL(import.meta.url).pathname), '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const androidHtml = read('android/app/src/main/assets/index.html');
const devAndroidHtml = read('android-developer/app/src/main/assets/index.html');
const websiteHtml = read('website/index.html');
const commonAndroid = read('android/app/src/main/assets/egd_plus_folder_controller_v422.js');
const commonWebsite = read('website/egd_plus_folder_controller_v422.js');
const androidQuestions = read('android/app/src/main/assets/egd_android_questions_folder_v422.js');
const productionAndroid = read('android/app/src/main/assets/egd_production_v417.js');
const productionWebsite = read('website/egd_production_v417.js');
const worker = read('worker/src/production-v417.js');

assert.ok(!androidHtml.includes('<script src="egd_plus_folder_controller_v422.js"></script>'), 'Student Android App must NOT load Developer PLUS controller');
assert.ok(devAndroidHtml.includes('<script src="egd_plus_folder_controller_v422.js"></script>'), 'Developer Android App must load final single-PLUS controller');
assert.ok(androidHtml.includes('<script src="egd_android_questions_folder_v422.js"></script>'), 'Android must load Android-only QUESTIONS folder layer');
assert.ok(websiteHtml.includes('<script src="egd_plus_folder_controller_v422.js"></script>'), 'Website must load final single-PLUS controller');
assert.ok(!websiteHtml.includes('egd_android_questions_folder_v422.js'), 'Website must not load Android-only question-folder structure');
assert.ok(!fs.existsSync(path.join(root, 'website/egd_android_questions_folder_v422.js')), 'Android-only questions module must not be copied into Website');

for (const [name, source] of [['Android', commonAndroid], ['Website', commonWebsite]]) {
  assert.ok(source.includes("const ALLOWED = new Set(['ALL_CHAPTERS','CHAPTER_DETAIL','CUSTOM_FOLDER','QUESTION_LIST','CHAPTER_THEORY'])"), `${name}: correct allowed screens`);
  assert.ok(source.includes("document.querySelectorAll('#egdCanonicalHeaderPlus')"), `${name}: canonical header plus`);
  assert.ok(source.includes('removeLegacyPlusIn(header)'), `${name}: legacy header plus cleanup`);
  assert.ok(source.includes('setInterval(() => { if (document.visibilityState !== \'hidden\') schedule(); }, 900)'), `${name}: repeated legacy injector reconciliation`);
  assert.ok(source.includes('u.backendAdminVerified === true'), `${name}: server-verified developer gate`);
  assert.ok(source.includes('ensureFolderPlusButtons'), `${name}: managed folder PLUS button injector`);
  assert.ok(source.includes('openCategoryPicker(chapterId, folderId, folderName)'), `${name}: per-folder category picker`);
  assert.ok(source.includes('openAddContentModal(String(chapterId || \'1\'), category, String(folderId || \'\'))'), `${name}: form opens in-place with correct folder target`);
  assert.ok(!source.includes('openAdminPanel(Number(chapterId'), `${name}: folder PLUS must not navigate to Developer Dashboard`);
}

assert.ok(androidQuestions.includes("['Sheet Questions','Assignment Questions'].includes(categoryName(q.category || q.folder))"), 'Android virtual folder includes both original categories');
assert.ok(androidQuestions.includes("card.innerHTML = `"), 'Android renders a QUESTIONS folder card');
assert.ok(androidQuestions.includes("sheet.remove(); assign.remove();"), 'Android removes only the two visible legacy folder cards');
assert.ok(androidQuestions.includes("window.openQuestionList(chId, 'QUESTIONS')"), 'Android QUESTION folder has a stable navigation route');
assert.ok(androidQuestions.includes("if(String(category||'').toUpperCase()==='QUESTIONS')"), 'Android intercepts QUESTIONS list navigation');
assert.ok(androidQuestions.includes("'/api/content/list?chapterId='"), 'Android merges centrally published records');
assert.ok(androidQuestions.includes('STATE.publishedContent'), 'Android includes existing uploaded/published records');
assert.ok(androidQuestions.includes('renderQuestionCardHTML'), 'Android retains original question solution and drawing actions');
assert.ok(!androidQuestions.includes('fetch(') || androidQuestions.includes('Authorization:'), 'Remote content fetch is authenticated');

for (const [name, source] of [['Android', productionAndroid], ['Website', productionWebsite]]) {
  assert.ok(source.includes("customFolderId = ''"), `${name}: content modal accepts customFolderId`);
  assert.ok(
    source.includes("customFolderId: String(customFolderId || '')") || source.includes('customFolderId: effCustomFolderId'),
    `${name}: form sends folder ID to Worker`
  );
}
assert.ok(
  worker.includes("const customFolderId = String(body.customFolderId || '').trim()") ||
  worker.includes("String(body.customFolderId || '').trim()"),
  'Worker validates the requested custom folder'
);
assert.ok(worker.includes('Selected custom folder does not exist in this chapter.'), 'Worker rejects invalid or cross-chapter folder targets');

// The Website keeps its existing separate Sheet and Assignment category UI.
assert.ok(websiteHtml.includes("openQuestionList(${ch.id}, 'Sheet Questions')"), 'Website Sheet Questions category preserved');
assert.ok(websiteHtml.includes("openQuestionList(${ch.id}, 'Assignment Questions')"), 'Website Assignment Questions category preserved');


// The old inline V422 header owner must not coexist with the shared controller.
for (const [name, html] of [['AndroidDeveloper', devAndroidHtml], ['Website', websiteHtml]]) {
  const inlineStart = html.indexOf('<script id="egd-v422-professional-single-plus-inline-folder-admin-actions">');
  const inlineEnd = html.indexOf('</script>', inlineStart);
  assert.ok(inlineStart >= 0 && inlineEnd > inlineStart, `${name}: inline folder manager exists`);
  const inlineFolderManager = html.slice(inlineStart, inlineEnd);
  assert.ok(!inlineFolderManager.includes('egdCanonicalHeaderPlus'), `${name}: inline manager does not create a second canonical header PLUS`);
  assert.equal((html.match(/<script src="egd_plus_folder_controller_v422\.js"><\/script>/g) || []).length, 1, `${name}: exactly one shared PLUS controller is loaded`);
}
assert.ok(!productionAndroid.includes("btn.className = 'egd-v417-dev-only egd-v417-header-plus'"), 'Android legacy v417 must not create its own header PLUS');
assert.ok(!productionWebsite.includes("btn.className = 'egd-v417-dev-only egd-v417-header-plus'"), 'Website legacy v417 must not create its own header PLUS');
for (const [name, source] of [['Android', commonAndroid], ['Website', commonWebsite]]) {
  assert.ok(source.includes('const headerControls = Array.from(header.querySelectorAll'), `${name}: canonical controller reconciles all header actions`);
  assert.ok(source.includes('if (el !== backButton && el !== plus) el.remove();'), `${name}: duplicate Home/Search/PLUS actions are removed`);
  assert.ok(source.includes('window.syncEgdV422PlusUI = function() { schedule(); };'), `${name}: inline legacy callbacks delegate to the one controller`);
  assert.ok(source.includes('.egd-v417-header-plus'), `${name}: legacy v417 header plus is purged`);
}

console.log('V4.2.2 REAL PLUS DEDUP + ANDROID QUESTIONS FOLDER: ALL ASSERTIONS PASSED');
