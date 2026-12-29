import { webcrypto, generateKeyPairSync } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  normalizeSubjectId,
  handleGetSubjectsCatalog,
  handleAdminUpsertSubjectChapter,
  invalidateSubjectsCatalogCache
} from './src/gtu-subjects-v480.js';
import {
  handleListCentralizedContent,
  handleAdminUpsertContent,
  resolveContentSubjectId,
  invalidateContentListCache
} from './src/production-v417.js';
import { resetGoogleOAuthTokenCacheForTests } from './src/firebase-token.js';

const repoRoot = path.resolve(import.meta.dirname, '..');
const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
});

const env = {
  FIREBASE_PROJECT_ID: 'gen-lang-client-0312185195',
  FIRESTORE_DATABASE_ID: 'test-db',
  FIREBASE_CLIENT_EMAIL: 'egd-test@gen-lang-client-0312185195.iam.gserviceaccount.com',
  FIREBASE_PRIVATE_KEY: privateKey,
  ADMIN_UID_ALLOWLIST: 'wndMxxj8LmOGBYkJX7gklU9J9ty1'
};
const devUser = { uid: 'wndMxxj8LmOGBYkJX7gklU9J9ty1', email: 'shivangmanvar337@gmail.com' };
const stuUser = { uid: 'stu_iso_1', email: 'student@gtu.ac.in' };
const hdrs = { 'Content-Type': 'application/json' };
const ALL_6 = ['egd', 'pps', 'physics', 'ipdc', 'bee', 'maths'];

// 1. Unit checks on strict subject normalization & legacy classification
{
  for (const bad of ['', null, undefined, ' ', 'all', 'ALL', 'all_subjects', 'ALL_SUBJECTS', 'global', 'none', 'uncategorized']) {
    assert.equal(normalizeSubjectId(bad), '', `normalizeSubjectId(${JSON.stringify(bad)}) must return ''`);
  }
  assert.equal(normalizeSubjectId('PHYSICS'), 'physics');
  assert.equal(normalizeSubjectId('BE01RR0021'), 'physics');
  assert.equal(normalizeSubjectId('BE01R00041'), 'maths');

  assert.equal(resolveContentSubjectId({ rawSubjectId: 'all_subjects', category: 'NOTES', chapterId: '1' }), 'uncategorized');
  assert.equal(resolveContentSubjectId({ rawSubjectId: '', category: 'NOTES', chapterId: '1' }), 'uncategorized');
  assert.equal(resolveContentSubjectId({ rawSubjectId: '', category: 'VIDEO', chapterId: '1' }), 'uncategorized');
  assert.equal(resolveContentSubjectId({ rawSubjectId: '', category: 'SHEET_QUESTION', chapterId: '99' }), 'uncategorized');
  assert.equal(resolveContentSubjectId({ rawSubjectId: '', category: 'SHEET_QUESTION', chapterId: '1' }), 'egd');
  assert.equal(resolveContentSubjectId({ rawSubjectId: 'physics', category: 'NOTES', chapterId: '1' }), 'physics');
  console.log('PASS [01] | Strict subject normalization & legacy/wildcard classification verified');
}

