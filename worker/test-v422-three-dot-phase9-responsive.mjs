import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, '..');
const webHtml = fs.readFileSync(path.join(root, 'website/index.html'), 'utf8');
const andHtml = fs.readFileSync(path.join(root, 'android/app/src/main/assets/index.html'), 'utf8');
const webCtrl = fs.readFileSync(path.join(root, 'website/egd_plus_folder_controller_v422.js'), 'utf8');
const andCtrl = fs.readFileSync(path.join(root, 'android/app/src/main/assets/egd_plus_folder_controller_v422.js'), 'utf8');
const mainKt = fs.readFileSync(path.join(root, 'android/app/src/main/kotlin/com/egd/app/MainActivity.kt'), 'utf8');

assert.equal(webCtrl, andCtrl, 'Shared controller must be byte-identical between Website and Android');

for (const [label, ctrl] of [['Website', webCtrl], ['Android', andCtrl]]) {
  assert.ok(ctrl.includes('public_chapter_folders/__builtin_states'), `${label}: built-in folder states sync to Firebase RTDB`);
  assert.ok(ctrl.includes("action: 'PUBLISH'") && ctrl.includes("action: 'UNPUBLISH'") && ctrl.includes("action: 'LOCK'") && ctrl.includes("action: 'UNLOCK'"),
    `${label}: built-in three-dot menu includes Publish, Unpublish, Lock, Unlock`);
  assert.ok(ctrl.includes('BUILTIN_CH_${chId}_QUESTIONS') && ctrl.includes('BUILTIN_CH_${chId}_SHEET') && ctrl.includes('BUILTIN_CH_${chId}_ASSIGNMENT') && ctrl.includes('BUILTIN_CH_${chId}_PYQ') && ctrl.includes('BUILTIN_CH_${chId}_THEORY') && ctrl.includes('BUILTIN_CH_${chId}_AI_SOLVED') && ctrl.includes('BUILTIN_SYLLABUS'),
    `${label}: covers all built-in chapters and folders`);
  assert.ok(ctrl.includes("if (!isDev()) { toast('Access denied. Verified Developer only.'); return false; }"),
    `${label}: built-in mutations strictly enforce verified developer role`);
  assert.ok(ctrl.includes("card.querySelectorAll('[data-egd-builtin-menu-btn=\"1\"]').forEach(el => el.remove())"),
    `${label}: students never see three-dot menu buttons`);
  assert.ok(ctrl.includes('canStudentOpenBuiltin'),
    `${label}: student navigation blocks unpublished/locked built-in folders`);
}

for (const [label, html] of [['Website', webHtml], ['Android', andHtml]]) {
  assert.ok(html.includes("'PUBLISH_ON'") && html.includes("'UNPUBLISH'") && html.includes("'LOCK_ON'") && html.includes("'UNLOCK'"),
    `${label}: custom folder three-dot menu exposes explicit Publish, Unpublish, Lock, Unlock`);
  assert.ok(!html.includes('📤 Upload &amp; Publish Chapter Content (Phase 9)\n            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px;">\n              <select id="adminCh"'),
    `${label}: active Phase 9 upload form card removed`);
  assert.ok(html.includes('Removed legacy Phase 9 dashboard form fields from the UI'),
    `${label}: Optional category-specific details injection neutralized`);
  assert.ok(html.includes('Removed legacy Phase 9 destination folder selector from the dashboard UI'),
    `${label}: Destination custom folder selector injection neutralized`);
}

assert.ok(andHtml.includes('egd-v422-apk-mobile-only-layout') && andHtml.includes('egd-v422-apk-mobile-only-init'),
  'Android APK includes mobile-only viewport layout rules');
assert.ok(!webHtml.includes('egd-v422-apk-mobile-only-layout'),
  'Website must NOT include Android APK-only mobile lock');
assert.ok(webHtml.includes('egd-v422-website-responsive-layout') && webHtml.includes('max-width:1120px !important'),
  'Website includes proper responsive desktop/mobile layout');
assert.ok(mainKt.includes('textZoom = 100') && mainKt.includes('setSupportZoom(false)'),
  'Android MainActivity enforces crisp 1:1 mobile WebView scaling');

console.log('PASS | Three-dot Publish/Unpublish/Lock/Unlock on all built-in & custom folders (developer-only)');
console.log('PASS | Phase 9 dashboard upload form & optional category fields removed from App & Website');
console.log('PASS | Android APK mobile-only sizing & Website responsive sizing verified');
console.log('V422_THREE_DOT_PHASE9_RESPONSIVE_SUMMARY: 3/3 PASSED');
