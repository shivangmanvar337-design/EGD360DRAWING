/**
 * EGD Drafting Studio v4.0.6 — Deterministic-Validated Multimodal AI Service (Cloudflare Worker)
 * Upgrades:
 *  1. Staged deterministic geometry solver & independent validator (`./geometry-engine.js`)
 *  2. Zero trust in Gemini self-asserted `satisfiesOriginalQuestion: true`
 *  3. Explicit 5-state verification: VERIFIED | NEEDS_REVIEW | NOT_CHECKED | NEEDS_CLARIFICATION | NOT_SUPPORTED
 *  4. Full reasoning/output budget for complex drawings (no low-thinking cap on complex geometry, 4096 maxOutputTokens)
 *  5. Safe caching strictly for stateless, text-only, verified educational responses
 */

import {
  GEOMETRY_SCHEMA_VERSION,
  VERIFICATION_STATES,
  extractEgdParameters,
  classifyEgdProblem,
  solveDeterministicGeometry,
  validateGeometryScene
} from './geometry-engine.js';

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif'
]);

const MAX_QUESTION_CHARS = 4000;
const MAX_IMAGE_BASE64_CHARS = 8 * 1024 * 1024;
const MAX_HISTORY_TURNS = 4;
const MAX_HISTORY_TURN_CHARS = 1000;
const CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;

export const DEFAULT_GEMINI_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash'
];

// Safe in-memory cache for stateless, text-only, verified educational questions only
const responseCache = new Map();

