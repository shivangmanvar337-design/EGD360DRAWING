import assert from 'node:assert/strict';
import { isAuthorizedAdmin } from './src/admin-service.js';
import { validateNotificationPayload } from './src/validation.js';

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

test('Authorizes shivangmanvar337@gmail.com with empty env (fixes 403)', () => {
  assert.equal(isAuthorizedAdmin({ uid: 'uid_dev_337', email: 'shivangmanvar337@gmail.com', admin: false }, {}), true);
});

test('Authorizes shivangmanvar337@gmail.com case-insensitively', () => {
  assert.equal(isAuthorizedAdmin({ uid: 'uid_dev_337', email: '  ShivangManvar337@GMAIL.com ', admin: false }, {}), true);
});

test('Authorizes shivangmanvar2009@gmail.com', () => {
  assert.equal(isAuthorizedAdmin({ uid: 'uid_dev_2009', email: 'shivangmanvar2009@gmail.com', admin: false }, {}), true);
});

test('Authorizes owner UID 0EoG5jitg4RF0kv0uPlYU0yFCCl1', () => {
  assert.equal(isAuthorizedAdmin({ uid: '0EoG5jitg4RF0kv0uPlYU0yFCCl1', email: '', admin: false }, {}), true);
});

test('Authorizes Firebase custom claim admin=true', () => {
  assert.equal(isAuthorizedAdmin({ uid: 'custom_admin', email: 'other@egd.app', admin: true }, {}), true);
});

test('Authorizes extra env.ADMIN_EMAIL_ALLOWLIST entry', () => {
  assert.equal(
    isAuthorizedAdmin({ uid: 'extra_dev', email: 'coauthor@egd.app', admin: false }, { ADMIN_EMAIL_ALLOWLIST: 'coauthor@egd.app' }),
    true
  );
});

test('Blocks unauthorized student account (triggers HTTP 403)', () => {
  assert.equal(isAuthorizedAdmin({ uid: 'student_uid_123', email: 'student@gmail.com', admin: false }, {}), false);
});

test('Blocks null / missing uid', () => {
  assert.equal(isAuthorizedAdmin(null, {}), false);
  assert.equal(isAuthorizedAdmin({ email: 'shivangmanvar337@gmail.com' }, {}), false);
});

test('Validates Chapter 8 Syllabus FCM payload cleanly', () => {
  const err = validateNotificationPayload({
    title: 'New Syllabus Uploaded',
    message: 'Check updated GTU Syllabus PDF',
    category: 'New PDF Materials',
    platform: 'both',
    audience: 'all',
    targetChapterId: '8'
  });
  assert.equal(err, null);
});

console.log(`\nALL ${passed} FCM v3.6.0 AUTHORIZATION & SYLLABUS TESTS PASSED`);
