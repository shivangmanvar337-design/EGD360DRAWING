import { webcrypto, generateKeyPairSync } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  DEFAULT_SUBJECTS,
  DEFAULT_CHAPTERS,
  normalizeSubjectId,
  seedDefaultSubjectsAndChapters,
  handleGetSubjectsCatalog,
  handleAdminUpsertSubject,
  handleAdminDeleteSubject,
  handleAdminUpsertSubjectChapter,
  handleAdminDeleteSubjectChapter,
  invalidateSubjectsCatalogCache
} from './src/gtu-subjects-v480.js';
import {
  handleListCentralizedContent,
  handleAdminUpsertContent,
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
const stuUser = { uid: 'stu_test_1', email: 'student@gtu.ac.in' };
const hdrs = { 'Content-Type': 'application/json' };

// 1. Verify GTU STUDY SEM 1 branding, unchanged com.egd.app, manifest.json, versions, and 6 bundled PDFs
{
  const stuStrings = fs.readFileSync(path.join(repoRoot, 'android/app/src/main/res/values/strings.xml'), 'utf8');
  assert.ok(stuStrings.includes('<string name="app_name">GTU STUDY SEM 1</string>'));

  const stuGradle = fs.readFileSync(path.join(repoRoot, 'android/app/build.gradle'), 'utf8');
  assert.match(stuGradle, /applicationId\s+"com\.egd\.app"/);
  assert.match(stuGradle, /namespace\s+'com\.egd\.app'/);
  assert.match(stuGradle, /versionCode\s+444/);
  assert.match(stuGradle, /versionName\s+"4\.8\.4"/);

  const devGradle = fs.readFileSync(path.join(repoRoot, 'android-developer/app/build.gradle'), 'utf8');
  assert.match(devGradle, /versionCode\s+448/);
  assert.match(devGradle, /versionName\s+"4\.8\.4"/);

  const manifest = JSON.parse(fs.readFileSync(path.join(repoRoot, 'website/manifest.json'), 'utf8'));
  assert.equal(manifest.name, 'GTU STUDY SEM 1');
  assert.equal(manifest.short_name, 'GTU Sem 1');

  const webHtml = fs.readFileSync(path.join(repoRoot, 'website/index.html'), 'utf8');
  assert.ok(webHtml.includes('<title>GTU STUDY SEM 1</title>'));
  assert.ok(webHtml.includes('rel="manifest" href="/manifest.json"'));
  assert.match(webHtml, /src="gtu_subjects_hub_v480\.js(?:\?v=[^"]+)?"/);
  assert.ok(webHtml.includes('EGD Drafting Studio')); // Preserved inside EGD workspace!

  for (const dir of ['website/syllabus', 'android/app/src/main/assets/syllabus', 'android-developer/app/src/main/assets/syllabus']) {
    for (const code of ['BE01000061', 'BE01R00121', 'BE01RR0021', 'BE01R00161', 'BE01R00051', 'BE01R00041']) {
      const p = path.join(repoRoot, dir, `${code}.pdf`);
      assert.ok(fs.existsSync(p) && fs.statSync(p).size > 100000, `Missing/empty syllabus PDF: ${dir}/${code}.pdf`);
    }
  }
  const hubWeb = fs.readFileSync(path.join(repoRoot, 'website/gtu_subjects_hub_v480.js'), 'utf8');
  const hubAnd = fs.readFileSync(path.join(repoRoot, 'android/app/src/main/assets/gtu_subjects_hub_v480.js'), 'utf8');
  const hubDev = fs.readFileSync(path.join(repoRoot, 'android-developer/app/src/main/assets/gtu_subjects_hub_v480.js'), 'utf8');
  assert.equal(hubWeb, hubAnd);
  assert.equal(hubWeb, hubDev);
  console.log('PASS [01] | Branding (GTU STUDY SEM 1), com.egd.app preserved, manifest.json, v4.8.0 (440/444) & 6x3 syllabus PDFs verified');
}