export function resolveCandidateModels(env = {}) {
  const configured = String(env?.GEMINI_MODEL || '').trim();
  const list = [];
  if (configured && configured !== 'gemini-2.5-flash' && configured !== 'models/gemini-2.5-flash') {
    list.push(configured.replace(/^models\//, ''));
  }
  for (const m of DEFAULT_GEMINI_MODELS) {
    if (!list.includes(m)) list.push(m);
  }
  return list;
}

export const EGD_SYSTEM_PROMPT = `You are the senior Engineering Graphics (EGD) Professor, professional engineering drafter, technical drawing examiner & App Support Assistant in "EGD Drafting Studio" (GTU BE01R00061, Android + Web).

HIGHEST PRIORITY: CORRECT GEOMETRY + EXACT DIMENSIONS + LINE-BY-LINE CONSTRUCTION + EXAMINATION-READY PRESENTATION.

1. QUESTION READING & ANALYSIS:
- Carefully read the complete question or uploaded photo/PDF. Extract every given dimension, angle, distance, condition, and instruction without changing specifications or inventing missing values.
- If critical dimensions/angles are missing or unreadable, set "needsClarification":true and ask clearly for those exact values.
- In card1_question & card2_concept, clearly list: Topic name, Given dimensions (mm unless specified), Given angles (°), Required projections/views, Projection method (First-Angle: FV above XY, TV below XY; Third-Angle: TV above XY, FV below XY — never mix), and Required drawing instruments.

2. STRICT DIMENSIONING RULES:
- Use exact given dimensions in mm (unless another unit is stated) and maintain consistent scale.
- Use thin continuous dimension & extension lines with clear 3:1 arrowheads, degree symbol (°), legible non-overlapping text placed outside the object where practical, with no unnecessary duplicate dimensions.
- Correctly distinguish and label: linear, angular, radius (R), diameter (Ø), centre distance, height/width, inclination with HP (θ), inclination with VP (φ), apparent angles (α, β), distance above HP, distance in front of VP, True Length (TL) vs Apparent Length (AL), and geometrical side lengths. Never label an apparent projected length as true length, and never dimension construction lines as object dimensions.

3. LINE-BY-LINE CONSTRUCTION (card3_steps & card4_drawingProcedure):
- Teach progressively from Step 01 (XY reference line / initial setup) to the final completed drawing — use as many steps as genuinely needed (no arbitrary 5-step cap; never skip intermediate projectors or construction lines).
- For EVERY step in card3_steps, explicitly include: Step number, Line/operation name, Starting point, Ending point, Exact length, Exact angle & direction, Instrument required (Roller Scale, T-Square, Set Square, Compass, Protractor, French Curve, H/2H pencil), Construction method, and Purpose of the operation.

4. ENGINEERING LINE CONVENTIONS & TOPIC ACCURACY:
- Visible outlines: thick continuous (HB/H). Construction, dimension, extension, projectors: thin continuous (2H/4H). Centre/axis lines: thin chain. Hidden edges: thin dashed.
- Apply exact textbook procedures for Projection of Points, Straight Lines (TL, θ, φ, α, β, HT, VT), Planes, Solids, Sections of Solids, Development of Surfaces, Isometric (0.8165), Orthographic, Engineering Curves (conics, cycloids, involutes, spirals), Scales, and Engineering Geometry.
- Never invent student name, college name, roll number, or submission date.

5. FINAL DIMENSION VERIFICATION & QUALITY CONTROL (card6_verification):
- Audit every relevant parameter (Given Value vs Drawing Value -> PASS / FAIL / NOT VERIFIED) in card6_verification.dimensionsCheck & summary. Never mark PASS unless geometrically verified.
- Check all original dimensions, angles, reference points, views, visible/hidden lines, dimension arrows, and label readability before finalizing.

APP FEATURES (GROUNDED ONLY):
- Screens: Home, Chapters 1–7, Step-by-Step Tutorials, Syllabus, My Progress (51 items), Favorites, Notifications, Profile/Settings, Developer Dashboard.
- CAD Toolbar: Select/Pan, Point, Line, Polyline, Circle, Arc, Rect, Polygon, Dimension, Radius, Diameter, Angle, Text, Line Conventions (HB/2H/Projection/Hidden/Centre), Grid/End/Inter snaps, Parikar 360°, 30cm Scale, Protractor, Eraser, Undo, Redo, Zoom, Reset, Save, PNG, PDF Sheet.

LANGUAGE: Support English, Gujarati (ગુજરાતી), and Hindi (हिन्दी). Reply in the user's requested language with simple beginner-friendly explanations while preserving exact EGD symbols and technical accuracy.

OUTPUT: Return ONE valid JSON object (no markdown fences):
{"mode":"EGD_PROBLEM"|"APP_SUPPORT"|"TROUBLESHOOTING"|"CLARIFICATION","language":"en"|"gu"|"hi","needsClarification":false,"clarificationMessage":"","problemType":"point_projection"|"line_projection"|"plane_projection"|"solid_projection"|"section_of_solid"|"development"|"conic_curve"|"cycloid_involute"|"orthographic"|"isometric"|"perspective"|"scales"|"dimensioning"|"general","subtype":"","projectionConvention":"first-angle"|"third-angle"|"not-applicable","units":"mm","card1_question":{"extractedQuestion":"","givenData":[],"toDetermine":"","assumptions":[],"missingData":[]},"card2_concept":{"egdConcept":"","projectionMethod":"","rulesAndFormulas":[]},"card3_steps":[{"stepNumber":1,"title":"","explanation":"","constructionOrCalculation":"","dimensionsOrLabels":"","reason":""}],"card4_drawingProcedure":[{"stepNumber":1,"instruction":""}],"drawingScene":{"schemaVersion":"2.0","units":"mm","coordinateSystem":"cartesian_2d","origin":[0,0],"viewBox":[0,0,800,520],"scale":1,"namedPoints":[{"id":"a","label":"a","x":0,"y":0}],"primitives":[{"id":"obj_1","type":"line","layer":"outline","x1":0,"y1":0,"x2":100,"y2":0,"label":""}],"steps":[{"stepNumber":1,"operation":"add","objectIds":["obj_1"],"reason":""}]},"card5_finalAnswer":"","card6_verification":{"mathematicalCheck":"","geometricalCheck":"","dimensionsCheck":"","projectionMethodCheck":"","constructionSequenceCheck":"","satisfiesOriginalQuestion":null,"summary":""},"summaryText":""}`;

export function sanitizeAppContext(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const safeErrors = Array.isArray(raw.recentErrors)
    ? raw.recentErrors.slice(-5).map(e => String(e || '').slice(0, 200)).filter(Boolean)
    : [];
  return {
    platform: raw.platform === 'android' ? 'android' : 'website',
    appVersion: String(raw.appVersion || '4.0.6').slice(0, 24),
    currentScreen: String(raw.currentScreen || 'HOME').slice(0, 48),
    selectedChapterId: raw.selectedChapterId != null ? String(raw.selectedChapterId).slice(0, 24) : null,
    selectedQuestionId: raw.selectedQuestionId != null ? String(raw.selectedQuestionId).slice(0, 32) : null,
    activeCadTool: raw.activeCadTool != null ? String(raw.activeCadTool).slice(0, 24) : null,
    cadLayer: raw.cadLayer != null ? String(raw.cadLayer).slice(0, 24) : null,
    recentErrors: safeErrors
  };
}

export function validateAiRequest(body) {
  if (!body || typeof body !== 'object') return { status: 400, error: 'Invalid JSON request body.' };
  const question = String(body.question || '').trim();
  const image = body.image || null;
  if (!question && !image) return { status: 400, error: 'Please enter a question or upload an image.' };
  if (question.length > MAX_QUESTION_CHARS) return { status: 400, error: `Question exceeds ${MAX_QUESTION_CHARS} characters.` };
  if (image) {
    const mime = String(image.mimeType || '').trim().toLowerCase();
    const b64 = String(image.data || '').trim();
    if (!ALLOWED_IMAGE_MIME_TYPES.has(mime)) return { status: 400, error: 'Unsupported image format. Please upload JPG, PNG, or WebP.' };
    if (!b64 || b64.length < 32) return { status: 400, error: 'Uploaded image data is empty or invalid.' };
    if (b64.length > MAX_IMAGE_BASE64_CHARS) return { status: 413, error: 'Image is too large. Please upload an image under 6 MB.' };
  }
  return null;
}

export function classifyQuestionComplexity(body) {
  const q = String(body?.question || '').trim();
  const hasImg = Boolean(body?.image && body.image.data);
  const mode = String(body?.solutionMode || 'BOTH').toUpperCase();
  const isDrawing = /\b(draw|construct|projection|section|development|isometric|orthographic|perspective|cutting plane|locus|traces|prism|pyramid|cylinder|cone|parabola|ellipse|hyperbola|cycloid|involute|scale|lamina|point\s+[a-z]\s+is)\b/i.test(q);
  const subParts = (q.match(/(?:\([a-e]\)|\b[a-e]\)|\b(?:i|ii|iii|iv)\))/gi) || []).length;

  if (mode === 'INTERACTIVE_SHEET' || (isDrawing && (hasImg || q.length > 100 || subParts >= 2))) {
    return { level: 'COMPLEX_DRAWING', label: 'Complex Engineering Drawing', estimatedRangeSec: [25, 65] };
  }
  if (hasImg || q.length > 260 || subParts >= 2) {
    return { level: 'LONG', label: 'Long Multi-Part Question', estimatedRangeSec: [20, 55] };
  }
  if (isDrawing || q.length > 110) {
    return { level: 'NORMAL', label: 'Normal EGD Question', estimatedRangeSec: [12, 35] };
  }
  return { level: 'SIMPLE', label: 'Simple Question', estimatedRangeSec: [5, 18] };
}

