import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { resetGoogleOAuthTokenCacheForTests } from './src/firebase-token.js';
import { handleAdminUpsertContent } from './src/production-v417.js';

const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' }
});
const originalFetch = globalThis.fetch;
const calls = [];
globalThis.fetch = async (url, options = {}) => {
  const target = String(url);
  calls.push({ url: target, options });
  if (target.includes('oauth2.googleapis.com/token')) {
    return new Response(JSON.stringify({ access_token: 'unit-test-token', expires_in: 3600 }), { status: 200 });
  }
  if (target.includes('/published_content/')) {
    return new Response(JSON.stringify({ name: target }), { status: 200 });
  }
  if (target.includes('/public_folder_access/')) {
    return new Response(JSON.stringify({ name: target }), { status: 200 });
  }
  throw new Error(`Unexpected fetch URL: ${target}`);
};

try {
  resetGoogleOAuthTokenCacheForTests();
  const env = {
    FIREBASE_CLIENT_EMAIL: 'test-service-account@example.iam.gserviceaccount.com',
    FIREBASE_PRIVATE_KEY: privateKey,
    FIREBASE_PROJECT_ID: 'egd-test-project',
    FIRESTORE_DATABASE_ID: '(default)'
  };
  const dev = { uid: 'wndMxxj8LmOGBYkJX7gklU9J9ty1', email: 'shivangmanvar2009@gmail.com' };
  const missingSub = await handleAdminUpsertContent({
    contentId: 'test-no-sub', chapterId: '4', category: 'PYQ', title: 'Blocked Without Subject',
    statement: 'Should fail', status: 'published', notifyStudents: false
  }, dev, env, new Headers());
  assert.equal(missingSub.status, 400, 'new publish without subjectId must be blocked');
  assert.equal((await missingSub.json()).code, 'SUBJECT_REQUIRED');

  const wildcardSub = await handleAdminUpsertContent({
    contentId: 'test-all-sub', subjectId: 'all_subjects', chapterId: '4', category: 'PYQ', title: 'Blocked Wildcard Subject',
    statement: 'Should fail', status: 'published', notifyStudents: false
  }, dev, env, new Headers());
  assert.equal(wildcardSub.status, 400, 'all_subjects wildcard must be blocked');

  const publish = await handleAdminUpsertContent({
    contentId: 'test-content-1', subjectId: 'egd', chapterId: '4', category: 'PYQ', title: 'Winter 2026 Q.1(a)',
    statement: 'Test statement', folderId: 'CONTENT_test-content-1', verifiedPyq: true, premiumOnly: true,
    attachmentUrl: 'https://example.invalid/test.pdf', status: 'published', notifyStudents: false
  }, dev, env, new Headers());
  assert.equal(publish.status, 200);
  const publishBody = await publish.json();
  assert.equal(publishBody.ok, true);
  assert.equal(publishBody.subjectId, 'egd');
  assert.equal(publishBody.subjectName, 'Engineering Graphics & Design');
  assert.equal(publishBody.folderId, 'CONTENT_test-content-1');
  const docCall = calls.find(x => x.url.includes('/published_content/test-content-1') && x.options?.method === 'PATCH');
  const markerCall = calls.find(x => x.url.includes('/public_folder_access/CONTENT_test-content-1') && x.options?.method === 'PATCH');
  assert.ok(docCall, 'central published_content document should be written');
  assert.ok(markerCall, 'public folder visibility marker should be written');
  const fields = JSON.parse(docCall.options.body).fields;
  assert.equal(fields.category.stringValue, 'PYQ');
  assert.equal(fields.subjectId.stringValue, 'egd');
  assert.equal(fields.subjectName.stringValue, 'Engineering Graphics & Design');
  assert.equal(fields.verifiedPyq.booleanValue, true);
  assert.equal(fields.premiumOnly.booleanValue, true);
  assert.equal(fields.attachmentUrl.stringValue, 'https://example.invalid/test.pdf');
  assert.equal(JSON.parse(markerCall.options.body).fields.visible.booleanValue, true);

  const draft = await handleAdminUpsertContent({
    contentId: 'test-content-1', subjectId: 'egd', chapterId: '4', category: 'PYQ', title: 'Winter 2026 Q.1(a)',
    statement: 'Test statement', folderId: 'CONTENT_test-content-1', status: 'draft', notifyStudents: false
  }, dev, env, new Headers());
  assert.equal(draft.status, 200);
  const markerDraft = calls.filter(x => x.url.includes('/public_folder_access/CONTENT_test-content-1')).at(-1);
  assert.equal(JSON.parse(markerDraft.options.body).fields.visible.booleanValue, false, 'drafts must not expose Storage files');

  const beforeDenied = calls.length;
  const denied = await handleAdminUpsertContent({ title: 'Student attempt' }, { uid: 'ordinary-student' }, env, new Headers());
  assert.equal(denied.status, 403);
  assert.equal(calls.length, beforeDenied, 'students must be rejected before any Firebase writes');

  console.log('PASS — centralized content upsert, category metadata, premium/PYQ flags, public Storage marker, draft hiding and student denial.');
} finally {
  globalThis.fetch = originalFetch;
  resetGoogleOAuthTokenCacheForTests();
}
