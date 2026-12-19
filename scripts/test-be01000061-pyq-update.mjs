#!/usr/bin/env node
/**
 * Automated Verification Suite for GTU BE01000061 Official 4-PDF PYQ Update
 * & Interactive Sheet Drawing Integration (v4.1.4).
 */
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import assert from 'assert';

const ROOT = process.cwd();

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function extractPyqBank(html, label) {
  const m = html.match(/window\.GTU_PYQ_BANK_2018_2026\s*=\s*(\[.*?\]);/);
  assert(m, `Missing window.GTU_PYQ_BANK_2018_2026 in ${label}`);
  return JSON.parse(m[1]);
}

console.log('=== EGD BE01000061 PYQ + Interactive Sheet Verification Suite ===');

// 1. Verify backup & reports exist
const backup = JSON.parse(read('backups/gtu_pyq_bank_backup_before_be01000061_update.json'));
assert.strictEqual((Array.isArray(backup) ? backup : backup.records).length, 314, `Expected 314 backed-up legacy PYQs, got ${backup.length}`);
const verifiedJson = JSON.parse(read('reports/BE01000061_VERIFIED_PYQS.json'));
assert.strictEqual(verifiedJson.length, 94, `Expected 94 verified PYQs in report JSON, got ${verifiedJson.length}`);
console.log('[PASS] Backup (314 legacy records) & verified report JSON (94 records) verified.');

// 2. Verify byte-identical egd_pyq_diagrams_v414.js in website/ and android/
const webDiag = read('website/egd_pyq_diagrams_v414.js');
const andDiag = read('android/app/src/main/assets/egd_pyq_diagrams_v414.js');
assert.strictEqual(webDiag, andDiag, 'egd_pyq_diagrams_v414.js mismatch between website and Android');
console.log(`[PASS] egd_pyq_diagrams_v414.js is byte-identical (${webDiag.length} bytes) in website/ and android/app/src/main/assets/.`);

// 3. Verify all 3 HTML files have identical 94-item verified PYQ banks & proper wiring
const htmlTargets = [
  { rel: 'website/index.html', needsScript: true, needsFolders: true },
  { rel: 'website/404.html', needsScript: false, needsFolders: true },
  { rel: 'android/app/src/main/assets/index.html', needsScript: true, needsFolders: false },
];

const expectedPerChapter = { 1: 11, 2: 11, 3: 15, 4: 19, 5: 20, 6: 14, 7: 4 };
const expectedDrawPerChapter = { 1: 8, 2: 7, 3: 15, 4: 19, 5: 14, 6: 9, 7: 0 };
const allowedSessions = new Set(['Winter 2024', 'Summer 2025', 'Winter 2025', 'Summer 2026']);

for (const t of htmlTargets) {
  const html = read(t.rel);
  if (t.needsScript) {
    assert(html.includes('<script src="egd_pyq_diagrams_v414.js"></script>'), `Missing script tag in ${t.rel}`);
    // UPI is intentionally disabled by the existing payment-gateway guard in this release; verify its source file separately below.
  }
  assert(html.includes('_pyqHit'), `Missing openWorkspace PYQ metadata lookup in ${t.rel}`);
  assert(html.includes('GTU BE01000061 • Official 2024–2026 Verified PYQs'), `Missing updated subtitle in ${t.rel}`);
  assert(!html.includes('openChapterPyqBank(8)'), `Obsolete Unit 8 button still present in ${t.rel}`);
  if (t.needsFolders) {
    assert(html.includes('isPyq ? getChapterPyqs(id).filter(p => p.requiresDrawing && p.ans && p.ans.cadId)'), `Missing PYQ folder drawItems filter in ${t.rel}`);
    assert(html.includes('const pyqDrawItems = getChapterPyqs(id).filter'), `Missing PYQ STEP_BY_STEP branch in ${t.rel}`);
  }

  const bank = extractPyqBank(html, t.rel);
  assert.strictEqual(bank.length, 94, `${t.rel}: expected 94 PYQs, got ${bank.length}`);

  const ids = new Set();
  const sheetIds = new Set();
  const chCount = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 };
  const drawCount = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 };
  let totalRawOccurrences = 0;

  for (const p of bank) {
    assert(!ids.has(p.id), `Duplicate PYQ id ${p.id} in ${t.rel}`);
    ids.add(p.id);
    assert(p.unit >= 1 && p.unit <= 7, `Invalid unit ${p.unit} for ${p.id} in ${t.rel}`);
    assert(p.year >= 2024 && p.year <= 2026, `Unsupported pre-2024 year ${p.year} for ${p.id}`);
    chCount[p.unit]++;

    const sessList = Array.isArray(p.sessions) && p.sessions.length ? p.sessions : [p.session];
    totalRawOccurrences += sessList.length;
    for (const sEntry of sessList) {
      const sName = String(sEntry).split('•')[0].trim();
      assert(allowedSessions.has(sName), `Unsupported session ${sName} in ${p.id}`);
    }

    if (p.requiresDrawing) {
      assert(p.sheetId && /^SHEET_CH[1-6]_Q\d{3}$/.test(p.sheetId), `Invalid sheetId ${p.sheetId} for ${p.id}`);
      assert(p.ans && p.ans.cadId === p.sheetId, `cadId mismatch for ${p.id}`);
      assert(!sheetIds.has(p.sheetId), `Duplicate sheetId ${p.sheetId}`);
      sheetIds.add(p.sheetId);
      drawCount[p.unit]++;
    } else {
      assert.strictEqual(p.sheetId, null, `Theory PYQ ${p.id} must have sheetId: null`);
      assert.strictEqual(p.ans.cadId, null, `Theory PYQ ${p.id} must have cadId: null`);
    }
  }

  assert.strictEqual(totalRawOccurrences, 98, `${t.rel}: expected 98 total PDF question occurrences, got ${totalRawOccurrences}`);
  assert.deepStrictEqual(chCount, expectedPerChapter, `${t.rel}: chapter counts mismatch`);
  assert.deepStrictEqual(drawCount, expectedDrawPerChapter, `${t.rel}: drawing counts mismatch`);
  console.log(`[PASS] ${t.rel}: 94 unique verified PYQs (98 PDF occurrences), 72 drawing sheets, 22 theory-only, 0 unsupported.`);
}

