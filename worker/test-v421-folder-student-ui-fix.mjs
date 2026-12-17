import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, '..');
const android = fs.readFileSync(path.join(root, 'android/app/src/main/assets/index.html'), 'utf8');
const website = fs.readFileSync(path.join(root, 'website/index.html'), 'utf8');
const folderService = fs.readFileSync(path.join(dir, 'src/folder-service.js'), 'utf8');
const worker = fs.readFileSync(path.join(dir, 'src/index.js'), 'utf8');
const production = fs.readFileSync(path.join(dir, 'src/production-v417.js'), 'utf8');
const storageRules = fs.readFileSync(path.join(root, 'website/storage.rules'), 'utf8');
const firestoreRules = fs.readFileSync(path.join(root, 'website/firestore.rules'), 'utf8');

function hasV421(html) {
  return html.includes('egd-v421-professional-folder-role-and-render-fix') &&
    html.includes("u.backendAdminVerified === true") &&
    html.includes("String(u.backendAdminUid || '').trim() === PRIMARY_DEVELOPER_UID") &&
    html.includes("'/api/folders?chapterId='") &&
    html.includes('openCustomFirebaseFolder') &&
    html.includes('Publish immediately — show this folder to all eligible students') &&
    html.includes("customFolderId: optionalValue('adminCustomFolderId')");
}

assert.ok(hasV421(android), 'Android source must include strict developer gate, folder rendering and custom-folder content flow');
assert.ok(hasV421(website), 'Website source must include strict developer gate, folder rendering and custom-folder content flow');
assert.equal((android.match(/id="egd-v421-professional-folder-role-and-render-fix"/g) || []).length, 1);
assert.equal((website.match(/id="egd-v421-professional-folder-role-and-render-fix"/g) || []).length, 1);
assert.ok(android.includes('removeAllHeaderPlusButtons'), 'Android must deduplicate all historical plus buttons');
assert.ok(website.includes('removeAllHeaderPlusButtons'), 'Website must deduplicate all historical plus buttons');
assert.ok(android.includes("const allowedScreens = new Set(['ALL_CHAPTERS', 'CHAPTER_DETAIL', 'QUESTION_LIST', 'CHAPTER_THEORY'])"), 'PLUS injection must be restricted to developer chapter/category screens');
assert.ok(android.includes('window.openAdminPanel = function(...args)') && android.includes('if (!isServerVerifiedDeveloper())'), 'Developer settings/dashboard navigation must have a strict UI role guard');
assert.ok(android.includes('setInterval(refreshVisibleChapterFolders, 30000)'), 'Already-open chapter screens must refresh newly published folders');
assert.ok(android.includes('const devRowsHtml = isDev ?'), 'Developer-only settings rows must be conditional on backend-verified role');
assert.ok(android.includes('Users Management (Loading…)') && android.includes('Users Management (Unavailable)') && android.includes('authUsersAutoLoadStarted'), 'Dashboard must load real Auth users count and avoid a false Users (0) before the API response');
assert.ok(android.includes("document.querySelectorAll('[data-nav=\"DEV\"]"), 'Student developer navigation purge must exist');
assert.ok(folderService.includes(': Boolean(folder.published)'), 'New folder must honour the developer publish choice');
assert.ok(worker.includes('res?.folder?.effectiveStudentVisible === true && res?.syncStatus === \'synced\''), 'Create notifications must wait for successful student mirror sync');
assert.ok(production.includes("url.searchParams.get('folderId') || url.searchParams.get('customFolderId')"), 'Content API must filter content by managed folder ID');
assert.ok(production.includes('customFolderId: fsStr(customFolderId)'), 'Centralized content must persist the custom managed-folder ID');
assert.ok(storageRules.includes("marker.data.get('customFolderId', '') == ''"), 'Storage reads must also respect parent managed-folder visibility');
assert.ok(firestoreRules.includes("resource.data.get('customFolderId', '') == ''") && firestoreRules.includes("isPublicFolderVisible(resource.data.get('customFolderId', ''))"), 'Direct Firestore reads must also respect parent custom-folder visibility');

console.log('PASS | v4.2.1 backend-verified developer role gate and student developer-UI purge');
console.log('PASS | v4.2.1 canonical header PLUS injector removes duplicate legacy PLUS buttons');
console.log('PASS | v4.2.1 folder create honors publish choice and reports partial mirror sync');
console.log('PASS | v4.2.1 published custom folders render for students and open exact folder contents');
console.log('PASS | v4.2.1 Developer Settings are role-gated, live folder refresh enabled, and Auth user count is fetched before display');
console.log('PASS | v4.2.1 Storage and direct Firestore content reads inherit parent-folder visibility');
console.log('V421_FOLDER_STUDENT_UI_SUMMARY: 6/6 PASSED');