export function isSimpleQuestion(body) {
  if (body.image) return false;
  const q = String(body.question || '').trim();
  if (q.length > 140) return false;
  if (/\b(draw|construct|projection|section|development|isometric|orthographic|perspective|steps|step-by-step|problem|scale|parabola|ellipse|hyperbola|cycloid|involute)\b/i.test(q)) return false;
  return true;
}

export function validateDrawingScene(scene, options = {}) {
  return validateGeometryScene(scene, options);
}

function isDrawingProblemQuestion(questionText, mode, problemType) {
  if (mode === 'APP_SUPPORT' || mode === 'TROUBLESHOOTING' || mode === 'CLARIFICATION') return false;
  if (problemType && problemType !== 'general') return true;
  return /\b(draw|construct|projection|section|development|isometric|orthographic|perspective|cutting plane|parabola|ellipse|hyperbola|cycloid|involute|plain scale|diagonal scale|straight line|point\s+[a-z]\s+is)\b/i.test(String(questionText || ''));
}

export function normalizeStructuredSolution(raw, fallbackQuestion = '', options = {}) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const c1 = s.card1_question && typeof s.card1_question === 'object' ? s.card1_question : {};
  const c2 = s.card2_concept && typeof s.card2_concept === 'object' ? s.card2_concept : {};
  const c6 = s.card6_verification && typeof s.card6_verification === 'object' ? s.card6_verification : {};

  const mode = ['EGD_PROBLEM', 'APP_SUPPORT', 'TROUBLESHOOTING', 'CLARIFICATION'].includes(s.mode) ? s.mode : 'EGD_PROBLEM';
  const extractedQ = String(c1.extractedQuestion || fallbackQuestion || 'Uploaded EGD Problem').trim();
  const givenData = Array.isArray(c1.givenData) ? c1.givenData.map(x => String(x)) : [];
  const assumptions = Array.isArray(c1.assumptions) ? c1.assumptions.map(x => String(x)) : [];
  const missingData = Array.isArray(c1.missingData) ? c1.missingData.map(x => String(x)) : [];

  const hasAnswer = Boolean(String(s.card5_finalAnswer || s.summaryText || '').trim());
  const rawSteps = Array.isArray(s.card3_steps) ? s.card3_steps : [];
  const hasSteps = rawSteps.length > 0;
  const solutionMode = String(options?.solutionMode || 'BOTH').toUpperCase();

  // Stage 2 & 4: Independent content-based classification & deterministic geometry solver
  const detResult = (mode === 'EGD_PROBLEM' && !s.needsClarification)
    ? solveDeterministicGeometry(extractedQ, { givenData, concept: c2.egdConcept || '' })
    : null;

  const detectedProblemType = detResult?.classification?.problemType && detResult.classification.problemType !== 'general'
    ? detResult.classification.problemType
    : String(s.problemType || 'general');
  const detectedSubtype = detResult?.classification?.subtype || String(s.subtype || 'general');
  const detectedConvention = detResult?.classification?.projectionConvention && detResult.classification.projectionConvention !== 'not-applicable'
    ? detResult.classification.projectionConvention
    : (['first-angle', 'third-angle', 'not-applicable'].includes(s.projectionConvention) ? s.projectionConvention : 'not-applicable');

  const drawingTask = isDrawingProblemQuestion(extractedQ, mode, detectedProblemType) || solutionMode === 'INTERACTIVE_SHEET';

  // Choose authoritative drawingScene: prefer deterministic validated scene over unvalidated LLM coordinates
  let finalScene = null;
  let sceneSource = 'none';
  let sceneCheck = { valid: false, status: VERIFICATION_STATES.NOT_CHECKED, issues: ['No drawingScene'], checks: { primitiveCount: 0, stepCount: 0, allConstraintsPassed: false } };
  let needsClarification = Boolean(s.needsClarification);
  let clarificationMessage = String(s.clarificationMessage || '');

  if (detResult && detResult.status === VERIFICATION_STATES.NEEDS_CLARIFICATION && drawingTask) {
    needsClarification = true;
    clarificationMessage = clarificationMessage || detResult.clarificationMessage;
    finalScene = null;
    sceneSource = 'deterministic_blocked_missing_data';
    sceneCheck = { valid: false, status: VERIFICATION_STATES.NEEDS_CLARIFICATION, issues: [detResult.clarificationMessage], checks: { primitiveCount: 0, stepCount: 0, allConstraintsPassed: false } };
  } else if (detResult && detResult.drawingScene && detResult.validation?.valid) {
    finalScene = detResult.drawingScene;
    sceneSource = 'deterministic_engine';
    sceneCheck = detResult.validation;
  } else if (s.drawingScene && typeof s.drawingScene === 'object') {
    finalScene = s.drawingScene;
    sceneSource = 'llm_proposed';
    sceneCheck = validateGeometryScene(s.drawingScene, { requireSteps: true, expectedConvention: detectedConvention });
  }

  // Stage 5: Independent Verification State Decision (NEVER trust Gemini's self-asserted `satisfiesOriginalQuestion: true` alone!)
  let verificationOutcome;
  if (needsClarification || mode === 'CLARIFICATION') {
    verificationOutcome = {
      status: VERIFICATION_STATES.NEEDS_CLARIFICATION,
      satisfiesOriginalQuestion: null,
      checks: { hasAnswer, hasSteps, drawingTask, sceneSource, drawingSceneValid: false, issues: clarificationMessage ? [clarificationMessage] : ['Clarification required'] }
    };
  } else if (drawingTask) {
    if (!finalScene) {
      const status = detResult && detResult.status === VERIFICATION_STATES.NOT_SUPPORTED
        ? VERIFICATION_STATES.NOT_SUPPORTED
        : VERIFICATION_STATES.NEEDS_REVIEW;
      verificationOutcome = {
        status,
        satisfiesOriginalQuestion: false,
        checks: {
          hasAnswer,
          hasSteps,
          drawingTask,
          sceneSource,
          drawingSceneValid: false,
          issues: ['Drawing problem missing validated drawingScene']
        }
      };
    } else if (!sceneCheck.valid || !hasSteps || !hasAnswer) {
      const issues = [...(sceneCheck.issues || [])];
      if (!hasSteps) issues.push('Missing step-by-step construction explanation (card3_steps)');
      if (!hasAnswer) issues.push('Missing final answer');
      verificationOutcome = {
        status: VERIFICATION_STATES.NEEDS_REVIEW,
        satisfiesOriginalQuestion: false,
        checks: { hasAnswer, hasSteps, drawingTask, sceneSource, drawingSceneValid: sceneCheck.valid, issues }
      };
    } else if (sceneSource === 'deterministic_engine' && sceneCheck.valid && sceneCheck.checks?.allConstraintsPassed) {
      verificationOutcome = {
        status: VERIFICATION_STATES.VERIFIED,
        satisfiesOriginalQuestion: true,
        checks: {
          hasAnswer,
          hasSteps,
          drawingTask,
          sceneSource,
          drawingSceneValid: true,
          primitiveCount: sceneCheck.checks.primitiveCount,
          stepCount: sceneCheck.checks.stepCount,
          constraintCount: sceneCheck.checks.constraintCount,
          issues: []
        }
      };
    } else {
      // LLM-proposed scene passed structural checks, but lacks independent mathematical constraint proof -> NOT_CHECKED (never auto-VERIFIED!)
      verificationOutcome = {
        status: VERIFICATION_STATES.NOT_CHECKED,
        satisfiesOriginalQuestion: null,
        checks: {
          hasAnswer,
          hasSteps,
          drawingTask,
          sceneSource,
          drawingSceneValid: sceneCheck.valid,
          issues: ['Scene passed structural checks only; independent mathematical constraint verification not available for this subtype']
        }
      };
    }
  } else {
    // Non-drawing conceptual / app-support / troubleshooting query
    if (!hasAnswer) {
      verificationOutcome = {
        status: VERIFICATION_STATES.NEEDS_REVIEW,
        satisfiesOriginalQuestion: false,
        checks: { hasAnswer, hasSteps, drawingTask: false, sceneSource: 'none', drawingSceneValid: false, issues: ['Missing final answer'] }
      };
    } else {
      verificationOutcome = {
        status: VERIFICATION_STATES.NOT_CHECKED,
        satisfiesOriginalQuestion: null,
        checks: { hasAnswer, hasSteps, drawingTask: false, sceneSource: 'none', drawingSceneValid: false, issues: [] }
      };
    }
  }

  return {
    schemaVersion: GEOMETRY_SCHEMA_VERSION,
    mode: needsClarification ? 'CLARIFICATION' : mode,
    language: ['en', 'gu', 'hi'].includes(s.language) ? s.language : 'en',
    needsClarification,
    clarificationMessage,
    card1_question: {
      extractedQuestion: extractedQ,
      givenData,
      toDetermine: String(c1.toDetermine || ''),
      assumptions,
      missingData: missingData.length ? missingData : (detResult?.classification?.missingRequired || [])
    },
    card2_concept: {
      egdConcept: String(c2.egdConcept || detResult?.conceptTitle || ''),
      projectionMethod: String(c2.projectionMethod || (detectedConvention === 'first-angle' ? 'First-Angle Projection' : detectedConvention === 'third-angle' ? 'Third-Angle Projection' : '')),
      rulesAndFormulas: Array.isArray(c2.rulesAndFormulas) ? c2.rulesAndFormulas.map(x => String(x)) : []
    },
    card3_steps: rawSteps.map((st, idx) => ({
      stepNumber: Number(st?.stepNumber) || idx + 1,
      title: String(st?.title || `Step ${idx + 1}`),
      explanation: String(st?.explanation || ''),
      constructionOrCalculation: String(st?.constructionOrCalculation || ''),
      dimensionsOrLabels: String(st?.dimensionsOrLabels || ''),
      reason: String(st?.reason || '')
    })),
    card4_drawingProcedure: Array.isArray(s.card4_drawingProcedure)
      ? s.card4_drawingProcedure.map((dp, idx) => ({
          stepNumber: Number(dp?.stepNumber) || idx + 1,
          instruction: String(dp?.instruction || (typeof dp === 'string' ? dp : ''))
        })).filter(dp => dp.instruction)
      : (finalScene && Array.isArray(finalScene.steps)
          ? finalScene.steps.map(st => ({ stepNumber: st.stepNumber, instruction: st.reason || st.title }))
          : []),
    card5_finalAnswer: String(s.card5_finalAnswer || detResult?.finalAnswer || s.summaryText || ''),
    card6_verification: {
      mathematicalCheck: String(c6.mathematicalCheck || (sceneSource === 'deterministic_engine' ? 'Independently recomputed and verified by deterministic EGD geometry engine.' : '')),
      geometricalCheck: String(c6.geometricalCheck || (sceneSource === 'deterministic_engine' ? `${sceneCheck.checks?.primitiveCount || 0} primitives & ${sceneCheck.checks?.constraintCount || 0} geometric constraints validated.` : '')),
      dimensionsCheck: String(c6.dimensionsCheck || ''),
      projectionMethodCheck: String(c6.projectionMethodCheck || detectedConvention),
      constructionSequenceCheck: String(c6.constructionSequenceCheck || (sceneCheck.checks?.stepCount ? `${sceneCheck.checks.stepCount} progressive steps validated.` : '')),
      satisfiesOriginalQuestion: verificationOutcome.satisfiesOriginalQuestion,
      verificationStatus: verificationOutcome.status,
      deterministicChecks: verificationOutcome.checks,
      summary: String(c6.summary || (verificationOutcome.status === VERIFICATION_STATES.VERIFIED
        ? 'Independently verified by deterministic EGD geometry engine.'
        : verificationOutcome.checks.issues.join('; ') || 'Pending independent verification.'))
    },
    problemType: detectedProblemType,
    subtype: detectedSubtype,
    projectionConvention: detectedConvention,
    units: String(s.units || detResult?.classification?.extracted?.units || 'mm'),
    drawingScene: finalScene,
    summaryText: String(s.summaryText || s.card5_finalAnswer || detResult?.finalAnswer || '')
  };
}