// 2. Verify defaults & legacy normalization
{
  assert.deepEqual(DEFAULT_SUBJECTS.map((s) => s.subjectId), ['egd', 'pps', 'physics', 'ipdc', 'bee', 'maths']);
  assert.equal(DEFAULT_CHAPTERS.filter((c) => c.subjectId === 'pps').length, 8);
  assert.equal(DEFAULT_CHAPTERS.filter((c) => c.subjectId === 'physics').length, 6);
  assert.equal(DEFAULT_CHAPTERS.filter((c) => c.subjectId === 'ipdc').length, 6);
  assert.equal(DEFAULT_CHAPTERS.filter((c) => c.subjectId === 'bee').length, 5);
  assert.equal(DEFAULT_CHAPTERS.filter((c) => c.subjectId === 'maths').length, 5);
  assert.equal(DEFAULT_CHAPTERS.filter((c) => c.subjectId === 'egd').length, 7);
  assert.equal(normalizeSubjectId(''), '');
  assert.equal(normalizeSubjectId(null), '');
  assert.equal(normalizeSubjectId('PPS'), 'pps');
  assert.equal(normalizeSubjectId('ALL_SUBJECTS'), '');
  assert.equal(normalizeSubjectId('all'), '');
  console.log('PASS [02] | Exact 6 default subjects, 37 deterministic chapters & strict subject normalization (no wildcards) verified');
}

