import assert from 'node:assert/strict';
import { isAuthorizedAdmin } from './src/admin-service.js';
import { validateNotificationPayload } from './src/validation.js';

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

test('Authorizes primary Developer UID wndMxxj8LmOGBYkJX7gklU9J9ty1', () => {
  assert.equal(isAuthorizedAdmin({ uid: 'wndMxxj8LmOGBYkJX7gklU9J9ty1', email: 'shivangmanvar2009@gmail.com' }, {}), true);
});
test('Rejects email-only match with wrong UID', () => {
  assert.equal(isAuthorizedAdmin({ uid: 'fake_uid', email: 'shivangmanvar2009@gmail.com', admin: true }, {}), false);
});
test('Rejects old 337 UID as Student', () => {
  assert.equal(isAuthorizedAdmin({ uid: '0EoG5jitg4RF0kv0uPlYU0yFCCl1', email: 'shivangmanvar337@gmail.com' }, {}), false);
});
test('Rejects normal student account', () => {
  assert.equal(isAuthorizedAdmin({ uid: 'student_01', email: 'student@gtu.ac.in' }, {}), false);
});
test('Validates Chapter 8 Syllabus notification payload', () => {
  const err = validateNotificationPayload({ title: 'Syllabus Update', message: 'Check Ch 8', targetChapterId: '8' });
  assert.equal(err, null);
});
console.log(`ALL ${passed} V3.9.7 FCM AUTH TESTS PASSED!`);