// 2. End-to-end Worker isolation tests with mock Firestore
const origFetch = globalThis.fetch;
try {
  resetGoogleOAuthTokenCacheForTests();
  invalidateSubjectsCatalogCache();
  invalidateContentListCache();

  const dbDocs = new Map([
    ['published_content/legacy_all_subjects_doc', {
      name: 'projects/p/databases/test-db/documents/published_content/legacy_all_subjects_doc',
      fields: {
        contentId: { stringValue: 'legacy_all_subjects_doc' },
        subjectId: { stringValue: 'all_subjects' },
        chapterId: { stringValue: '1' },
        category: { stringValue: 'NOTES' },
        title: { stringValue: 'Legacy Wildcard Doc' },
        isPublished: { booleanValue: true },
        status: { stringValue: 'published' }
      }
    }],
    ['published_content/legacy_uncategorized_notes', {
      name: 'projects/p/databases/test-db/documents/published_content/legacy_uncategorized_notes',
      fields: {
        contentId: { stringValue: 'legacy_uncategorized_notes' },
        chapterId: { stringValue: '1' },
        category: { stringValue: 'NOTES' },
        title: { stringValue: 'Uncategorized Orphan Note' },
        isPublished: { booleanValue: true },
        status: { stringValue: 'published' }
      }
    }],
    ['published_content/legacy_egd_sheet_only', {
      name: 'projects/p/databases/test-db/documents/published_content/legacy_egd_sheet_only',
      fields: {
        contentId: { stringValue: 'legacy_egd_sheet_only' },
        chapterId: { stringValue: '2' },
        category: { stringValue: 'SHEET_QUESTION' },
        title: { stringValue: 'Legacy EGD Cycloid Sheet' },
        isPublished: { booleanValue: true },
        status: { stringValue: 'published' }
      }
    }]
  ]);

  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u === 'https://oauth2.googleapis.com/token') {
      return new Response(JSON.stringify({ access_token: 'mock-tok', expires_in: 3600 }), { status: 200 });
    }
    const method = (init.method || 'GET').toUpperCase();
    const docPath = u.split('/documents/')[1]?.split('?')[0] || '';
    if (method === 'PATCH') {
      const body = JSON.parse(init.body || '{}');
      dbDocs.set(docPath, { name: `projects/p/databases/test-db/documents/${docPath}`, fields: body.fields || {} });
      return new Response(JSON.stringify(dbDocs.get(docPath)), { status: 200 });
    }
    if (method === 'GET') {
      if (dbDocs.has(docPath)) return new Response(JSON.stringify(dbDocs.get(docPath)), { status: 200 });
      const docs = [];
      for (const [k, v] of dbDocs.entries()) {
        if (k.startsWith(docPath + '/') && !k.slice(docPath.length + 1).includes('/')) docs.push(v);
      }
      if (docPath.includes('/')) return new Response('{}', { status: 404 });
      return new Response(JSON.stringify({ documents: docs }), { status: 200 });
    }
    return new Response('{}', { status: 404 });
  };

  // Block missing or wildcard subject on publish & chapter creation
  for (const badSub of [undefined, '', 'all_subjects', 'all', 'uncategorized']) {
    const res = await handleAdminUpsertContent({
      ...(badSub !== undefined ? { subjectId: badSub } : {}),
      chapterId: '1',
      category: 'NOTES',
      title: `Bad Publish ${String(badSub)}`,
      notifyStudents: false
    }, devUser, env, hdrs);
    assert.equal(res.status, 400, `Publish with subjectId=${JSON.stringify(badSub)} must return 400`);
    assert.equal((await res.json()).code, 'SUBJECT_REQUIRED');
  }
  const badCh = await handleAdminUpsertSubjectChapter({ subjectId: 'all_subjects', chapterNumber: 1, title: 'Bad Ch' }, devUser, env, hdrs);
  assert.equal(badCh.status, 400);

  // Publish Physics content
  const phyRes = await handleAdminUpsertContent({
    contentId: 'phy_iso_1',
    subjectId: 'PHYSICS',
    subjectChapterId: 'physics_ch1',
    chapterId: '1',
    category: 'NOTES',
    title: 'Elasticity Stress Strain PDF',
    fileUrl: 'https://res.cloudinary.com/hvbi7mc1/raw/upload/v1/elasticity.pdf',
    isPublished: true,
    notifyStudents: false
  }, devUser, env, hdrs);
  assert.equal(phyRes.status, 200);
  const phyJson = await phyRes.json();
  assert.equal(phyJson.subjectId, 'physics');
  assert.equal(phyJson.subjectName, 'Engineering Physics');

  // Strict per-subject API checks across ALL 6 subjects (both Student & Developer)
  for (const role of [stuUser, devUser]) {
    for (const sid of ALL_6) {
      const r = await handleListCentralizedContent(new URL(`https://w/api/content/list?subjectId=${sid}`), role, env, hdrs);
      const data = await r.json();
      assert.equal(data.ok, true);
      const ids = data.items.map((x) => x.contentId);
      assert.equal(ids.includes('legacy_all_subjects_doc'), false, `all_subjects leaked into ${sid}`);
      assert.equal(ids.includes('legacy_uncategorized_notes'), false, `uncategorized leaked into ${sid}`);
      assert.equal(ids.includes('phy_iso_1'), sid === 'physics', `phy_iso_1 visibility mismatch in ${sid}`);
      assert.equal(ids.includes('legacy_egd_sheet_only'), sid === 'egd', `legacy EGD sheet visibility mismatch in ${sid}`);
    }
  }

  // Invalid / wildcard query returns empty list (never dumps everything)
  const wcList = await (await handleListCentralizedContent(new URL('https://w/api/content/list?subjectId=all_subjects'), stuUser, env, hdrs)).json();
  assert.deepEqual(wcList.items, []);
  assert.equal(wcList.code, 'STRICT_SUBJECT_REQUIRED');

  // Catalog strict ?subjectId= filter
  const phyCat = await (await handleGetSubjectsCatalog(new URL('https://w/api/subjects/catalog?subjectId=physics'), stuUser, env, hdrs)).json();
  assert.deepEqual(phyCat.subjects.map((s) => s.subjectId), ['physics']);
  assert.ok(phyCat.chapters.length > 0 && phyCat.chapters.every((c) => c.subjectId === 'physics'));
  console.log('PASS [02] | Strict backend subject isolation, publish validation, wildcard blocking & legacy safety verified');
} finally {
  globalThis.fetch = origFetch;
}

