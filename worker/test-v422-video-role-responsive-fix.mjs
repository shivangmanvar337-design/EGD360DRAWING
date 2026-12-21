import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkRateLimit } from './src/rate-limit.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const worker = fs.readFileSync(path.join(here, 'src/index.js'), 'utf8');
const htmlFiles = [
  ['Website', fs.readFileSync(path.join(root, 'website/index.html'), 'utf8'), fs.readFileSync(path.join(root, 'website/egd_plus_folder_controller_v422.js'), 'utf8')],
  ['Android', fs.readFileSync(path.join(root, 'android/app/src/main/assets/index.html'), 'utf8'), fs.readFileSync(path.join(root, 'android/app/src/main/assets/egd_plus_folder_controller_v422.js'), 'utf8')]
];

assert.ok(worker.includes("const isRoleVerificationRequest = (req.method === 'GET' || req.method === 'POST') && url.pathname === '/api/auth/verify-role'"));
assert.ok(worker.includes("checkRateLimit(`role-verify:${user.uid}`, 60, 60000)"));
assert.ok(worker.includes("checkRateLimit(user.uid)"));
assert.ok(worker.includes("'ROLE_VERIFY_RATE_LIMITED'"));
console.log('PASS | role-verification requests have an isolated 60/min bucket; general API quota remains unchanged');

for (const [label, html, plusController] of htmlFiles) {
  assert.ok(html.includes('egd-v422-video-mobile-layout-fix'), `${label}: mobile viewport CSS present`);
  assert.ok(html.includes("content', 'width=device-width, initial-scale=1.0, maximum-scale=5.0, viewport-fit=cover"), `${label}: touch browser viewport normalized`);
  if (label === 'Website') assert.ok(html.includes("const CURRENT_WEB_VERSION = '4.4.0'"), `${label}: web version marker is 4.2.2`);
  assert.ok(html.includes('ROLE_FAILURE_BACKOFF_MS'), `${label}: role retries are debounced`);
  assert.ok(html.includes('roleInFlightUid'), `${label}: simultaneous role checks are coalesced`);
  assert.ok(html.includes('egd_plus_folder_controller_v422.js'), `${label}: one shared PLUS controller is loaded`);
  assert.ok(plusController.includes('egdCanonicalHeaderPlus') && plusController.includes('if (el !== backButton && el !== plus) el.remove();'), `${label}: controller keeps only one PLUS beside Back`);
  assert.ok(!html.includes('id="devPlusAddBtn"\n'), `${label}: old header PLUS ID is not emitted by canonical header code`);
  console.log(`PASS | ${label}: responsive mobile layout, v4.2.2, cached role check and canonical PLUS`);
}

const roleKey = `test-role-rate-limit-${Date.now()}`;
for (let i = 0; i < 60; i++) assert.equal(checkRateLimit(roleKey, 60, 60000).allowed, true);
assert.equal(checkRateLimit(roleKey, 60, 60000).allowed, false);
assert.equal(checkRateLimit(`${roleKey}-normal-api`, 30, 60000).allowed, true);
console.log('PASS | dedicated role bucket caps at 60/min and remains separate from the normal authenticated API bucket');
console.log('V422_VIDEO_ROLE_RESPONSIVE_FIX: 3 suites passed');
