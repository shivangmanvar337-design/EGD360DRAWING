import { webcrypto, generateKeyPairSync } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  handleAdminGtuDashboard,
  handleAdminGtuStudentPro,
  handleAdminGtuGenerateCode,
  handleAdminGtuDeleteCode,
  handleAdminGtuRevokeReceipt,
  handleStudentMyReceipts,
  handleStudentRedeemGtuCode
} from './src/gtu-monetization-v481.js';
import {
  handleAdminUpsertSubject,
  handleAdminUpsertSubjectChapter,
  handleGetSubjectsCatalog,
  invalidateSubjectsCatalogCache
} from './src/gtu-subjects-v480.js';
import {
  handleAdminUpsertContent,
  handleListCentralizedContent,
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
const stuA = { uid: 'stu_a', email: 'a@gtu.ac.in', displayName: 'Aarav Patel' };
const stuB = { uid: 'stu_b', email: 'b@gtu.ac.in', displayName: 'Diya Shah' };
const hdrs = { 'Content-Type': 'application/json' };

// 1. Names, logos across all densities, package preservation, and byte-identical UI modules
{
  assert.ok(fs.readFileSync(path.join(repoRoot, 'android/app/src/main/res/values/strings.xml'), 'utf8').includes('<string name="app_name">GTU STUDY SEM 1</string>'));
  assert.ok(fs.readFileSync(path.join(repoRoot, 'android-developer/app/src/main/res/values/strings.xml'), 'utf8').includes('<string name="app_name">GTU STUDY SEM 1 DEVELOPER</string>'));
  assert.match(fs.readFileSync(path.join(repoRoot, 'android/app/build.gradle'), 'utf8'), /applicationId\s+"com\.egd\.app"/);

  for (const appDir of ['android', 'android-developer']) {
    for (const d of ['mipmap-mdpi', 'mipmap-hdpi', 'mipmap-xhdpi', 'mipmap-xxhdpi', 'mipmap-xxxhdpi']) {
      for (const f of ['ic_launcher.png', 'ic_launcher_round.png']) {
        const p = path.join(repoRoot, appDir, 'app/src/main/res', d, f);
        assert.ok(fs.existsSync(p) && fs.statSync(p).size > 1500, `Missing/tiny icon: ${p}`);
      }
    }
  }
  const wUi = fs.readFileSync(path.join(repoRoot, 'website/gtu_admin_monetization_v481.js'), 'utf8');
  assert.equal(wUi, fs.readFileSync(path.join(repoRoot, 'android/app/src/main/assets/gtu_admin_monetization_v481.js'), 'utf8'));
  assert.equal(wUi, fs.readFileSync(path.join(repoRoot, 'android-developer/app/src/main/assets/gtu_admin_monetization_v481.js'), 'utf8'));
  console.log('PASS [01] | Student/Developer names, com.egd.app, all 20 mipmap icons & byte-identical UI modules verified');
}

// 2. End-to-end monetization + { merge: true } + receipts + codes + Publish/Unpublish/Lock/Unlock
const origFetch = globalThis.fetch;
try {
  resetGoogleOAuthTokenCacheForTests();
  invalidateSubjectsCatalogCache();
  invalidateContentListCache();

  const dbDocs = new Map([
    ['users/stu_old_pro', {
      name: 'projects/p/databases/test-db/documents/users/stu_old_pro',
      fields: {
        uid: { stringValue: 'stu_old_pro' },
        name: { stringValue: 'Legacy Pro Student' },
        email: { stringValue: 'old@gtu.ac.in' },
        customLegacyNote: { stringValue: 'KEEP_ME_FOREVER' },
        isPro: { booleanValue: true },
        proCodeUsed: { stringValue: 'OLD-EGD-20' },
        deviceId: { stringValue: 'dev_old_phone_99' }
      }
    }],
    ['users/stu_a', {
      name: 'projects/p/databases/test-db/documents/users/stu_a',
      fields: { uid: { stringValue: 'stu_a' }, name: { stringValue: 'Aarav Patel' }, email: { stringValue: 'a@gtu.ac.in' }, customField: { stringValue: 'INTACT' } }
    }],
    ['receipts/OLD-REC-001', {
      name: 'projects/p/databases/test-db/documents/receipts/OLD-REC-001',
      fields: {
        receiptId: { stringValue: 'OLD-REC-001' },
        uid: { stringValue: 'stu_old_pro' },
        studentName: { stringValue: 'Legacy Pro Student' },
        studentEmail: { stringValue: 'old@gtu.ac.in' },
        amountInr: { integerValue: '20' },
        proCodeUsed: { stringValue: 'OLD-EGD-20' },
        status: { stringValue: 'VERIFIED' },
        createdAt: { timestampValue: '2026-11-01T00:00:00.000Z' }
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
      const prev = dbDocs.get(docPath) || { name: `projects/p/databases/test-db/documents/${docPath}`, fields: {} };
      const hasMask = u.includes('updateMask.fieldPaths=');
      const nextFields = hasMask ? { ...prev.fields, ...(body.fields || {}) } : { ...(body.fields || {}) };
      dbDocs.set(docPath, { name: prev.name, fields: nextFields });
      return new Response(JSON.stringify(dbDocs.get(docPath)), { status: 200 });
    }
    if (method === 'DELETE') {
      dbDocs.delete(docPath);
      return new Response('{}', { status: 200 });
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

  // Student denied admin dashboard
  assert.equal((await handleAdminGtuDashboard(new URL('https://w/api/admin/gtu/dashboard'), stuA, env, hdrs)).status, 403);

  // Dashboard loads historical Pro student + 4 verified legacy paid buyers & 7 SENT receipts
  const d1 = await (await handleAdminGtuDashboard(new URL('https://w/api/admin/gtu/dashboard'), devUser, env, hdrs)).json();
  assert.equal(d1.stats.totalStudents, 6);
  assert.equal(d1.stats.activeProStudents, 5);
  assert.equal(d1.stats.totalRevenueInr, 160);
  assert.ok(d1.receipts.some((r) => r.receiptId === 'OLD-REC-001'));
  assert.ok(d1.receipts.some((r) => r.receiptId === 'EGD-REC-20261227-EAC2786A'));

  // Grant Pro to stu_a -> merges without wiping customField & generates official receipt
  const gRes = await (await handleAdminGtuStudentPro({ uid: 'stu_a', action: 'grant', validityDays: 180, amountInr: 20 }, devUser, env, hdrs)).json();
  assert.equal(gRes.ok, true);
  assert.equal(gRes.isPro, true);
  assert.ok(gRes.receipt.receiptId.startsWith('GTU-REC-'));
  assert.equal(dbDocs.get('users/stu_a').fields.customField.stringValue, 'INTACT');

  // Reset device on legacy student -> preserves customLegacyNote!
  const rstRes = await (await handleAdminGtuStudentPro({ uid: 'stu_old_pro', action: 'reset_device' }, devUser, env, hdrs)).json();
  assert.equal(rstRes.ok, true);
  assert.equal(dbDocs.get('users/stu_old_pro').fields.deviceId.stringValue, '');
  assert.equal(dbDocs.get('users/stu_old_pro').fields.customLegacyNote.stringValue, 'KEEP_ME_FOREVER');

  // Generate Pro code GTU20-XXXX (single-use), delete unused check, redeem on stu_b
  const cUnused = (await (await handleAdminGtuGenerateCode({ prefix: 'GTU20', maxUses: 1, amountInr: 20 }, devUser, env, hdrs)).json()).code;
  assert.equal((await handleAdminGtuDeleteCode({ codeId: cUnused.codeId }, devUser, env, hdrs)).status, 200);

  const cLive = (await (await handleAdminGtuGenerateCode({ prefix: 'GTU20', maxUses: 1, amountInr: 20 }, devUser, env, hdrs)).json()).code;
  const rdm = await (await handleStudentRedeemGtuCode({ code: cLive.code, deviceId: 'dev_diya_1' }, stuB, env, hdrs)).json();
  assert.equal(rdm.ok, true);
  assert.equal(rdm.isPro, true);
  // Cannot reuse single-use code or delete redeemed code
  assert.equal((await handleStudentRedeemGtuCode({ code: cLive.code }, stuA, env, hdrs)).status, 409);
  assert.equal((await handleAdminGtuDeleteCode({ codeId: cLive.codeId }, devUser, env, hdrs)).status, 400);

  // Student receipt owner-isolation
  const myA = await (await handleStudentMyReceipts(new URL('https://w/api/gtu/my-receipts'), stuA, env, hdrs)).json();
  const myB = await (await handleStudentMyReceipts(new URL('https://w/api/gtu/my-receipts'), stuB, env, hdrs)).json();
  assert.equal(myA.receipts.length, 1);
  assert.equal(myA.receipts[0].uid, 'stu_a');
  assert.equal(myB.receipts.length, 1);
  assert.equal(myB.receipts[0].uid, 'stu_b');

  // Revoke stu_a receipt -> marks REVOKED & revokes stu_a Pro
  const rev = await (await handleAdminGtuRevokeReceipt({ receiptId: gRes.receipt.receiptId, revokeStudentPro: true }, devUser, env, hdrs)).json();
  assert.equal(rev.status, 'REVOKED');
  assert.equal(dbDocs.get('users/stu_a').fields.isPro.booleanValue, false);
  assert.equal(dbDocs.get(`pro_receipts/${gRes.receipt.receiptId}`).fields.status.stringValue, 'REVOKED');
  console.log('PASS [02] | Dashboard stats, {merge:true} Pro grant/revoke/reset, codes, redeem & receipt isolation verified');

  // 3. Full Publish / Unpublish / Lock / Unlock verification across Subject, Chapter & Content
  await handleAdminUpsertSubject({ subjectId: 'pps', shortName: 'PPS', name: 'Programming for Problem Solving', isPublished: false, isLocked: true }, devUser, env, hdrs);
  invalidateSubjectsCatalogCache();
  assert.equal((await (await handleGetSubjectsCatalog(new URL('https://w/api/subjects/catalog'), stuA, env, hdrs)).json()).subjects.some((s) => s.subjectId === 'pps'), false);
  assert.equal((await (await handleGetSubjectsCatalog(new URL('https://w/api/subjects/catalog'), devUser, env, hdrs)).json()).subjects.some((s) => s.subjectId === 'pps'), true);

  await handleAdminUpsertSubject({ subjectId: 'pps', isPublished: true, isLocked: false }, devUser, env, hdrs);
  invalidateSubjectsCatalogCache();
  assert.equal((await (await handleGetSubjectsCatalog(new URL('https://w/api/subjects/catalog'), stuA, env, hdrs)).json()).subjects.some((s) => s.subjectId === 'pps'), true);

  await handleAdminUpsertSubjectChapter({ subjectId: 'pps', chapterId: 'pps_ch1', chapterNumber: 1, title: 'Ch 1', isPublished: false }, devUser, env, hdrs);
  invalidateSubjectsCatalogCache();
  assert.equal((await (await handleGetSubjectsCatalog(new URL('https://w/api/subjects/catalog'), stuA, env, hdrs)).json()).chapters.some((c) => c.chapterId === 'pps_ch1'), false);
  await handleAdminUpsertSubjectChapter({ subjectId: 'pps', chapterId: 'pps_ch1', isPublished: true, isLocked: false }, devUser, env, hdrs);
  invalidateSubjectsCatalogCache();
  assert.equal((await (await handleGetSubjectsCatalog(new URL('https://w/api/subjects/catalog'), stuA, env, hdrs)).json()).chapters.some((c) => c.chapterId === 'pps_ch1'), true);

  const up = await (await handleAdminUpsertContent({ subjectId: 'pps', chapterId: '1', category: 'NOTES', title: 'Secret Notes', isPublished: true, isLocked: true, premiumOnly: true, notifyStudents: false }, devUser, env, hdrs)).json();
  invalidateContentListCache();
  assert.equal((await (await handleListCentralizedContent(new URL('https://w/api/content/list?subjectId=pps'), stuA, env, hdrs)).json()).items.length, 0);
  // Unlock both isLocked & premiumOnly
  await handleAdminUpsertContent({ contentId: up.contentId, isLocked: false, premiumOnly: false, notifyStudents: false }, devUser, env, hdrs);
  invalidateContentListCache();
  assert.equal((await (await handleListCentralizedContent(new URL('https://w/api/content/list?subjectId=pps'), stuA, env, hdrs)).json()).items.length, 1);
  // Unpublish hides immediately from students
  await handleAdminUpsertContent({ contentId: up.contentId, isPublished: false, status: 'draft', notifyStudents: false }, devUser, env, hdrs);
  invalidateContentListCache();
  assert.equal((await (await handleListCentralizedContent(new URL('https://w/api/content/list?subjectId=pps'), stuA, env, hdrs)).json()).items.length, 0);
  assert.equal((await (await handleListCentralizedContent(new URL('https://w/api/content/list?subjectId=pps'), devUser, env, hdrs)).json()).items.length, 1);
  console.log('PASS [03] | Publish / Unpublish / Lock / Unlock verified across Subjects, Chapters & Content');
  console.log('GTU_MONETIZATION_V481_SUMMARY: 3/3 PASSED');
} finally {
  globalThis.fetch = origFetch;
}