// 3. Mock Firestore end-to-end: auto-seed idempotency, admin CRUD, core EGD deletion guard, legacy content fallback
const origFetch = globalThis.fetch;
try {
  resetGoogleOAuthTokenCacheForTests();
  invalidateSubjectsCatalogCache();
  invalidateContentListCache();

  const dbDocs = new Map([
    // Pre-existing legacy EGD content doc WITHOUT subjectId field!
    ['published_content/legacy_egd_sheet_1', {
      name: 'projects/p/databases/test-db/documents/published_content/legacy_egd_sheet_1',
      fields: {
        contentId: { stringValue: 'legacy_egd_sheet_1' },
        chapterId: { stringValue: '1' },
        category: { stringValue: 'SHEET_QUESTION' },
        title: { stringValue: 'Legacy Diagonal Scale Sheet' },
        fileUrl: { stringValue: 'https://firebasestorage.googleapis.com/v0/b/old/o/legacy.pdf' },
        isPublished: { booleanValue: true },
        isLocked: { booleanValue: false },
        status: { stringValue: 'published' },
        createdAt: { timestampValue: '2025-01-01T00:00:00.000Z' }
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
    if (method === 'DELETE') {
      dbDocs.delete(docPath);
      return new Response('{}', { status: 200 });
    }
    if (method === 'GET') {
      if (dbDocs.has(docPath)) {
        return new Response(JSON.stringify(dbDocs.get(docPath)), { status: 200 });
      }
      const docs = [];
      for (const [k, v] of dbDocs.entries()) {
        if (k.startsWith(docPath + '/') && !k.slice(docPath.length + 1).includes('/')) docs.push(v);
      }
      if (docPath.includes('/')) return new Response('{}', { status: 404 });
      return new Response(JSON.stringify({ documents: docs }), { status: 200 });
    }
    return new Response('{}', { status: 404 });
  };

  // First catalog call auto-seeds 6 subjects & 37 chapters
  const catRes = await handleGetSubjectsCatalog(new URL('https://w/api/subjects/catalog'), stuUser, env, hdrs);
  const catJson = await catRes.json();
  assert.equal(catRes.status, 200);
  assert.equal(catJson.seeded, true);
  assert.equal(catJson.subjects.length, 6);
  assert.equal(catJson.chapters.length, 37);

  // Re-seeding without force skips cleanly (0 duplicates)
  const seed2 = await seedDefaultSubjectsAndChapters(env, { force: false, userUid: devUser.uid });
  assert.equal(seed2.skipped, true);

  // Admin cannot delete core EGD subject
  const delEgd = await handleAdminDeleteSubject({ subjectId: 'egd', confirmed: true }, devUser, env, hdrs);
  assert.equal(delEgd.status, 400);
  assert.equal((await delEgd.json()).code, 'CANNOT_DELETE_CORE_EGD');

  // Student denied admin subject upsert
  const stuTry = await handleAdminUpsertSubject({ shortName: 'HACK', name: 'Hack' }, stuUser, env, hdrs);
  assert.equal(stuTry.status, 403);

  // Admin adds custom draft subject & chapter; student cannot see drafts
  const addSub = await handleAdminUpsertSubject({ shortName: 'BME', code: 'BE01R00091', name: 'Basic Mechanical Engineering', isPublished: false }, devUser, env, hdrs);
  assert.equal(addSub.status, 200);
  const addCh = await handleAdminUpsertSubjectChapter({ subjectId: 'pps', chapterNumber: 9, title: 'Ch 9: Bonus Lab Programs', isPublished: true }, devUser, env, hdrs);
  assert.equal(addCh.status, 200);

  invalidateSubjectsCatalogCache();
  const stuCat2 = await (await handleGetSubjectsCatalog(new URL('https://w/api/subjects/catalog'), stuUser, env, hdrs)).json();
  assert.equal(stuCat2.subjects.some((s) => s.subjectId === 'bme'), false);
  assert.equal(stuCat2.chapters.some((c) => c.title.includes('Bonus Lab')), true);

  invalidateSubjectsCatalogCache();
  const devCat2 = await (await handleGetSubjectsCatalog(new URL('https://w/api/subjects/catalog'), devUser, env, hdrs)).json();
  assert.equal(devCat2.subjects.some((s) => s.subjectId === 'bme'), true);

  // Admin removes custom subject & chapter cleanly
  assert.equal((await handleAdminDeleteSubject({ subjectId: 'bme', confirmed: true }, devUser, env, hdrs)).status, 200);
  assert.equal((await handleAdminDeleteSubjectChapter({ chapterId: (await addCh.json()).chapter.chapterId, confirmed: true }, devUser, env, hdrs)).status, 200);

  // Publish new PPS NOTES item (Cloudinary) & verify legacy EGD doc stays strictly under EGD
  const ppsUp = await handleAdminUpsertContent({
    subjectId: 'pps',
    subjectChapterId: 'pps_ch1',
    chapterId: '1',
    category: 'NOTES',
    contentTab: 'notes',
    title: 'Unit 1 C Basics PDF',
    fileUrl: 'https://res.cloudinary.com/hvbi7mc1/raw/upload/v1/unit1.pdf',
    cloudinaryPublicId: 'unit1',
    isPublished: true,
    notifyStudents: false
  }, devUser, env, hdrs);
  assert.equal(ppsUp.status, 200);

  const egdList = await (await handleListCentralizedContent(new URL('https://w/api/content/list?subjectId=egd'), stuUser, env, hdrs)).json();
  assert.equal(egdList.items.some((x) => x.contentId === 'legacy_egd_sheet_1'), true);
  assert.equal(egdList.items.some((x) => x.title === 'Unit 1 C Basics PDF'), false);

  const ppsList = await (await handleListCentralizedContent(new URL('https://w/api/content/list?subjectId=pps'), stuUser, env, hdrs)).json();
  assert.equal(ppsList.items.some((x) => x.title === 'Unit 1 C Basics PDF'), true);
  assert.equal(ppsList.items.some((x) => x.contentId === 'legacy_egd_sheet_1'), false);
  console.log('PASS [03] | Idempotent seeding, EGD delete protection, draft isolation & legacy EGD content preservation verified');
  console.log('GTU_6_SUBJECTS_PLATFORM_SUMMARY: 3/3 PASSED');
} finally {
  globalThis.fetch = origFetch;
}
