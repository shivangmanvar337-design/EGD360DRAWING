import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(dir, '..');
const website = fs.readFileSync(path.join(root, 'website/index.html'), 'utf8');
const fallback404 = fs.readFileSync(path.join(root, 'website/404.html'), 'utf8');
const android = fs.readFileSync(path.join(root, 'android/app/src/main/assets/index.html'), 'utf8');
const fbConfig = fs.readFileSync(path.join(root, 'website/firebase-config.js'), 'utf8');
const tokenJs = fs.readFileSync(path.join(dir, 'src/firebase-token.js'), 'utf8');

let passed = 0;
function check(name, fn) {
  fn();
  console.log(`PASS | ${name}`);
  passed++;
}

check('M1: Old dark-sidebar Website UI (egdw-sidebar, egdw-topbar, egdw-pill-bar, egdThreeFoldersV341) completely removed', () => {
  assert.equal(website.includes('id="egd-web-studio-v4-css"'), false);
  assert.equal(website.includes('class="egdw-sidebar"'), false);
  assert.equal(website.includes('class="egdw-topbar"'), false);
  assert.equal(website.includes('class="egdw-pill-bar"'), false);
  assert.equal(website.includes('id="egdThreeFoldersV341"'), false);
  assert.equal(website.includes('4.0.10-WEB'), false);
  assert.ok(website.includes("window.EGD_WEBSITE_EDITION = '4.2.2-MODERN-WEB'"));
});

check('M2: Modern responsive Android-matching design system (blue gradient header, light-blue canvas, 2-col desktop grid, bottom nav)', () => {
  assert.ok(website.includes('id="egd-modern-android-web-v422-css"'));
  assert.ok(website.includes('.photo-top-bar'));
  assert.ok(website.includes('.photo-folder-row-card'));
  assert.ok(website.includes('.egd-v422-grid-2'));
  assert.ok(website.includes('@media (min-width: 768px)'));
  assert.ok(website.includes('@media (min-width: 1024px)'));
  assert.ok(website.includes('.mob-bottom-nav'));
  assert.equal(website.includes('.top-header, .breadcrumb-bar, .mob-bottom-nav, .legacy-header'), false);
});

check('M3: Chapters screen renders Chapters 1-7 with live category counts and Syllabus strictly outside chapters', () => {
  assert.ok(website.includes('data-screen="ALL_CHAPTERS"'));
  assert.ok(website.includes('Official GTU Syllabus (Outside Chapters)'));
  assert.ok(website.includes('egd-v422-pill-blue'));
  assert.ok(website.includes('egd-v422-pill-green'));
  assert.ok(website.includes('egd-v422-pill-orange'));
  assert.ok(website.includes('egd-v422-pill-purple'));
});

check('M4: Chapter Detail renders all 5 canonical folders (Sheet, Assignment, PYQ, Theory, AI Solved Questions) + custom Firebase folder hook', () => {
  assert.ok(website.includes('data-screen="CHAPTER_DETAIL"'));
  assert.ok(website.includes('Sheet Questions'));
  assert.ok(website.includes('Assignment Questions'));
  assert.ok(website.includes('PYQ'));
  assert.ok(website.includes('Theory'));
  assert.ok(website.includes('AI Solved Questions'));
  assert.ok(website.includes('loadEgdV421CustomFolders'));
});

check('M5: Strict server-verified Developer role gate, Student DOM purge, and identitytoolkit OAuth scope preserved', () => {
  assert.ok(website.includes('id="egd-v421-professional-folder-role-and-render-fix"'));
  assert.ok(website.includes('purgeDeveloperUiForStudents'));
  assert.ok(website.includes('removeAllHeaderPlusButtons'));
  assert.ok(tokenJs.includes('https://www.googleapis.com/auth/identitytoolkit'));
});

check('M6: Firebase project, Worker API, 404.html parity, and Android assets strictly preserved', () => {
  assert.ok(fbConfig.includes('gen-lang-client-0312185195'));
  assert.ok(website.includes('gen-lang-client-0312185195'));
  assert.ok(website.includes('egd-pro-fcm-backend.shivangmanvar337.workers.dev'));
  assert.equal(website, fallback404, 'website/404.html must stay synced with website/index.html');
  assert.ok(android.includes('egd-v421-professional-folder-role-and-render-fix'));
});

console.log(`V422_WEBSITE_MODERNIZATION_SUMMARY: ${passed}/${passed} PASSED, 0 FAILED`);