// 3. Frontend 3-way parity, strict UI isolation checks & Android new login screen checks
{
  const hubPaths = [
    'website/gtu_subjects_hub_v480.js',
    'android/app/src/main/assets/gtu_subjects_hub_v480.js',
    'android-developer/app/src/main/assets/gtu_subjects_hub_v480.js'
  ];
  const hubs = hubPaths.map((p) => fs.readFileSync(path.join(repoRoot, p), 'utf8'));
  assert.equal(hubs[0], hubs[1], 'Student hub JS must match website byte-for-byte');
  assert.equal(hubs[0], hubs[2], 'Developer hub JS must match website byte-for-byte');
  assert.ok(!hubs[0].includes('value="all_subjects"'), 'Publish modal must not offer ALL_SUBJECTS option');
  assert.ok(!hubs[0].includes("itSub !== 'all_subjects'"), 'getItemsForSubject must not allow all_subjects leak');
  assert.ok(!hubs[0].includes("if (itSub === 'all_subjects')"), 'getItemsForChapter must not allow all_subjects leak');
  assert.ok(hubs[0].includes('function resetSubjectViewState('), 'Must reset previous subject state/DOM on switch');
  assert.ok(hubs[0].includes('/api/content/list?subjectId='), 'Must fetch strictly by subjectId on subject switch');
  assert.ok(hubs[0].includes('-- Select Subject (Required) --'), 'Must require explicit subject selection in publish modal');

  for (const rel of ['android/app/src/main/assets/index.html', 'android-developer/app/src/main/assets/index.html']) {
    const html = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
    const defs = html.match(/function renderAuthScreen\(\)/g) || [];
    assert.equal(defs.length, 1, `${rel} must have EXACTLY 1 active function renderAuthScreen(), found ${defs.length}`);
    assert.ok(html.includes('id="gtuAndroidNewAuth"'), `${rel} must render new dark-navy GTU STUDY SEM 1 login UI`);
    assert.ok(html.includes('function _gtuToggleAuthPass('), `${rel} must include Show/Hide password toggle`);
    assert.ok(html.includes('id="loginEmailInp"') && html.includes('id="loginPassInp"'), `${rel} must keep login input IDs`);
    assert.ok(html.includes('id="suNameInput"') && html.includes('id="suEnrollInput"') && html.includes('id="suEmailInput"') && html.includes('id="suPassInput"'), `${rel} must keep signup input IDs`);
    assert.ok(html.includes('id="fpEmailInput"'), `${rel} must keep forgot password input ID`);
    assert.ok(html.includes('id="egdwAuthError"') && html.includes('id="egdwAuthSuccess"'), `${rel} must include inline auth status boxes`);
    assert.ok(html.includes('Continue with Google') && html.includes('handleGoogleAuthWeb()'), `${rel} must preserve Google Sign-In button`);
    assert.ok(html.includes('function _legacyRenderAuthScreenWhite()'), `${rel} old white override must be neutralized`);
    assert.ok(html.includes('function _legacyRenderAuthScreenPhoto()'), `${rel} old photo override must be neutralized`);
  }
  console.log('PASS [03] | Frontend 3-way parity, strict UI state reset & single active Android dark-navy login page verified');
}

console.log('STRICT_SUBJECT_ISOLATION_AND_ANDROID_LOGIN_SUMMARY: 3/3 PASSED');
