#!/usr/bin/env node
/**
 * v4.2.11 GTU Interactive Sheet verification: authoritative paper mapping,
 * exact sheet routing, progressive object steps, geometry bounds, and known regressions.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const ROOT = process.cwd();
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const report = JSON.parse(read('reports/BE01000061_VERIFIED_PYQS.json'));
const papers = JSON.parse(read('scripts/gtu_paper_solutions_dataset.json'));
const html = read('website/index.html');
const bankMatch = html.match(/window\.GTU_PYQ_BANK_2018_2026\s*=\s*(\[.*?\]);/s);
assert(bankMatch, 'Official GTU bank is missing from website HTML');
const bank = JSON.parse(bankMatch[1]);

function normalizeCode(value) {
  const m = String(value || '').match(/Q\s*\.?\s*(\d+)\s*\(\s*([a-z])\s*\)\s*(?:[-–—]\s*)?(OR)?/i);
  return m ? `Q.${m[1]}(${m[2].toLowerCase()})${m[3] ? '|OR' : ''}` : '';
}
function findOccurrence(records, session, year, qNo) {
  const label = `${session} ${year}`.trim().toLowerCase();
  const code = normalizeCode(qNo);
  return records.find((r) => (r.sessions || []).some((occ) => {
    const parts = String(occ).split('•');
    return String(parts.shift() || '').trim().toLowerCase() === label
      && normalizeCode(parts.join('•').trim()) === code;
  })) || null;
}

assert.equal(report.length, 94, 'Expected 94 unique source question records');
assert.equal(bank.length, 94, 'Expected 94 records in deployed official bank');
let rawOccurrences = 0, mappedOccurrences = 0, mismatchedLegacyCadFlags = 0;
for (const paper of papers) {
  for (const q of paper.questions) {
    rawOccurrences++;
    const src = findOccurrence(report, paper.session, paper.year, q[0]);
    assert(src, `Missing official source mapping: ${paper.session} ${paper.year} ${q[0]}`);
    mappedOccurrences++;
    if (Boolean(q[2]) !== Boolean(src.requiresDrawing)) mismatchedLegacyCadFlags++;
  }
}
assert.equal(rawOccurrences, 98, 'Expected all 98 original question/OR occurrences');
assert.equal(mappedOccurrences, 98, 'Every source-paper occurrence must map to an audited record');
assert.equal(report.filter((p) => p.requiresDrawing).length, 72, 'Expected 72 drawing-required records');
assert.equal(report.filter((p) => !p.requiresDrawing).length, 22, 'Expected 22 theory-only records');
assert.equal(mismatchedLegacyCadFlags, 3, 'Expected known stale legacy CAD flags to be overridden by authoritative PDF mapping');

// Load the actual browser engines in a deterministic VM context.
const window = { GTU_PYQ_BANK_2018_2026: bank, toast: () => {} };
const sandbox = { window, console, document: {}, setTimeout, clearTimeout };
sandbox.globalThis = window;
vm.createContext(sandbox);
for (const file of [
  'website/egd_verified_diagrams_v400.js',
  'website/egd_pyq_diagrams_v414.js',
  'website/egd_object_step_engine_v407.js',
  'website/egd_interactive_sheet_v408.js',
  'website/egd_gtu_interactive_engine_v428.js'
]) vm.runInContext(read(file), sandbox, { filename: file });

const pyqApi = window.EGD_PYQ_DIAGRAMS_V414;
const stepApi = window.EGD_OBJECT_STEP_ENGINE_V407;
const sheetApi = window.EGD_INTERACTIVE_SHEET_V408;
const engine = window.egdInteractiveSheet;
assert(pyqApi && stepApi && sheetApi && engine, 'Interactive engine APIs failed to load');

const sheetIds = new Set();
let builtSheets = 0, minProgressiveSteps = Infinity, maxProgressiveSteps = 0;
const invalidSheets = [];
for (const record of report.filter((p) => p.requiresDrawing)) {
  assert(record.sheetId, `Missing sheetId for ${record.id}`);
  assert(!sheetIds.has(record.sheetId), `Duplicate sheetId ${record.sheetId}`);
  sheetIds.add(record.sheetId);
  const raw = pyqApi.getModel(record.sheetId);
  assert(raw && Array.isArray(raw.steps) && raw.steps.length >= 2, `Missing base model for ${record.sheetId}`);
  assert(raw.steps.every((st) => Array.isArray(st.elements) && st.elements.length > 0), `Empty construction stage in ${record.sheetId}`);
  const progressive = stepApi.decomposeToObjectSteps(JSON.parse(JSON.stringify(raw)), record.sheetId);
  assert(progressive.steps.length >= raw.steps.length, `Object-step expansion failed for ${record.sheetId}`);
  assert(progressive.steps.every((st) => Array.isArray(st.elements) && st.elements.length > 0), `Empty object-level step in ${record.sheetId}`);
  assert(progressive.steps.every((st, i) => Number(st.sourceStage) >= 1 && Number.isFinite(Number(st.sourceStage))), `Missing stage mapping ${record.sheetId}`);
  assert(!JSON.stringify(progressive).includes('NaN'), `NaN geometry in ${record.sheetId}`);
  const fitted = sheetApi.fitModelViewBoxV408(JSON.parse(JSON.stringify(progressive)));
  assert([fitted.minX, fitted.minY, fitted.width, fitted.height].every(Number.isFinite), `Invalid fitted viewBox for ${record.sheetId}`);
  assert(fitted.width > 0 && fitted.height > 0, `Zero-sized viewBox for ${record.sheetId}`);
  minProgressiveSteps = Math.min(minProgressiveSteps, progressive.steps.length);
  maxProgressiveSteps = Math.max(maxProgressiveSteps, progressive.steps.length);
  builtSheets++;
}
assert.equal(builtSheets, 72, 'All 72 drawing sheets must build and expand');

// Regression 1: theory-only Winter 2025 Q.5(a) must never launch an unrelated CAD drawing.
const winter2025AutoCad = bank.find((p) => p.session === 'Winter 2025' && p.qCode === 'Q.5(a)');
assert(winter2025AutoCad && winter2025AutoCad.requiresDrawing === false && winter2025AutoCad.sheetId === null);
assert.equal(engine.buildGtuQuestionSpecificSheetModel({
  examYear: 2025, examSession: 'Winter 2025', questionNumber: 'Q.5(a)', isOfficialGtuPyq: true
}), null, 'Theory-only question unexpectedly returned an Interactive Sheet');

// Regression 2: Summer 2026 Q.1(b) must resolve to its exact pentagon involute model.
const involuteRecord = bank.find((p) => p.session === 'Summer 2026' && p.qCode === 'Q.1(b)');
assert(involuteRecord && involuteRecord.sheetId === 'SHEET_CH2_Q002');
const involute = engine.buildGtuQuestionSpecificSheetModel({
  examYear: 2026, examSession: 'Summer 2026', questionNumber: 'Q.1(b)',
  isOfficialGtuPyq: true, contentId: 'GTU_SUMMER_2026_Q02'
});
assert(involute && involute.sheetId === 'SHEET_CH2_Q002', 'Wrong involute sheet mapping');
assert(involute.steps.length >= 5, 'Involute sheet was not expanded into true construction steps');
assert(involute.steps.every((st) => st.elements.length > 0), 'Involute has empty object-level steps');
let mountedModel = null;
window.EGD_INTERACTIVE_SHEET_V408 = { mountExactSheetV408: (_q, model) => { mountedModel = model; } };
assert.equal(engine.openForQuestion({
  examYear: 2025, examSession: 'Winter 2025', questionNumber: 'Q.5(a)', isOfficialGtuPyq: true
}), false, 'Theory question unexpectedly mounted an Interactive Sheet');
assert.equal(engine.openForQuestion({
  examYear: 2026, examSession: 'Summer', questionNumber: 'Q.1 (b)', isOfficialGtuPyq: true,
  contentId: 'GTU_SUMMER_2026_Q02', statement: involuteRecord.text
}), true, 'Drawing question did not mount its exact Interactive Sheet');
assert(mountedModel && mountedModel.sheetId === 'SHEET_CH2_Q002' && mountedModel.steps.length === involute.steps.length,
  'Mounted sheet does not match its official question-specific model');

// Verify the five involute arc segments form one continuous curve after the corrected sweep.
const rawInvolute = pyqApi.getModel('SHEET_CH2_Q002');
const arcStep = rawInvolute.steps[2];
const curves = (arcStep?.elements || []).filter((el) => el.type === 'polyline');
assert.equal(curves.length, 5, 'Pentagon involute must contain five arc segments');
for (let i = 1; i < curves.length; i++) {
  const prev = curves[i - 1].points.at(-1), next = curves[i].points[0];
  const gap = Math.hypot(prev[0] - next[0], prev[1] - next[1]);
  assert(gap <= 0.05, `Involute arc discontinuity at segment ${i + 1}: ${gap.toFixed(3)} px`);
}

// Verify the custom-folder UI sends the audited sheet ID and fail-closed official flag.
for (const rel of [
  'website/index.html',
  'website/404.html',
  'android/app/src/main/assets/index.html',
  'android-developer/app/src/main/assets/index.html'
]) {
  const source = read(rel);
  assert(source.includes('resolveOfficialGtuPyqV430'), `Official resolver missing in ${rel}`);
  assert(source.includes('interactiveSheetId: officialPyq && officialPyq.sheetId'), `Exact sheetId not passed in ${rel}`);
  assert(source.includes('isOfficialGtuPyq: isGtuSolFolder'), `Official folder fail-closed guard missing in ${rel}`);
}

// Verify the future publisher writes official source IDs and corrected flags rather than stale dataset flags.
const publisher = read('scripts/publish-gtu-paper-solutions.mjs');
for (const field of ['interactiveSheetId', 'verifiedPyqId', 'questionType', 'requiresDrawing']) {
  assert(publisher.includes(field), `Publisher does not persist ${field}`);
}
assert(publisher.includes('resolveVerifiedPyq'), 'Publisher lacks fail-closed question mapping');

console.log('=== GTU INTERACTIVE SHEET v4.2.11 VERIFICATION ===');
console.log(`[PASS] 98/98 question and OR occurrences mapped to the four original paper sessions.`);
console.log(`[PASS] 94 unique official records: 72 drawing-required, 22 theory-only.`);
console.log(`[PASS] 72/72 exact question-specific drawing models built and expanded to ${minProgressiveSteps}–${maxProgressiveSteps} cumulative geometry steps.`);
console.log('[PASS] 72/72 drawing models have non-empty construction stages, finite geometry and valid fitted SVG viewBoxes.');
console.log('[PASS] Winter 2025 Q.5(a) remains theory-only and cannot open unrelated CAD.');
console.log(`[PASS] Summer 2026 Q.1(b) resolves to ${involute.sheetId}; all five involute arcs are continuous.`);
console.log('[PASS] Website, Student Android and Developer Android use the exact question-to-sheet mapping.');
console.log('[PASS] Future Firebase publisher writes the authoritative question/sheet metadata.');
console.log(`NOTE: Structural/geometry checks do not replace an instructor's manual dimensional review of every paper figure.`);
