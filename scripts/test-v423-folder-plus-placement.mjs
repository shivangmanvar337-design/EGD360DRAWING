import fs from 'node:fs';
import assert from 'node:assert/strict';

const root = new URL('../', import.meta.url);
const candidates = [
  { name: 'Android WebView', path: new URL('android/app/src/main/assets/index.html', root) },
  { name: 'Firebase Website', path: new URL('website/index.html', root) },
];
const targets = candidates.filter(target => fs.existsSync(target.path));
assert.ok(targets.length > 0, 'Run this test from the complete source root or an Android/Website source bundle.');

for (const target of targets) {
  const html = fs.readFileSync(target.path, 'utf8');
  const scriptStart = html.indexOf('<script id="egd-v422-professional-single-plus-inline-folder-admin-actions">');
  assert.notEqual(scriptStart, -1, `${target.name}: v4.2.2 canonical UI script exists`);
  const scriptEnd = html.indexOf('</script>', scriptStart);
  assert.notEqual(scriptEnd, -1, `${target.name}: UI script closes`);
  const script = html.slice(scriptStart, scriptEnd);

  assert.match(script, /'CUSTOM_FOLDER'/, `${target.name}: custom folder screen is covered by canonical header controller`);
  assert.match(script, /backendAdminVerified === true/, `${target.name}: PLUS requires backend-verified developer session`);
  assert.match(script, /const backButton = buttons\[0\] \|\| null/, `${target.name}: keep Back button`);
  assert.match(script, /button\.remove\(\); \/\/ remove duplicate plus, Home and Search actions/, `${target.name}: remove duplicate and legacy header actions`);
  assert.match(script, /if \(!developer\) \{[\s\S]*?return;\s*\}/, `${target.name}: student cannot receive PLUS`);
  assert.match(script, /plus\.onclick = async \(\)/, `${target.name}: PLUS action is wired`);
  assert.match(script, /customFolderId \|\| ''/, `${target.name}: add action targets currently opened folder`);
  assert.match(script, /adminCustomFolderId/, `${target.name}: content form exposes custom folder destination`);
  assert.match(script, /destination\.value = destinationFolderId/, `${target.name}: destination folder preselected`);

  const folderHeader = '<div class="mob-appbar"><button class="mob-appbar-btn" type="button" onclick="openChapterDetail(${Number(chapterId) || 1})" aria-label="Back to chapter">←</button><div style="font-size:17px;font-weight:900;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${safe(folder.name)}</div></div>';
  assert.ok(html.includes(folderHeader), `${target.name}: folder header has Back + title only; no static Home/duplicate PLUS`);
  assert.match(script, /plus\.textContent = '\+'/ , `${target.name}: canonical PLUS is the only add icon`);
  console.log(`PASS ${target.name}: custom-folder PLUS replaces Home, duplicate controls removed, student-safe, destination preselected`);
}

console.log('ALL v4.2.3 folder PLUS placement checks passed.');