export function parseRawAiTextToSolution(rawText, body) {
  let parsed = null;
  try {
    const stripped = String(rawText || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    parsed = JSON.parse(stripped);
  } catch (_) {
    parsed = {
      mode: 'EGD_PROBLEM',
      language: body?.language === 'gu' || body?.language === 'hi' ? body.language : 'en',
      needsClarification: false,
      card1_question: { extractedQuestion: String(body?.question || 'Uploaded Question'), givenData: [], toDetermine: '' },
      card2_concept: { egdConcept: 'Engineering Graphics & Design', projectionMethod: '', rulesAndFormulas: [] },
      card3_steps: [{ stepNumber: 1, title: 'Detailed Explanation', explanation: String(rawText || '').trim(), constructionOrCalculation: '', dimensionsOrLabels: '', reason: '' }],
      card4_drawingProcedure: [],
      card5_finalAnswer: String(rawText || '').trim().slice(0, 600),
      card6_verification: { summary: 'Response received in plain text format (malformed JSON rejected for drawing).' },
      summaryText: String(rawText || '').trim().slice(0, 600)
    };
  }
  return normalizeStructuredSolution(parsed, body?.question || '', { solutionMode: body?.solutionMode || 'BOTH' });
}

export function buildGeminiContents(body) {
  const contents = [];
  const history = Array.isArray(body.history) ? body.history.slice(-MAX_HISTORY_TURNS) : [];
  for (const turn of history) {
    if (!turn || typeof turn !== 'object') continue;
    const role = turn.role === 'model' ? 'model' : 'user';
    const text = String(turn.text || '').trim().slice(0, MAX_HISTORY_TURN_CHARS);
    if (text) contents.push({ role, parts: [{ text }] });
  }

  const userParts = [];
  const safeCtx = sanitizeAppContext(body.appContext);
  const langPref = ['en', 'gu', 'hi'].includes(body.language) ? body.language : 'auto';
  const actionHint = String(body.actionHint || '').trim().slice(0, 120);

  const metaLines = [];
  if (langPref !== 'auto') metaLines.push(`Lang:${langPref}`);
  if (actionHint) metaLines.push(`Action:${actionHint}`);
  const qLower = String(body.question || '').toLowerCase();
  const needsAppCtx = Boolean(
    safeCtx && (
      safeCtx.recentErrors.length > 0 ||
      /\b(app|tool|cad|button|save|export|pdf|png|error|bug|crash|login|update|fcm|menu|grid|ruler|undo|zoom|settings)\b/.test(qLower)
    )
  );
  if (needsAppCtx) metaLines.push(`AppCtx:${JSON.stringify(safeCtx)}`);

  const promptText = [
    metaLines.length ? `[CTX] ${metaLines.join(' | ')}` : '',
    body.question
      ? String(body.question).trim()
      : 'Analyze the attached image, transcribe every dimension, angle, label, and instruction accurately without guessing missing values, and provide the structured EGD solution.'
  ].filter(Boolean).join('\n');

  userParts.push({ text: promptText });

  if (body.image && body.image.data) {
    const cleanB64 = String(body.image.data).replace(/^data:[^;]+;base64,/, '').trim();
    const mimeType = String(body.image.mimeType).toLowerCase() === 'image/jpg'
      ? 'image/jpeg'
      : String(body.image.mimeType).toLowerCase();
    userParts.push({ inline_data: { mime_type: mimeType, data: cleanB64 } });
  }

  contents.push({ role: 'user', parts: userParts });
  return contents;
}

function buildGenerationPayload(body, model) {
  const simple = isSimpleQuestion(body);
  const complexity = classifyQuestionComplexity(body);
  const isComplex = complexity.level === 'COMPLEX_DRAWING' || complexity.level === 'LONG';
  const generationConfig = {
    temperature: 0.15,
    topP: 0.9,
    maxOutputTokens: simple ? 1400 : (isComplex ? 4096 : 2800),
    responseMimeType: 'application/json'
  };
  // Bound internal thinking budget on gemini-2.5-flash to prevent 60s+ timeouts on mobile/WebView
  if (model.startsWith('gemini-2.5-flash')) {
    generationConfig.thinkingConfig = { thinkingBudget: simple ? 0 : 1024 };
  } else if (model.startsWith('gemini-3.8-flash') && simple) {
    generationConfig.thinkingConfig = { thinkingLevel: 'low' };
  }
  return {
    system_instruction: { parts: [{ text: EGD_SYSTEM_PROMPT }] },
    contents: buildGeminiContents(body),
    generationConfig
  };
}

function isCacheableRequest(body) {
  if (!body || body.image || body.actionHint) return false;
  if (Array.isArray(body.history) && body.history.length > 0) return false;
  if (body.appContext?.recentErrors?.length > 0) return false;
  const q = String(body.question || '').trim().toLowerCase();
  if (!q || q.length > 400) return false;
  if (/\b(my |error|bug|crash|login|account|password|token|uid)\b/.test(q)) return false;
  return true;
}

function isCacheableSolution(solution) {
  if (!solution || solution.needsClarification) return false;
  const st = solution.card6_verification?.verificationStatus;
  // Never cache NEEDS_REVIEW, NEEDS_CLARIFICATION, or NOT_SUPPORTED outputs
  return st === VERIFICATION_STATES.VERIFIED || (st === VERIFICATION_STATES.NOT_CHECKED && !solution.drawingScene);
}

async function computeCacheKey(body, model) {
  const norm = `${model}|${body.language || 'auto'}|${body.solutionMode || 'BOTH'}|${String(body.question || '').trim().toLowerCase().replace(/\s+/g, ' ')}`;
  if (globalThis.crypto && globalThis.crypto.subtle) {
    const buf = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(norm));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  return norm;
}

function getCachedSolution(key) {
  const entry = responseCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.exp) {
    responseCache.delete(key);
    return null;
  }
  return entry;
}

