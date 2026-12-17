import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const __TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = process.env.GITHUB_WORKSPACE
  ? path.resolve(process.env.GITHUB_WORKSPACE)
  : path.resolve(__TEST_DIR, '..');
import { isAuthorizedAdmin, PRIMARY_DEVELOPER_UID } from './src/admin-service.js';
import { resolveCorsHeaders, computeHealthStatus } from './src/index.js';
import { requireStrongHmacSecret } from './src/secure-auth.js';
import {
  computeEffectiveStudentVisibility,
  isFolderVisibleToStudent,
  detectParentCycle
} from './src/folder-service.js';
import { normalizeStructuredSolution, validateDrawingScene } from './src/ai-service.js';
import { evaluateClientUpdate } from './src/auto-update.js';

let passed = 0;
let failed = 0;
function runTest(name, fn) {
  try {
    fn();
    console.log(`PASS | ${name}`);
    passed++;
  } catch (e) {
    console.error(`FAIL | ${name} -> ${e.message}`);
    failed++;
  }
}

// 1. TASK B: Strict single-UID Developer vs Student security
runTest('B1: Primary Developer UID (wndMxxj8LmOGBYkJX7gklU9J9ty1) authorized', () => {
  assert.equal(isAuthorizedAdmin({ uid: PRIMARY_DEVELOPER_UID, email: 'shivangmanvar2009@gmail.com' }), true);
});
runTest('B2: Old 337 UID (0EoG5jitg4RF0kv0uPlYU0yFCCl1) rejected as Student', () => {
  assert.equal(isAuthorizedAdmin({ uid: '0EoG5jitg4RF0kv0uPlYU0yFCCl1', email: 'shivangmanvar337@gmail.com' }), false);
});
runTest('B3: Forged client admin=true or email-only match rejected', () => {
  assert.equal(isAuthorizedAdmin({ uid: 'student_01', email: 'shivangmanvar2009@gmail.com', admin: true, role: 'developer' }), false);
  assert.equal(isAuthorizedAdmin({ email: 'shivangmanvar2009@gmail.com' }), false);
  assert.equal(isAuthorizedAdmin(null), false);
});

// 2. TASK D: Strict CORS & Honest /health & Fail-Closed HMAC
runTest('D1: CORS allows approved origin and rejects unknown origin with allowed=false', () => {
  const okReq = new Request('https://worker.example/health', { headers: { Origin: 'https://egd360drawing.web.app' } });
  const ok = resolveCorsHeaders(okReq, {});
  assert.equal(ok.allowed, true);
  assert.equal(ok.headers['Access-Control-Allow-Origin'], 'https://egd360drawing.web.app');

  const badReq = new Request('https://worker.example/health', { headers: { Origin: 'https://evil.example.com' } });
  const bad = resolveCorsHeaders(badReq, {});
  assert.equal(bad.allowed, false);
  assert.equal(bad.headers['Access-Control-Allow-Origin'], undefined);
});
runTest('D2: /health reports degraded when required secrets are missing', () => {
  const h = computeHealthStatus({});
  assert.equal(h.status, 'degraded');
  assert.equal(h.secureAuthEnabled, false);
  assert.equal(h.otpHmacReady, false);
  assert.ok(h.missingConfig.includes('FIREBASE_WEB_API_KEY'));
  assert.ok(h.missingConfig.includes('OTP_HMAC_SECRET (>=32 chars)'));
});
runTest('D3: requireStrongHmacSecret fails closed if missing or < 32 chars', () => {
  assert.throws(() => requireStrongHmacSecret({}), /OTP_HMAC_SECRET/);
  assert.throws(() => requireStrongHmacSecret({ OTP_HMAC_SECRET: 'short_secret' }), /OTP_HMAC_SECRET/);
  const strong = 'a'.repeat(32);
  assert.equal(requireStrongHmacSecret({ OTP_HMAC_SECRET: strong }), strong);
});

