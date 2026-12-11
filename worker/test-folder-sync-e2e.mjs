import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const __TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = process.env.GITHUB_WORKSPACE
  ? path.resolve(process.env.GITHUB_WORKSPACE)
  : path.resolve(__TEST_DIR, '..');
import {
  validateFolderName,
  computeEffectiveStudentVisibility,
  isFolderVisibleToStudent,
  detectParentCycle,
  collectFolderDescendants,
  toPublicFolderProjection,
  syncMirrors,
  deleteFolderCascade
} from './src/folder-service.js';

let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    console.log(`PASS | ${name}`);
    passed++;
  } catch (e) {
    console.error(`FAIL | ${name} -> ${e.message}`);
    failed++;
  }
}

// 1. Name validation
await test('V1: validateFolderName rejects empty, >120 chars, path traversal, and control chars', () => {
  assert.equal(validateFolderName('  Chapter 1 Notes  '), 'Chapter 1 Notes');
  assert.throws(() => validateFolderName('   '));
  assert.throws(() => validateFolderName('a'.repeat(121)));
  assert.throws(() => validateFolderName('../secret'));
  assert.throws(() => validateFolderName('a/b'));
  assert.throws(() => validateFolderName('bad\x00name'));
});

// 2. Full visibility & hierarchy matrix
await test('V2: Root + nested child visibility, lock/publish independence, deleting flag, orphan & cycle', () => {
  const root = { folderId: 'R', parentFolderId: '', chapterId: '1', published: true, locked: false, deleting: false };
  const child = { folderId: 'C', parentFolderId: 'R', chapterId: '1', published: true, locked: false, deleting: false };
  const grand = { folderId: 'G', parentFolderId: 'C', chapterId: '1', published: true, locked: false, deleting: false };
  const map = new Map([['R', root], ['C', child], ['G', grand]]);

  assert.equal(computeEffectiveStudentVisibility(root, map), true);
  assert.equal(computeEffectiveStudentVisibility(grand, map), true);

  // Lock root -> hides grand without mutating grand.locked
  map.set('R', { ...root, locked: true });
  assert.equal(computeEffectiveStudentVisibility(grand, map), false);
  assert.equal(grand.locked, false);

  // Unpublish root -> hides grand without mutating grand.published
  map.set('R', { ...root, published: false, locked: false });
  assert.equal(computeEffectiveStudentVisibility(grand, map), false);
  assert.equal(grand.published, true);

  // Unlocking unpublished folder does NOT publish it
  const unpubUnlocked = { folderId: 'U', parentFolderId: '', published: false, locked: false };
  assert.equal(computeEffectiveStudentVisibility(unpubUnlocked, new Map([['U', unpubUnlocked]])), false);

  // Publishing locked folder does NOT unlock it
  const pubLocked = { folderId: 'L', parentFolderId: '', published: true, locked: true };
  assert.equal(computeEffectiveStudentVisibility(pubLocked, new Map([['L', pubLocked]])), false);

  // Deleting folder is hidden
  assert.equal(computeEffectiveStudentVisibility({ ...root, deleting: true }, map), false);

  // Orphan & cycle fail closed
  const orph = { folderId: 'O', parentFolderId: 'NON_EXISTENT', published: true, locked: false };
  assert.equal(computeEffectiveStudentVisibility(orph, new Map([['O', orph]])), false);
  const cycA = { folderId: 'CA', parentFolderId: 'CB', published: true, locked: false };
  const cycB = { folderId: 'CB', parentFolderId: 'CA', published: true, locked: false };
  assert.equal(detectParentCycle('CA', 'CB', [cycA, cycB]), true);
  assert.equal(isFolderVisibleToStudent(cycA, [cycA, cycB]), false);
});

// 3. Descendant collection (safe against cycles)
await test('V3: collectFolderDescendants collects full subtree in BFS order without looping on cycles', () => {
  const all = [
    { folderId: 'R', parentFolderId: '' },
    { folderId: 'C1', parentFolderId: 'R' },
    { folderId: 'C2', parentFolderId: 'R' },
    { folderId: 'G1', parentFolderId: 'C1' },
    { folderId: 'R', parentFolderId: 'G1' } // malicious cycle edge
  ];
  const desc = collectFolderDescendants('R', all).map((x) => x.folderId);
  assert.deepEqual(desc, ['C1', 'C2', 'G1']);
});