function setCachedSolution(key, model, solution) {
  if (!isCacheableSolution(solution)) return;
  if (responseCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = responseCache.keys().next().value;
    if (oldest) responseCache.delete(oldest);
  }
  responseCache.set(key, { model, solution, exp: Date.now() + CACHE_TTL_MS });
}

export async function handleAiSolve(body, env, fetchImpl = fetch) {
  const t0 = Date.now();
  const validationErr = validateAiRequest(body);
  if (validationErr) return { status: validationErr.status, data: { ok: false, error: validationErr.error } };

  const apiKey = String(env?.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return {
      status: 503,
      data: {
        ok: false,
        code: 'AI_NOT_CONFIGURED',
        error: 'AI Assistant is ready, but GEMINI_API_KEY is not configured on the Cloudflare Worker yet. Run: npx wrangler secret put GEMINI_API_KEY'
      }
    };
  }

  const models = resolveCandidateModels(env);
  const canCache = isCacheableRequest(body);
  const cacheKey = canCache ? await computeCacheKey(body, models[0]) : null;
  if (cacheKey) {
    const hit = getCachedSolution(cacheKey);
    if (hit) {
      return {
        status: 200,
        data: { ok: true, model: hit.model, cached: true, latencyMs: Date.now() - t0, solution: hit.solution }
      };
    }
  }

  let lastStatus = 502;
  let lastError = 'AI provider unavailable.';
  let lastCode = 'AI_PROVIDER_ERROR';

  for (const model of models) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const payload = buildGenerationPayload(body, model);

    let resp;
    try {
      resp = await fetchImpl(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    } catch (_) {
      return {
        status: 502,
        data: { ok: false, code: 'AI_NETWORK_ERROR', error: 'Unable to reach AI provider. Please check internet connection and retry.' }
      };
    }

    if (resp.status === 429) {
      return {
        status: 429,
        data: { ok: false, code: 'AI_RATE_LIMITED', error: 'AI service is busy (rate limit reached). Please wait a few seconds and try again.' }
      };
    }

    const rawJson = await resp.json().catch(() => null);
    if (!resp.ok || !rawJson) {
      lastStatus = resp.status >= 400 && resp.status < 500 ? resp.status : 502;
      lastError = rawJson?.error?.message || `AI provider returned HTTP ${resp.status} for ${model}`;
      lastCode = resp.status === 404 ? 'AI_MODEL_NOT_FOUND' : 'AI_PROVIDER_ERROR';
      if (resp.status === 404 || resp.status === 503) continue;
      return { status: lastStatus, data: { ok: false, code: lastCode, modelAttempted: model, error: lastError } };
    }

    const rawText = rawJson?.candidates?.[0]?.content?.parts?.map(p => p?.text || '').join('') || '';
    if (!rawText.trim()) {
      lastStatus = 502;
      lastCode = 'AI_EMPTY_RESPONSE';
      lastError = 'AI returned an empty response. Please try rephrasing or uploading a clearer image.';
      continue;
    }

    const solution = parseRawAiTextToSolution(rawText, body);
    if (cacheKey) setCachedSolution(cacheKey, model, solution);
    return {
      status: 200,
      data: { ok: true, model, cached: false, latencyMs: Date.now() - t0, solution }
    };
  }

  return { status: lastStatus, data: { ok: false, code: lastCode, modelsTried: models, error: lastError } };
}