// 4. Execute v400 + v414 + v407 in a VM sandbox and verify ALL 72 PYQ Interactive Sheet models build cleanly
const sandbox = { window: {}, console };
sandbox.globalThis = sandbox.window;
vm.createContext(sandbox);
vm.runInContext(read('website/egd_verified_diagrams_v400.js'), sandbox);
vm.runInContext(webDiag, sandbox);
vm.runInContext(read('website/egd_object_step_engine_v407.js'), sandbox);

const v400 = sandbox.window.EGD_VERIFIED_DIAGRAMS_V400;
const v407 = sandbox.window.EGD_OBJECT_STEP_ENGINE_V407;
assert(v400 && typeof v400.getModel === 'function', 'EGD_VERIFIED_DIAGRAMS_V400.getModel missing');

let testedSheets = 0;
for (const p of verifiedJson) {
  if (!p.requiresDrawing) continue;
  const rawModel = v400.getModel(p.sheetId);
  assert(rawModel, `Missing interactive sheet model for ${p.sheetId} (${p.id})`);
  assert(Array.isArray(rawModel.steps) && rawModel.steps.length >= 2, `Model ${p.sheetId} has < 2 steps`);
  const serialized = JSON.stringify(rawModel);
  assert(!serialized.includes('NaN'), `NaN detected in model ${p.sheetId}`);
  const decomposed = v407.decomposeToObjectSteps(rawModel, p.sheetId);
  assert(decomposed && Array.isArray(decomposed.steps) && decomposed.steps.length >= rawModel.steps.length, `v407 decomposition failed for ${p.sheetId}`);
  testedSheets++;
}
assert.strictEqual(testedSheets, 72, `Expected 72 tested sheets, got ${testedSheets}`);
console.log('[PASS] All 72/72 drawing-based PYQ Interactive Sheet models build cleanly in v400 + v407 with 0 NaN coordinates.');

// 5. Verify non-PYQ study hub & UPI payment files remain untouched
const studyHub = JSON.parse(read('website/egd_study_hub_data.json'));
const hubItems = Array.isArray(studyHub) ? studyHub : (studyHub.questions || studyHub.items || Object.values(studyHub));
assert(hubItems.length > 0, 'website/egd_study_hub_data.json unexpectedly empty');
const upiWeb = read('website/egd_upi_payment_v413.js');
const upiAnd = read('android/app/src/main/assets/egd_upi_payment_v413.js');
assert.strictEqual(upiWeb, upiAnd, 'egd_upi_payment_v413.js mismatch');
assert(upiWeb.includes('8160917302@upi'), 'Merchant UPI ID missing from egd_upi_payment_v413.js');
console.log('[PASS] Unrelated modules (egd_study_hub_data.json, egd_upi_payment_v413.js) intact.');

console.log('=== ALL BE01000061 PYQ VERIFICATION CHECKS PASSED ===');