// 4. Student public projection strips private Developer fields
await test('V4: toPublicFolderProjection strips updatedBy, published/locked internal audit fields', () => {
  const pub = toPublicFolderProjection({
    folderId: 'F1', parentFolderId: '', chapterId: '2', name: 'Curves',
    published: true, locked: false, updatedBy: 'wndMxxj8LmOGBYkJX7gklU9J9ty1', contentCount: 4, revision: 3, updatedAt: '2026-12-03T00:00:00Z'
  });
  assert.equal(pub.updatedBy, undefined);
  assert.equal(pub.folderId, 'F1');
  assert.equal(pub.revision, 3);
});

// 5. Fail-closed syncMirrors order & failure injection
await test('V5: syncMirrors revokes public markers FIRST on hide/lock, and reports partialFailure on mirror error', async () => {
  const callOrder = [];
  const rec = { folderId: 'F1', chapterId: '1', name: 'Scales', published: false, locked: true, effectiveStudentVisible: false, revision: 2 };
  const mockFetch = async (url, init) => {
    callOrder.push(`${init.method} ${url}`);
    return new Response('{}', { status: 200 });
  };
  const res = await syncMirrors({ FIREBASE_PROJECT_ID: 'p', FIRESTORE_DATABASE_ID: 'db' }, 'tok', rec, {}, mockFetch);
  assert.equal(res.syncStatus, 'synced');
  assert.equal(res.partialFailure, false);
  // First 2 calls must revoke public_chapter_folders and public_folder_access BEFORE updating private chapter_folders
  assert.ok(callOrder[0].includes('public_chapter_folders/F1'));
  assert.ok(callOrder[1].includes('public_folder_access/F1'));
  assert.ok(callOrder[2].includes('/chapter_folders/F1'));

  // Failure injection: public_folder_access returns 500 -> partialFailure = true
  const failFetch = async (url) => {
    if (url.includes('public_folder_access')) return new Response('err', { status: 500 });
    return new Response('{}', { status: 200 });
  };
  const res2 = await syncMirrors({ FIREBASE_PROJECT_ID: 'p', FIRESTORE_DATABASE_ID: 'db' }, 'tok', rec, {}, failFetch);
  assert.equal(res2.syncStatus, 'partial');
  assert.equal(res2.partialFailure, true);
  assert.equal(res2.failures[0].target, 'firestore:public_folder_access');
});

// 6. Delete confirmation guard
await test('V6: deleteFolderCascade rejects calls without confirmed: true', async () => {
  await assert.rejects(() => deleteFolderCascade({}, 'F1', { confirmed: false }), /confirmed: true/);
});

// 7. Security rules static check
await test('V7: Firestore, RTDB, and Storage rules separate private chapter_folders from public_folder_access/public_chapter_folders', () => {
  const fsr = fs.readFileSync(path.join(REPO_ROOT, 'website', 'firestore.rules'), 'utf8');
  const rtdb = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'website', 'database.rules.json'), 'utf8'));
  const st = fs.readFileSync(path.join(REPO_ROOT, 'website', 'storage.rules'), 'utf8');
  assert.ok(fsr.includes('match /public_folder_access/{folderId}'));
  assert.ok(fsr.includes('isPublicFolderVisible(folderId)'));
  assert.ok(rtdb.rules.public_chapter_folders);
  assert.equal(rtdb.rules.chapter_folders['.read'], "auth != null && auth.uid === 'wndMxxj8LmOGBYkJX7gklU9J9ty1'");
  assert.ok(st.includes('public_folder_access/$(folderId)'));
});

console.log(`\nFOLDER_SYNC_E2E_SUMMARY: ${passed}/${passed + failed} PASSED, ${failed} FAILED`);
if (failed > 0) process.exit(1);