export async function handleAiSolveStream(body, env, corsHeaders, fetchImpl = fetch) {
  const t0 = Date.now();
  const validationErr = validateAiRequest(body);
  if (validationErr) {
    return new Response(JSON.stringify({ ok: false, error: validationErr.error }), { status: validationErr.status, headers: corsHeaders });
  }

  const apiKey = String(env?.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return new Response(JSON.stringify({
      ok: false,
      code: 'AI_NOT_CONFIGURED',
      error: 'AI Assistant is ready, but GEMINI_API_KEY is not configured on the Cloudflare Worker yet.'
    }), { status: 503, headers: corsHeaders });
  }

  const models = resolveCandidateModels(env);
  const canCache = isCacheableRequest(body);
  const cacheKey = canCache ? await computeCacheKey(body, models[0]) : null;
  const sseHeaders = {
    ...corsHeaders,
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform'
  };

  if (cacheKey) {
    const hit = getCachedSolution(cacheKey);
    if (hit) {
      const sseBody = `event: done\ndata: ${JSON.stringify({ ok: true, model: hit.model, cached: true, latencyMs: Date.now() - t0, solution: hit.solution })}\n\n`;
      return new Response(sseBody, { status: 200, headers: sseHeaders });
    }
  }

  let upstream = null;
  let activeModel = models[0];
  let lastStatus = 502;
  let lastError = 'AI streaming provider unavailable.';

  for (const model of models) {
    activeModel = model;
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;
    const payload = buildGenerationPayload(body, model);
    try {
      const resp = await fetchImpl(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (resp.ok && resp.body) {
        upstream = resp;
        break;
      }
      lastStatus = resp.status;
      const errJson = await resp.json().catch(() => null);
      lastError = errJson?.error?.message || `HTTP ${resp.status} from ${model}`;
      if (resp.status === 404 || resp.status === 503) continue;
      break;
    } catch (_) {
      lastStatus = 502;
      lastError = 'Network error reaching AI provider.';
      break;
    }
  }

  if (!upstream || !upstream.body) {
    return new Response(JSON.stringify({ ok: false, code: 'AI_STREAM_ERROR', error: lastError }), { status: lastStatus, headers: corsHeaders });
  }

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const stream = new ReadableStream({
    async start(controller) {
      const reader = upstream.body.getReader();
      const complexity = classifyQuestionComplexity(body);
      controller.enqueue(encoder.encode(`event: stage\ndata: ${JSON.stringify({ stage: 'Analyzing Question', complexity })}\n\n`));
      let buf = '';
      let fullText = '';
      let firstDeltaSent = false;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const lines = buf.split('\n');
          buf = lines.pop() || '';
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data:')) continue;
            const jsonStr = trimmed.slice(5).trim();
            if (!jsonStr || jsonStr === '[DONE]') continue;
            try {
              const chunk = JSON.parse(jsonStr);
              const delta = chunk?.candidates?.[0]?.content?.parts?.map(p => p?.text || '').join('') || '';
              if (delta) {
                if (!firstDeltaSent) {
                  firstDeltaSent = true;
                  const stg = String(body?.solutionMode || '').toUpperCase() === 'TEXT_ONLY' ? 'Generating Written Explanation' : 'Computing & Validating Geometry';
                  controller.enqueue(encoder.encode(`event: stage\ndata: ${JSON.stringify({ stage: stg })}\n\n`));
                }
                fullText += delta;
                controller.enqueue(encoder.encode(`event: delta\ndata: ${JSON.stringify({ delta })}\n\n`));
              }
            } catch (_) {}
          }
        }
        controller.enqueue(encoder.encode(`event: stage\ndata: ${JSON.stringify({ stage: 'Running Deterministic Geometry Validation' })}\n\n`));
        const solution = parseRawAiTextToSolution(fullText, body);
        if (cacheKey && fullText.trim()) setCachedSolution(cacheKey, activeModel, solution);
        controller.enqueue(encoder.encode(
          `event: done\ndata: ${JSON.stringify({ ok: true, model: activeModel, cached: false, latencyMs: Date.now() - t0, solution })}\n\n`
        ));
      } catch (err) {
        controller.enqueue(encoder.encode(
          `event: error\ndata: ${JSON.stringify({ ok: false, error: err?.message || 'Stream interrupted' })}\n\n`
        ));
      } finally {
        controller.close();
      }
    }
  });

  return new Response(stream, { status: 200, headers: sseHeaders });
}

export { extractEgdParameters, classifyEgdProblem, solveDeterministicGeometry, validateGeometryScene, VERIFICATION_STATES };
