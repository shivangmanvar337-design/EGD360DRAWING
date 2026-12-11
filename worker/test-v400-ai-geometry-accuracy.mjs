/**
 * EGD Drafting Studio v4.0.0 — Strict AI Solver & Interactive Sheet Geometry Accuracy Test Suite
 * Covers:
 *   A. Parser & Content-Based Classification (7 tests)
 *   B. Backend Schema & Independent Deterministic Validator (13 tests)
 *   C. Problem-Family Golden Math & Geometry Fixtures across all 12 families (24 tests)
 *   D. Android & Website Frontend Renderer Parity + Save/Reopen Fidelity (8 tests)
 *   E. Existing Feature Preservation & Regression (5 tests)
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const __TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = process.env.GITHUB_WORKSPACE ? path.resolve(process.env.GITHUB_WORKSPACE) : path.resolve(__TEST_DIR, '..');
import vm from 'node:vm';
import {
  extractEgdParameters,
  classifyEgdProblem,
  solveDeterministicGeometry,
  validateGeometryScene,
  VERIFICATION_STATES,
  GEOMETRY_SCHEMA_VERSION
} from './src/geometry-engine.js';
import {
  normalizeStructuredSolution,
  validateDrawingScene,
  handleAiSolve
} from './src/ai-service.js';

let passed = 0;
let failed = 0;
const results = [];

async function runTest(category, id, name, fn) {
  try {
    await fn();
    passed++;
    results.push({ category, id, name, status: 'PASS' });
    console.log(`PASS [${category}-${id}] ${name}`);
  } catch (err) {
    failed++;
    results.push({ category, id, name, status: 'FAIL', error: err.message });
    console.error(`FAIL [${category}-${id}] ${name}: ${err.message}`);
  }
}

// =========================================================================
// CATEGORY A — PARSER & CONTENT-BASED CLASSIFICATION
// =========================================================================
await runTest('A', '01', 'Parser injects ZERO fabricated defaults when dimensions are absent', () => {
  const p = extractEgdParameters('Draw projection of a straight line AB.');
  assert.equal(p.TL, null);
  assert.equal(p.theta, null);
  assert.equal(p.phi, null);
  assert.equal(p.hpOffset, null);
  assert.equal(p.vpOffset, null);
  assert.equal(p.base, null);
  assert.equal(p.height, null);
});

await runTest('A', '02', 'Missing True Length triggers NEEDS_CLARIFICATION (never invents TL=70)', () => {
  const res = solveDeterministicGeometry('A straight line AB is inclined at 30° to HP and 45° to VP. End A is 15 mm above HP and 20 mm in front of VP.');
  assert.equal(res.status, VERIFICATION_STATES.NEEDS_CLARIFICATION);
  assert.equal(res.drawingScene, null);
  assert.match(res.clarificationMessage, /True Length/i);
});

await runTest('A', '03', 'Chapter ID alone NEVER routes a non-line question to line_projection', () => {
  const cls = classifyEgdProblem('Explain what is Representative Fraction in engineering drawing?', null, { chapterId: 3 });
  assert.notEqual(cls.problemType, 'line_projection');
});

await runTest('A', '04', 'Valid straight-line data classifies accurately as line_projection', () => {
  const cls = classifyEgdProblem('A straight line AB 70 mm long is inclined at 30° to HP and 45° to VP. End A is 15 mm above HP and 20 mm in front of VP.');
  assert.equal(cls.problemType, 'line_projection');
  assert.equal(cls.missingRequired.length, 0);
  assert.equal(cls.extracted.TL, 70);
  assert.equal(cls.extracted.theta, 30);
  assert.equal(cls.extracted.phi, 45);
});

await runTest('A', '05', 'Unrelated/unsupported topic returns NOT_SUPPORTED instead of generic diagram', () => {
  const res = solveDeterministicGeometry('Draw a freehand portrait of a mechanical engineer.');
  assert.equal(res.status, VERIFICATION_STATES.NOT_SUPPORTED);
  assert.equal(res.drawingScene, null);
});

await runTest('A', '06', 'Unreadable image / clarification flag propagates NEEDS_CLARIFICATION cleanly', () => {
  const sol = normalizeStructuredSolution({
    mode: 'CLARIFICATION',
    needsClarification: true,
    clarificationMessage: 'The dimension on the base circle is blurry; please confirm whether it is Ø50 mm or Ø60 mm.',
    card6_verification: { satisfiesOriginalQuestion: true }
  }, 'Uploaded blurry photo');
  assert.equal(sol.needsClarification, true);
  assert.equal(sol.card6_verification.verificationStatus, VERIFICATION_STATES.NEEDS_CLARIFICATION);
  assert.equal(sol.card6_verification.satisfiesOriginalQuestion, null);
  assert.equal(sol.drawingScene, null);
});

await runTest('A', '07', 'Original units (cm/m/km) and exact point labels (PQ) are preserved', () => {
  const p = extractEgdParameters('A straight line PQ 85 mm long is inclined at 35° to HP and 40° to VP. End P is 12 mm above HP and 18 mm in front of VP.');
  assert.equal(p.lineStartLabel, 'p');
  assert.equal(p.lineEndLabel, 'q');
  assert.equal(p.units, 'mm');
});

// =========================================================================
// CATEGORY B — BACKEND SCHEMA & INDEPENDENT VALIDATOR
// =========================================================================
await runTest('B', '08', 'Drawing problem without drawingScene can NEVER be VERIFIED', () => {
  const sol = normalizeStructuredSolution({
    mode: 'EGD_PROBLEM',
    problemType: 'unknown_drawing_subtype',
    card1_question: { extractedQuestion: 'Draw a special gear tooth profile with involute flanks.' },
    card3_steps: [{ stepNumber: 1, title: 'Step 1', explanation: 'Draw pitch circle.' }],
    card5_finalAnswer: 'Gear drawn.',
    card6_verification: { satisfiesOriginalQuestion: true }
  }, 'Draw a special gear tooth profile with involute flanks.');
  assert.notEqual(sol.card6_verification.verificationStatus, VERIFICATION_STATES.VERIFIED);
  assert.notEqual(sol.card6_verification.satisfiesOriginalQuestion, true);
});

await runTest('B', '09', 'Drawing problem with empty card3_steps can NEVER be VERIFIED', () => {
  const sol = normalizeStructuredSolution({
    mode: 'EGD_PROBLEM',
    card1_question: { extractedQuestion: 'Point P is 25 mm above HP and 40 mm in front of VP.' },
    card3_steps: [],
    card5_finalAnswer: 'Plotted p\' and p.',
    card6_verification: { satisfiesOriginalQuestion: true }
  }, 'Point P is 25 mm above HP and 40 mm in front of VP.');
  assert.equal(sol.card6_verification.verificationStatus, VERIFICATION_STATES.NEEDS_REVIEW);
  assert.equal(sol.card6_verification.satisfiesOriginalQuestion, false);
});

await runTest('B', '10', 'Gemini self-asserted true on unverified LLM scene becomes NOT_CHECKED (never VERIFIED)', () => {
  const sol = normalizeStructuredSolution({
    mode: 'EGD_PROBLEM',
    problemType: 'custom_cam',
    card1_question: { extractedQuestion: 'Draw a cam profile with 30 mm lift.' },
    card3_steps: [{ stepNumber: 1, title: 'Step 1', explanation: 'Draw base circle.' }],
    card5_finalAnswer: 'Cam profile drawn.',
    drawingScene: {
      schemaVersion: '2.0',
      viewBox: [0, 0, 800, 520],
      primitives: [{ id: 'c1', type: 'circle', layer: 'outline', cx: 200, cy: 200, r: 50 }],
      steps: [{ stepNumber: 1, operation: 'add', objectIds: ['c1'], reason: 'Base circle' }]
    },
    card6_verification: { satisfiesOriginalQuestion: true }
  }, 'Draw a cam profile with 30 mm lift.');
  assert.equal(sol.card6_verification.verificationStatus, VERIFICATION_STATES.NOT_CHECKED);
  assert.equal(sol.card6_verification.satisfiesOriginalQuestion, null);
});

await runTest('B', '11', 'Projection convention mismatch triggers NEEDS_REVIEW', () => {
  const res = validateGeometryScene({
    viewBox: [0, 0, 800, 520],
    projectionConvention: 'third-angle',
    primitives: [{ id: 'l1', type: 'line', x1: 0, y1: 0, x2: 100, y2: 0 }],
    steps: [{ stepNumber: 1, operation: 'add', objectIds: ['l1'] }]
  }, { expectedConvention: 'first-angle' });
  assert.equal(res.valid, false);
  assert.equal(res.status, VERIFICATION_STATES.NEEDS_REVIEW);
});

await runTest('B', '12', 'Impossible line angles (theta + phi > 90 deg) rejected with NEEDS_CLARIFICATION', () => {
  const res = solveDeterministicGeometry('A straight line AB 80 mm long is inclined at 60° to HP and 50° to VP. End A is 15 mm above HP and 20 mm in front of VP.');
  assert.equal(res.status, VERIFICATION_STATES.NEEDS_CLARIFICATION);
  assert.match(res.clarificationMessage, /90°/);
});

await runTest('B', '13', 'Step referencing unknown objectId triggers NEEDS_REVIEW', () => {
  const res = validateDrawingScene({
    viewBox: [0, 0, 800, 520],
    primitives: [{ id: 'l1', type: 'line', x1: 0, y1: 0, x2: 100, y2: 0 }],
    steps: [{ stepNumber: 1, operation: 'add', objectIds: ['l1', 'missing_id'] }]
  });
  assert.equal(res.valid, false);
  assert.equal(res.status, VERIFICATION_STATES.NEEDS_REVIEW);
});

await runTest('B', '14', 'Unsupported primitive type is explicitly rejected', () => {
  const res = validateDrawingScene({
    viewBox: [0, 0, 800, 520],
    primitives: [{ id: 'x1', type: 'bezier3d_unknown', x: 10, y: 20 }],
    steps: [{ stepNumber: 1, operation: 'add', objectIds: ['x1'] }]
  });
  assert.equal(res.valid, false);
  assert.ok(res.issues.some(i => /Unsupported primitive type/i.test(i)));
});

await runTest('B', '15', 'Zero-length line and non-positive circle/ellipse/arc radius rejected', () => {
  const res = validateDrawingScene({
    viewBox: [0, 0, 800, 520],
    primitives: [
      { id: 'l0', type: 'line', x1: 10, y1: 10, x2: 10, y2: 10 },
      { id: 'c0', type: 'circle', cx: 50, cy: 50, r: 0 },
      { id: 'e0', type: 'ellipse', cx: 50, cy: 50, rx: -5, ry: 10 }
    ],
    steps: [{ stepNumber: 1, operation: 'add', objectIds: ['l0', 'c0', 'e0'] }]
  });
  assert.equal(res.valid, false);
  assert.ok(res.issues.length >= 3);
});

await runTest('B', '16', 'Polygon & hatch with < 3 vertices rejected', () => {
  const res = validateDrawingScene({
    viewBox: [0, 0, 800, 520],
    primitives: [
      { id: 'pg1', type: 'polygon', points: [[0, 0], [10, 10]] },
      { id: 'ht1', type: 'hatch', points: [[0, 0], [10, 0]] }
    ],
    steps: [{ stepNumber: 1, operation: 'add', objectIds: ['pg1', 'ht1'] }]
  });
  assert.equal(res.valid, false);
  assert.ok(res.issues.length >= 2);
});

await runTest('B', '17', 'Invalid viewBox (zero/negative width) rejected', () => {
  const res = validateDrawingScene({
    viewBox: [0, 0, -800, 520],
    primitives: [{ id: 'l1', type: 'line', x1: 0, y1: 0, x2: 100, y2: 0 }],
    steps: [{ stepNumber: 1, operation: 'add', objectIds: ['l1'] }]
  });
  assert.equal(res.valid, false);
});

await runTest('B', '18', 'Step lifecycle rejects update/remove before add', () => {
  const res = validateDrawingScene({
    viewBox: [0, 0, 800, 520],
    primitives: [{ id: 'l1', type: 'line', x1: 0, y1: 0, x2: 100, y2: 0 }],
    steps: [{ stepNumber: 1, operation: 'remove', objectIds: ['l1'] }]
  });
  assert.equal(res.valid, false);
});

await runTest('B', '19', 'Step lifecycle accepts valid add -> update -> remove sequence', () => {
  const res = validateDrawingScene({
    viewBox: [0, 0, 800, 520],
    primitives: [
      { id: 'c1', type: 'line', x1: 0, y1: 0, x2: 100, y2: 0 },
      { id: 'f1', type: 'line', x1: 0, y1: 0, x2: 100, y2: 50 }
    ],
    steps: [
      { stepNumber: 1, operation: 'add', objectIds: ['c1'] },
      { stepNumber: 2, operation: 'update', objectIds: ['c1'] },
      { stepNumber: 3, operation: 'add', objectIds: ['f1'] },
      { stepNumber: 4, operation: 'remove', objectIds: ['c1'] }
    ]
  });
  assert.equal(res.valid, true);
  assert.equal(res.checks.finalActiveObjectCount, 1);
});

await runTest('B', '20', 'Failed geometric constraint marks scene NEEDS_REVIEW', () => {
  const res = validateDrawingScene({
    viewBox: [0, 0, 800, 520],
    primitives: [{ id: 'l1', type: 'line', x1: 0, y1: 0, x2: 100, y2: 0 }],
    steps: [{ stepNumber: 1, operation: 'add', objectIds: ['l1'] }],
    constraints: [{ name: 'true_length', expected: 70, actual: 55, tolerance: 0.5, passed: false }]
  });
  assert.equal(res.valid, false);
  assert.equal(res.status, VERIFICATION_STATES.NEEDS_REVIEW);
});

// =========================================================================
// CATEGORY C — GOLDEN MATH & GEOMETRY FIXTURES (ALL 12 PROBLEM FAMILIES)
// =========================================================================
await runTest('C', '01', 'Scales: Plain Scale RF 1:4 up to 5 dm (LOS = 125 mm, show 3.7 dm)', () => {
  const r = solveDeterministicGeometry('Construct a plain scale of R.F. = 1:4 to measure up to 5 dm and show 3.7 dm.');
  assert.equal(r.status, VERIFICATION_STATES.VERIFIED);
  assert.equal(r.drawingScene.calculations.losMm, 125);
  assert.equal(r.drawingScene.calculations.showReading, 3.7);
});

await runTest('C', '02', 'Scales: Plain Scale 50 mm = 250 km up to 600 km (LOS = 120 mm)', () => {
  const r = solveDeterministicGeometry('Construct a plain scale where 50 mm represents 250 km to measure up to 600 km and show 530 km.');
  assert.equal(r.status, VERIFICATION_STATES.VERIFIED);
  assert.equal(r.drawingScene.calculations.losMm, 120);
});

await runTest('C', '03', 'Scales: Diagonal Scale 14 cm = 20 km up to 25 km (LOS = 175 mm)', () => {
  const r = solveDeterministicGeometry('Construct a diagonal scale where 14 cm represents 20 km to measure up to 25 km and show 17.6 km.');
  assert.equal(r.status, VERIFICATION_STATES.VERIFIED);
  assert.equal(r.drawingScene.calculations.losMm, 175);
});

await runTest('C', '04', 'Conics: Ellipse Major 120 mm, Minor 80 mm (c = 44.72 mm, e = 0.75)', () => {
  const r = solveDeterministicGeometry('Draw an ellipse with major axis 120 mm and minor axis 80 mm by concentric circles method.');
  assert.equal(r.status, VERIFICATION_STATES.VERIFIED);
  assert.equal(r.drawingScene.calculations.focalDistance, 44.72);
  assert.ok(r.drawingScene.primitives.some(p => p.type === 'ellipse'));
});

await runTest('C', '05', 'Conics: Parabola Base 100 mm, Height 60 mm', () => {
  const r = solveDeterministicGeometry('Construct a parabola of base 100 mm and height 60 mm by tangent method.');
  assert.equal(r.status, VERIFICATION_STATES.VERIFIED);
  assert.equal(r.drawingScene.calculations.base, 100);
  assert.equal(r.drawingScene.calculations.height, 60);
  assert.ok(r.drawingScene.primitives.some(p => p.type === 'curve'));
});

await runTest('C', '06', 'Conics: Hyperbola Focus-Directrix 60 mm, Eccentricity 3/2 (VD=24, VF=36)', () => {
  const r = solveDeterministicGeometry('Draw a hyperbola when focus is 60 mm from directrix and eccentricity is 3/2.');
  assert.equal(r.status, VERIFICATION_STATES.VERIFIED);
  assert.equal(r.drawingScene.calculations.vertexFromDirectrix, 24);
  assert.equal(r.drawingScene.calculations.vertexFromFocus, 36);
});

await runTest('C', '07', 'Curves: Cycloid rolling circle diameter 50 mm (span πD = 157.08 mm)', () => {
  const r = solveDeterministicGeometry('Draw a cycloid for a rolling circle of diameter 50 mm.');
  assert.equal(r.status, VERIFICATION_STATES.VERIFIED);
  assert.equal(r.drawingScene.calculations.circumference, 157.08);
});

await runTest('C', '08', 'Curves: Involute of circle diameter 40 mm (circumference = 125.66 mm)', () => {
  const r = solveDeterministicGeometry('Draw the involute of a circle of diameter 40 mm.');
  assert.equal(r.status, VERIFICATION_STATES.VERIFIED);
  assert.equal(r.drawingScene.calculations.circumference, 125.66);
});

await runTest('C', '09', 'Points: First Quadrant (25 mm above HP, 40 mm in front of VP)', () => {
  const r = solveDeterministicGeometry('Point P is 25 mm above HP and 40 mm in front of VP. Draw projections using first-angle projection.');
  assert.equal(r.status, VERIFICATION_STATES.VERIFIED);
  assert.equal(r.drawingScene.calculations.quadrant, 'First Quadrant');
  const fv = r.drawingScene.namedPoints.find(p => p.id === 'fv');
  const tv = r.drawingScene.namedPoints.find(p => p.id === 'tv');
  assert.ok(fv.y < 260 && tv.y > 260);
});

await runTest('C', '10', 'Points: Third Quadrant in Third-Angle Projection', () => {
  const r = solveDeterministicGeometry('Point Q is 20 mm below HP and 35 mm behind VP. Draw projections using third-angle projection.');
  assert.equal(r.status, VERIFICATION_STATES.VERIFIED);
  assert.equal(r.drawingScene.calculations.quadrant, 'Third Quadrant');
  const fv = r.drawingScene.namedPoints.find(p => p.id === 'fv');
  const tv = r.drawingScene.namedPoints.find(p => p.id === 'tv');
  assert.ok(tv.y < 260 && fv.y > 260);
});

await runTest('C', '11', 'Lines: TL=70, θ=30°, φ=45° -> exact PL=60.62, EL=49.50, D=35.00', () => {
  const r = solveDeterministicGeometry('A straight line AB 70 mm long is inclined at 30° to HP and 45° to VP. End A is 15 mm above HP and 20 mm in front of VP.');
  assert.equal(r.status, VERIFICATION_STATES.VERIFIED);
  assert.equal(r.drawingScene.calculations.planLength, 60.62);
  assert.equal(r.drawingScene.calculations.elevationLength, 49.5);
  assert.equal(r.drawingScene.calculations.endProjectorDistance, 35);
  assert.ok(r.drawingScene.primitives.some(p => p.type === 'arc'));
});

await runTest('C', '12', 'Lines: TL=80, θ=45°, φ=30° -> exact PL=56.57, EL=69.28, D=40.00', () => {
  const r = solveDeterministicGeometry('A straight line PQ 80 mm long is inclined at 45° to HP and 30° to VP. End P is 10 mm above HP and 15 mm in front of VP.');
  assert.equal(r.status, VERIFICATION_STATES.VERIFIED);
  assert.equal(r.drawingScene.calculations.planLength, 56.57);
  assert.equal(r.drawingScene.calculations.elevationLength, 69.28);
  assert.equal(r.drawingScene.calculations.endProjectorDistance, 40);
});

await runTest('C', '13', 'Lines: TL=100, θ=30°, φ=30° -> exact D = 100*sqrt(0.5) = 70.71', () => {
  const r = solveDeterministicGeometry('A straight line CD 100 mm long is inclined at 30° to HP and 30° to VP. End C is 20 mm above HP and 25 mm in front of VP.');
  assert.equal(r.status, VERIFICATION_STATES.VERIFIED);
  assert.equal(r.drawingScene.calculations.endProjectorDistance, 70.71);
});

await runTest('C', '14', 'Planes: Hexagonal Plane side 30 mm inclined at 45° to HP', () => {
  const r = solveDeterministicGeometry('A regular hexagonal plane of side 30 mm is inclined at 45° to HP.');
  assert.equal(r.status, VERIFICATION_STATES.VERIFIED);
  assert.equal(r.drawingScene.subtype, 'hexagon');
  assert.equal(r.drawingScene.calculations.theta, 45);
});

await runTest('C', '15', 'Planes: Circular lamina Ø60 mm inclined at 60° to HP', () => {
  const r = solveDeterministicGeometry('A circular plane lamina of diameter 60 mm is inclined at 60° to HP.');
  assert.equal(r.status, VERIFICATION_STATES.VERIFIED);
  assert.equal(r.drawingScene.subtype, 'circle');
});

await runTest('C', '16', 'Solids: Cone Ø60 mm, axis height 80 mm', () => {
  const r = solveDeterministicGeometry('Draw projections of a cone of base diameter 60 mm and axis height 80 mm resting on HP.');
  assert.equal(r.status, VERIFICATION_STATES.VERIFIED);
  assert.equal(r.drawingScene.calculations.height, 80);
});

await runTest('C', '17', 'Solids: Hexagonal Prism base side 30 mm, axis height 70 mm', () => {
  const r = solveDeterministicGeometry('Draw projections of a hexagonal prism of base side 30 mm and axis height 70 mm.');
  assert.equal(r.status, VERIFICATION_STATES.VERIFIED);
  assert.equal(r.drawingScene.calculations.baseDim, 30);
});

await runTest('C', '18', 'Sections of Solids: Cone Ø75 mm, height 80 mm cut by 45° plane 45 mm above base (includes hatch + true shape ellipse)', () => {
  const r = solveDeterministicGeometry('A cone of base diameter 75 mm and height 80 mm is cut by a cutting plane inclined at 45° to HP passing 45 mm above the base. Draw sectional top view and true shape of section.');
  assert.equal(r.status, VERIFICATION_STATES.VERIFIED);
  assert.ok(r.drawingScene.primitives.some(p => p.type === 'hatch'));
  assert.ok(r.drawingScene.primitives.some(p => p.type === 'ellipse'));
});

await runTest('C', '19', 'Development: Cone Ø60 mm, height 80 mm -> exact slant L=85.44 mm, sector θ=126.40°', () => {
  const r = solveDeterministicGeometry('Draw the development of lateral surface of a cone of base diameter 60 mm and axis height 80 mm.');
  assert.equal(r.status, VERIFICATION_STATES.VERIFIED);
  assert.equal(r.drawingScene.calculations.slantLength, 85.44);
  assert.equal(r.drawingScene.calculations.sectorAngleDeg, 126.4);
  assert.ok(r.drawingScene.primitives.some(p => p.type === 'arc'));
});

await runTest('C', '20', 'Development: Cylinder Ø50 mm, height 70 mm -> exact stretch-out πD = 157.08 mm', () => {
  const r = solveDeterministicGeometry('Draw the development of lateral surface of a cylinder of base diameter 50 mm and height 70 mm.');
  assert.equal(r.status, VERIFICATION_STATES.VERIFIED);
  assert.equal(r.drawingScene.calculations.stretchOut, 157.08);
});

await runTest('C', '21', 'Orthographic: First-Angle 90x70x95 mm places FV above XY', () => {
  const r = solveDeterministicGeometry('Draw first-angle orthographic projection (FV, TV, LHSV) of a bracket 90 x 70 x 95 mm.');
  assert.equal(r.status, VERIFICATION_STATES.VERIFIED);
  assert.equal(r.drawingScene.projectionConvention, 'first-angle');
});

await runTest('C', '22', 'Orthographic: Third-Angle 100x60x70 mm places FV below XY', () => {
  const r = solveDeterministicGeometry('Draw third-angle orthographic projection (FV, TV, RHSV) of a block 100 x 60 x 70 mm.');
  assert.equal(r.status, VERIFICATION_STATES.VERIFIED);
  assert.equal(r.drawingScene.projectionConvention, 'third-angle');
});

await runTest('C', '23', 'Isometric View vs Isometric Projection distinguishes true scale (1.0) vs foreshortened (0.8165)', () => {
  const v = solveDeterministicGeometry('Draw the isometric view of a block 60 x 40 x 50 mm.');
  const p = solveDeterministicGeometry('Draw the isometric projection of a block 60 x 40 x 50 mm.');
  assert.equal(v.status, VERIFICATION_STATES.VERIFIED);
  assert.equal(p.status, VERIFICATION_STATES.VERIFIED);
  assert.equal(v.drawingScene.calculations.effL, 60);
  assert.equal(p.drawingScene.calculations.effL, 48.99);
});

await runTest('C', '24', 'Perspective & Dimensioning families construct verified scenes', () => {
  const per = solveDeterministicGeometry('Draw one-point perspective projection of a prism of base 60 mm and height 50 mm with horizon line 70 mm above ground.');
  const dim = solveDeterministicGeometry('Demonstrate aligned dimensioning as per BIS SP 46 on a plate 100 x 60 mm.');
  assert.equal(per.status, VERIFICATION_STATES.VERIFIED);
  assert.equal(dim.status, VERIFICATION_STATES.VERIFIED);
});

// =========================================================================
// CATEGORY D — ANDROID & WEBSITE FRONTEND RENDERER PARITY & SAVE/REOPEN
// =========================================================================
function extractFrontendBridge(htmlPath) {
  const html = fs.readFileSync(htmlPath, 'utf-8');
  const start = html.indexOf('const ALLOWED_SCENE_PRIMITIVES = new Set([');
  const end = html.indexOf('// 1. Register AI Solved Questions into EXISTING getQuestionById()');
  assert.ok(start > 0 && end > start, `Bridge not found in ${htmlPath}`);
  const snippet = html.slice(start, end);
  const sandbox = {
    window: { STATE: { selectedChapterId: 3 } },
    AI_FOLDER_NAME: 'AI Solved Questions',
    inferChapterIdFromSolution: () => 3
  };
  vm.createContext(sandbox);
  vm.runInContext(
    `${snippet}\nthis.__exports = { parseEgdParamsFromText, buildGenericMultiStepStudioModel, mapTypedScenePrimitiveToStudioEl, buildTypedDrawingSceneStudioModel, buildExistingWorkspaceQuestionFromAi };`,
    sandbox
  );
  return sandbox.__exports;
}

const androidHtmlPath = path.join(REPO_ROOT, 'android', 'app', 'src', 'main', 'assets', 'index.html');
const websiteHtmlPath = path.join(REPO_ROOT, 'website', 'index.html');
const andBridge = extractFrontendBridge(androidHtmlPath);
const webBridge = extractFrontendBridge(websiteHtmlPath);

await runTest('D', '01', 'Frontend parseEgdParamsFromText returns null (ZERO fabricated defaults) on Android & Website', () => {
  const pa = andBridge.parseEgdParamsFromText('Draw projection of a line.');
  const pw = webBridge.parseEgdParamsFromText('Draw projection of a line.');
  assert.equal(pa.TL, null);
  assert.equal(pa.theta, null);
  assert.equal(pa.phi, null);
  assert.equal(JSON.stringify(pa), JSON.stringify(pw));
});

await runTest('D', '02', 'buildGenericMultiStepStudioModel is retired (returns null) on Android & Website', () => {
  assert.equal(andBridge.buildGenericMultiStepStudioModel(), null);
  assert.equal(webBridge.buildGenericMultiStepStudioModel(), null);
});

await runTest('D', '03', 'All 11 primitive types (point, line, polyline, polygon, circle, arc, ellipse, curve, dimension, text, hatch) map without dropping', () => {
  const allPrims = [
    { id: 'p1', type: 'point', layer: 'outline', x: 10, y: 20 },
    { id: 'l1', type: 'line', layer: 'hidden', x1: 0, y1: 0, x2: 100, y2: 0 },
    { id: 'pl1', type: 'polyline', layer: 'construction', points: [[0, 0], [50, 50], [100, 0]] },
    { id: 'pg1', type: 'polygon', layer: 'outline', points: [[0, 0], [50, 0], [50, 50]] },
    { id: 'c1', type: 'circle', layer: 'centre', cx: 50, cy: 50, r: 25 },
    { id: 'a1', type: 'arc', layer: 'outline', cx: 50, cy: 50, r: 30, startAngle: 0, endAngle: 120, sweepFlag: 1 },
    { id: 'e1', type: 'ellipse', layer: 'outline', cx: 100, cy: 100, rx: 40, ry: 20, rotation: 30 },
    { id: 'cv1', type: 'curve', layer: 'outline', points: [[0, 0], [20, 40], [40, 0]] },
    { id: 'd1', type: 'dimension', layer: 'dimension', x1: 0, y1: 60, x2: 100, y2: 60, text: '100 mm' },
    { id: 't1', type: 'text', layer: 'annotation', x: 10, y: 10, text: 'FV' },
    { id: 'h1', type: 'hatch', layer: 'hatch', points: [[0, 0], [40, 0], [40, 40], [0, 40]], angle: 45, spacing: 6 }
  ];
  const sol = {
    drawingScene: {
      schemaVersion: '2.0',
      viewBox: [0, 0, 800, 520],
      primitives: allPrims,
      steps: [{ stepNumber: 1, operation: 'add', objectIds: allPrims.map(p => p.id), reason: 'All 11 primitives' }]
    },
    card6_verification: { verificationStatus: 'VERIFIED' }
  };
  const mAnd = andBridge.buildTypedDrawingSceneStudioModel(5, 'All primitives', sol, []);
  const mWeb = webBridge.buildTypedDrawingSceneStudioModel(5, 'All primitives', sol, []);
  assert.equal(mAnd.steps[0].elements.length, 11);
  assert.equal(mAnd.viewBox.width, 800);
  assert.equal(mAnd.steps[0].elements.find(e => e.id === 'l1').strokeDasharray, '6,4');
  assert.equal(mAnd.steps[0].elements.find(e => e.id === 'c1').strokeDasharray, '12,3,2,3');
  assert.equal(mAnd.steps[0].elements.find(e => e.id === 'e1').rotation, 30);
  assert.equal(JSON.stringify(mAnd), JSON.stringify(mWeb));
});

await runTest('D', '04', 'Unsupported primitive triggers explicit rejection (never silently dropped)', () => {
  const sol = {
    drawingScene: {
      viewBox: [0, 0, 800, 520],
      primitives: [{ id: 'bad1', type: 'mesh_3d', vertices: [] }],
      steps: [{ stepNumber: 1, operation: 'add', objectIds: ['bad1'] }]
    }
  };
  const mAnd = andBridge.buildTypedDrawingSceneStudioModel(5, 'Bad prim', sol, []);
  assert.equal(mAnd.rejected, true);
  assert.match(mAnd.error, /Unsupported primitive type/i);
});

await runTest('D', '05', 'Android & Website produce byte-identical studio models for deterministic cone section scene', () => {
  const det = solveDeterministicGeometry('A cone of base diameter 75 mm and height 80 mm is cut by a cutting plane inclined at 45° to HP passing 45 mm above the base. Draw sectional top view and true shape of section.');
  const sol = {
    problemType: det.classification.problemType,
    drawingScene: det.drawingScene,
    card2_concept: { egdConcept: det.conceptTitle, projectionMethod: 'First-Angle Projection' },
    card5_finalAnswer: det.finalAnswer,
    card6_verification: { verificationStatus: det.status }
  };
  const qAnd = andBridge.buildExistingWorkspaceQuestionFromAi(sol, 'Cone section');
  const qWeb = webBridge.buildExistingWorkspaceQuestionFromAi(sol, 'Cone section');
  assert.equal(qAnd.drawingBlockedReason, '');
  assert.equal(JSON.stringify(qAnd.customStudioModel), JSON.stringify(qWeb.customStudioModel));
});

await runTest('D', '06', 'Step add / update / remove operations are preserved in studio model', () => {
  const sol = {
    drawingScene: {
      viewBox: [0, 0, 800, 520],
      primitives: [
        { id: 'l1', type: 'line', layer: 'construction', x1: 0, y1: 0, x2: 100, y2: 0 },
        { id: 'l2', type: 'line', layer: 'outline', x1: 0, y1: 0, x2: 100, y2: 50 }
      ],
      steps: [
        { stepNumber: 1, operation: 'add', objectIds: ['l1'], reason: 'Add construction' },
        { stepNumber: 2, operation: 'update', objectIds: ['l1'], reason: 'Update line' },
        { stepNumber: 3, operation: 'add', objectIds: ['l2'], reason: 'Add final' },
        { stepNumber: 4, operation: 'remove', objectIds: ['l1'], reason: 'Remove temp construction' }
      ]
    }
  };
  const m = andBridge.buildTypedDrawingSceneStudioModel(3, 'Ops test', sol, []);
  assert.equal(m.steps.length, 4);
  assert.equal(m.steps[1].updatedElements.length, 1);
  assert.equal(JSON.stringify(m.steps[3].removedIds), JSON.stringify(['l1']));
});

await runTest('D', '07', 'Chapter 3 question without line dimensions is blocked instead of routed to line_projection with defaults', () => {
  const q = andBridge.buildExistingWorkspaceQuestionFromAi({
    problemType: 'general',
    card1_question: { extractedQuestion: 'Draw line AB.' },
    card6_verification: { verificationStatus: 'NEEDS_CLARIFICATION' },
    needsClarification: true,
    clarificationMessage: 'Missing TL, theta, phi'
  }, 'Draw line AB.');
  assert.equal(q.algoType, '');
  assert.equal(q.customStudioModel, null);
  assert.ok(q.drawingBlockedReason.length > 0);
});

await runTest('D', '08', 'Save & Reopen JSON round-trip preserves exact geometry model without re-calling Gemini', () => {
  const det = solveDeterministicGeometry('A straight line AB 70 mm long is inclined at 30° to HP and 45° to VP. End A is 15 mm above HP and 20 mm in front of VP.');
  const q = andBridge.buildExistingWorkspaceQuestionFromAi({
    problemType: 'line_projection',
    drawingScene: det.drawingScene,
    card5_finalAnswer: det.finalAnswer,
    card6_verification: { verificationStatus: det.status }
  }, 'Line AB');
  const reopened = JSON.parse(JSON.stringify(q));
  assert.equal(JSON.stringify(reopened.customStudioModel), JSON.stringify(q.customStudioModel));
  assert.equal(reopened.schemaVersion, GEOMETRY_SCHEMA_VERSION);
});

// =========================================================================
// CATEGORY E — EXISTING FEATURE REGRESSION & PRESERVATION
// =========================================================================
await runTest('E', '01', 'Android build.gradle preserves com.egd360.app, versionName 4.0.12, versionCode 412, fail-closed signing', () => {
  const gradle = fs.readFileSync(path.join(REPO_ROOT, 'android', 'app', 'build.gradle'), 'utf-8');
  assert.match(gradle, /applicationId\s+"com\.egd360\.app"/);
  assert.match(gradle, /versionCode\s+412/);
  assert.match(gradle, /versionName\s+"4\.0\.12"/);
  assert.match(gradle, /GradleException/);
});

await runTest('E', '02', 'Developer UID window.STATE exposure remains intact in Android & Website', () => {
  const andHtml = fs.readFileSync(androidHtmlPath, 'utf-8');
  const webHtml = fs.readFileSync(websiteHtmlPath, 'utf-8');
  assert.ok(andHtml.includes('var STATE = window.STATE = {'));
  assert.ok(webHtml.includes('var STATE = window.STATE = {'));
  assert.ok(andHtml.includes('wndMxxj8LmOGBYkJX7gklU9J9ty1'));
  assert.ok(webHtml.includes('wndMxxj8LmOGBYkJX7gklU9J9ty1'));
});

await runTest('E', '03', 'EGDSheetStudio preserves all CAD tools & SVG hatch/arc/ellipse/point renderer in Android & Website', () => {
  const andHtml = fs.readFileSync(androidHtmlPath, 'utf-8');
  const webHtml = fs.readFileSync(websiteHtmlPath, 'utf-8');
  for (const h of [andHtml, webHtml]) {
    assert.ok(h.includes("if (data.type === 'hatch')"));
    assert.ok(h.includes("if (data.type === 'point')"));
    assert.ok(h.includes('removedIds'));
    assert.ok(h.includes('updatedElements'));
    assert.ok(h.includes('EGDSheetStudio.exportSvg()'));
  }
});

await runTest('E', '04', 'All 50 existing EGD_DATA Question Bank items remain intact', () => {
  const andHtml = fs.readFileSync(androidHtmlPath, 'utf-8');
  const m = andHtml.match(/const EGD_DATA\s*=\s*(\{.*\});/);
  assert.ok(m, 'EGD_DATA found');
  const data = JSON.parse(m[1]);
  assert.equal(data.chapters.length, 7);
  assert.equal(data.questions.length, 51);
});

await runTest('E', '05', 'End-to-end mocked handleAiSolve produces VERIFIED deterministic scene for valid line problem', async () => {
  const fakeFetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      candidates: [{
        content: {
          parts: [{
            text: JSON.stringify({
              mode: 'EGD_PROBLEM',
              language: 'en',
              needsClarification: false,
              card1_question: { extractedQuestion: 'A straight line AB 70 mm long is inclined at 30° to HP and 45° to VP. End A is 15 mm above HP and 20 mm in front of VP.', givenData: ['TL=70 mm', 'θ=30°', 'φ=45°', 'aH=15 mm', 'aV=20 mm'] },
              card3_steps: [{ stepNumber: 1, title: 'Draw XY', explanation: 'Draw XY reference line.' }],
              card5_finalAnswer: 'PL=60.62 mm, EL=49.50 mm, D=35.00 mm.',
              card6_verification: { satisfiesOriginalQuestion: true }
            })
          }]
        }
      }]
    })
  });
  const res = await handleAiSolve(
    { question: 'A straight line AB 70 mm long is inclined at 30° to HP and 45° to VP. End A is 15 mm above HP and 20 mm in front of VP.' },
    { GEMINI_API_KEY: 'test-only-key' },
    fakeFetch
  );
  assert.equal(res.status, 200);
  assert.equal(res.data.solution.card6_verification.verificationStatus, VERIFICATION_STATES.VERIFIED);
  assert.equal(res.data.solution.drawingScene.calculations.planLength, 60.62);
  assert.equal(res.data.solution.drawingScene.calculations.endProjectorDistance, 35);
});

console.log(`\nAI_GEOMETRY_ACCURACY_SUMMARY: ${passed}/${passed + failed} PASSED, ${failed} FAILED`);
if (failed > 0) process.exit(1);