// 3. TASK E: Folder Ancestor Visibility, Cycles & Orphans
runTest('E1: Ancestor publish/lock rules propagate to descendants', () => {
  const rootPub = { folderId: 'root', parentFolderId: '', published: true, locked: false };
  const childPub = { folderId: 'child', parentFolderId: 'root', published: true, locked: false };
  const map1 = new Map([['root', rootPub], ['child', childPub]]);
  assert.equal(computeEffectiveStudentVisibility(childPub, map1), true);

  const rootLocked = { ...rootPub, locked: true };
  const map2 = new Map([['root', rootLocked], ['child', childPub]]);
  assert.equal(computeEffectiveStudentVisibility(childPub, map2), false);

  const rootUnpub = { ...rootPub, published: false };
  const map3 = new Map([['root', rootUnpub], ['child', childPub]]);
  assert.equal(computeEffectiveStudentVisibility(childPub, map3), false);
});
runTest('E2: Orphan child and cyclic parent fail closed', () => {
  const orphan = { folderId: 'orph', parentFolderId: 'missing_parent', published: true, locked: false };
  assert.equal(computeEffectiveStudentVisibility(orphan, new Map([['orph', orphan]])), false);

  const a = { folderId: 'A', parentFolderId: 'B', published: true, locked: false };
  const b = { folderId: 'B', parentFolderId: 'A', published: true, locked: false };
  assert.equal(computeEffectiveStudentVisibility(a, new Map([['A', a], ['B', b]])), false);
  assert.equal(detectParentCycle('A', 'B', [a, b]), true);
  assert.equal(isFolderVisibleToStudent(a, [a, b]), false);
});

// 4. TASK G: AI Typed Geometry Schema & Honest Verification (NOT_CHECKED default)
runTest('G1: Missing satisfiesOriginalQuestion becomes NOT_CHECKED (never true)', () => {
  const sol = normalizeStructuredSolution({ card5_finalAnswer: 'Length = 70 mm' }, 'Find length');
  assert.equal(sol.card6_verification.verificationStatus, 'NOT_CHECKED');
  assert.equal(sol.card6_verification.satisfiesOriginalQuestion, null);
});
runTest('G2: Valid typed drawingScene + deterministic solver -> VERIFIED', () => {
  const scene = {
    units: 'mm',
    viewBox: [0, 0, 800, 520],
    primitives: [{ id: 'L1', type: 'line', layer: 'outline', x1: 100, y1: 200, x2: 170, y2: 200 }],
    steps: [{ stepNumber: 1, operation: 'add', objectIds: ['L1'], reason: 'Draw XY line' }]
  };
  assert.equal(validateDrawingScene(scene).valid, true);
  const sol = normalizeStructuredSolution({
    card1_question: { extractedQuestion: 'A straight line AB 70 mm long is inclined at 30 deg to HP and 45 deg to VP. End A is 15 mm above HP and 20 mm in front of VP. Draw its projections.' },
    card3_steps: [{ stepNumber: 1, title: 'Draw XY line', instruction: 'Draw XY reference line.' }],
    card5_finalAnswer: 'TL = 70 mm',
    drawingScene: scene,
    card6_verification: { satisfiesOriginalQuestion: true }
  });
  assert.equal(sol.card6_verification.verificationStatus, 'VERIFIED');
  assert.equal(sol.card6_verification.satisfiesOriginalQuestion, true);
});
runTest('G3: Invalid drawingScene (NaN coordinate or bad ref) -> NEEDS_REVIEW even if model claims true', () => {
  const badScene = {
    units: 'mm',
    primitives: [{ id: 'L1', type: 'line', x1: 0, y1: NaN, x2: 50, y2: 0 }],
    steps: [{ stepNumber: 1, operation: 'add', objectIds: ['MISSING_ID'] }]
  };
  assert.equal(validateDrawingScene(badScene).valid, false);
  const sol = normalizeStructuredSolution({
    card1_question: { extractedQuestion: 'Draw custom engineering diagram.' },
    card3_steps: [{ stepNumber: 1, title: 'Step 1', instruction: 'Draw line.' }],
    card5_finalAnswer: 'TL = 70 mm',
    drawingScene: badScene,
    card6_verification: { satisfiesOriginalQuestion: true }
  });
  assert.equal(sol.card6_verification.verificationStatus, 'NEEDS_REVIEW');
  assert.equal(sol.card6_verification.satisfiesOriginalQuestion, false);
});

// 5. TASK I: Auto-update version 4.2.0 (414) evaluation
runTest('I1: Auto-update triggers for older versions (412/413 -> 414) and stays up-to-date on 414', () => {
  const vj = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'website', 'version.json'), 'utf8'));
  assert.equal(vj.versionName, '4.2.0');
  assert.equal(vj.versionCode, 414);
  assert.equal(vj.forceUpdate, false);
  assert.equal(evaluateClientUpdate(vj, 'android', 412).updateAvailable, true);
  assert.equal(evaluateClientUpdate(vj, 'android', 413).updateAvailable, true);
  assert.equal(evaluateClientUpdate(vj, 'android', 414).updateAvailable, false);
});

console.log(`\nV397_AUDIT_SUMMARY: ${passed}/${passed + failed} PASSED, ${failed} FAILED`);
if (failed > 0) process.exit(1);
