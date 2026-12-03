import assert from 'node:assert/strict';
import { isAuthorizedAdmin } from './src/admin-service.js';
import { validateNotificationPayload } from './src/validation.js';

const PRIMARY_UID = 'wndMxxj8LmOGBYkJX7gklU9J9ty1';
let passed = 0;
function test(name, fn) { fn(); passed++; console.log(`PASS: ${name}`); }

test('Authorizes the exact configured Developer Firebase UID', () => {
  assert.equal(isAuthorizedAdmin({ uid: PRIMARY_UID, email: 'shivangmanvar2009@gmail.com' }, {}), true);
});
test('Does not trust email address without matching Developer UID', () => {
  assert.equal(isAuthorizedAdmin({ uid: 'some-other-uid', email: 'shivangmanvar2009@gmail.com' }, {}), false);
});
test('Does not trust a client-provided admin flag', () => {
  assert.equal(isAuthorizedAdmin({ uid: 'student-uid', admin: true }, {}), false);
});
test('Does not automatically retain the conflicting legacy Developer UID', () => {
  assert.equal(isAuthorizedAdmin({ uid: '0EoG5jitg4RF0kv0uPlYU0yFCCl1', email: 'shivangmanvar337@gmail.com' }, {}), false);
});
test('Allows an explicitly configured additional UID only through ADMIN_UID_ALLOWLIST', () => {
  assert.equal(isAuthorizedAdmin({ uid: 'verified-extra-uid' }, { ADMIN_UID_ALLOWLIST: `${PRIMARY_UID},verified-extra-uid` }), true);
});
test('Rejects an unconfigured Student UID', () => {
  assert.equal(isAuthorizedAdmin({ uid: 'student_uid_123', email: 'student@gmail.com' }, {}), false);
});
test('Rejects missing UID, null user, or email-only identity', () => {
  assert.equal(isAuthorizedAdmin(null, {}), false);
  assert.equal(isAuthorizedAdmin({ email: 'shivangmanvar2009@gmail.com' }, {}), false);
});
test('Validates Chapter 8 Syllabus FCM payload', () => {
  const err = validateNotificationPayload({ title: 'New Syllabus Uploaded', message: 'Check updated GTU Syllabus PDF', category: 'New PDF Materials', platform: 'both', audience: 'all', targetChapterId: '8' });
  assert.equal(err, null);
});

console.log(`\nALL ${passed} DEVELOPER UID AUTHORIZATION & SYLLABUS TESTS PASSED`);
