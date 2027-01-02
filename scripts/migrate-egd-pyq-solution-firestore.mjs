#!/usr/bin/env node
/**
 * Idempotent migration script: GTU STUDY SEM 1 — EGD PYQ SOLUTION restructure (BE01000061)
 *
 * Modes:
 *   node scripts/migrate-egd-pyq-solution-firestore.mjs             (default: --dry-run)
 *   node scripts/migrate-egd-pyq-solution-firestore.mjs --dry-run
 *   node scripts/migrate-egd-pyq-solution-firestore.mjs --apply
 *   node scripts/migrate-egd-pyq-solution-firestore.mjs --rollback <backup.json>
 *
 * Guarantees:
 * - Official GTU subject code: BE01000061 (verified on official syllabus PDF; legacy alias BE01R00061 kept in legacyAltCodes).
 * - Uses deterministic IDs (`egd_pyq_solution_root`, `egd_pyq_sol_ch1..ch7`, `egd_pyq_sol_ch{c}_{session_slug}`, and each PYQ's `questionId`).
 * - Creates ONLY the 25 non-empty chapter x exam session subfolders (zero empty folders; Ch 7 has ONLY WINTER 2025).
 * - NEVER deletes legacy Firestore documents, RTDB nodes, PDFs, answers, diagrams, student progress, or favourites.
 * - NEVER modifies other subjects (PPS, PHYSICS, IPDC, BEE, MATHS) or EGD Sheet/Assignment questions.
 * - Marks legacy duplicate listing flag `legacyPyqListingHidden: true` on `egd_pyq_solution_root` (additive, reversible).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const PROJECT_ID = 'gen-lang-client-0312185195';
const DATABASE_ID = 'ai-studio-android-egd360st-3c2027a5-3bd1-4a49-b5fa-4321c759f4f9';
const RTDB_URL = 'https://gen-lang-client-0312185195-default-rtdb.firebaseio.com';
const FS_BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents`;
const OFFICIAL_COURSE_CODE = 'BE01000061';
const LEGACY_ALT_CODES = ['BE01R00061'];

const args = process.argv.slice(2);
const mode = args.includes('--apply')
  ? 'apply'
  : (args.includes('--rollback') ? 'rollback' : 'dry-run');
const rollbackIdx = args.indexOf('--rollback');
const rollbackFile = rollbackIdx >= 0 ? args[rollbackIdx + 1] : '';

function slugSession(s) {
  return String(s || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

function loadPyqBankAndEngine() {
  const ctx = { window: null, globalThis: null, console, Math, Date, JSON, Object, Array, String, Number, Boolean, RegExp, Set, Map, Infinity, isNaN };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  const bankCode = fs.readFileSync(path.join(REPO_ROOT, 'website/BE01000061_pyq_question_bank_v520.js'), 'utf8');
  const engCode = fs.readFileSync(path.join(REPO_ROOT, 'website/egd_pyq_step_engine_v521.js'), 'utf8');
  vm.runInContext(bankCode, ctx, { filename: 'BE01000061_pyq_question_bank_v520.js' });
  vm.runInContext(engCode, ctx, { filename: 'egd_pyq_step_engine_v521.js' });
  const legacyRaw = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'backups/egd_pyq_legacy_backup_94.json'), 'utf8'));
  const legacyById = new Map((legacyRaw.records || []).map((r) => [String(r.id), r]));
  return { bank: ctx.EGD_PYQ_ONLY_V520, engine: ctx.EGD_PYQ_STEP_ENGINE_V521, legacyById };
}

function buildMigrationPlan() {
  const { bank, engine, legacyById } = loadPyqBankAndEngine();
  const questions = bank.questions || [];
  const now = new Date().toISOString();

  const folders = [
    {
      folderId: 'egd_pyq_solution_root',
      parentFolderId: 'egd_chapter_wise_root',
      subjectId: 'egd',
      courseCode: OFFICIAL_COURSE_CODE,
      legacyAltCodes: LEGACY_ALT_CODES,
      name: 'PYQ SOLUTION',
      folderType: 'PYQ_SOLUTION_ROOT',
      sourcePdf: 'pyq/BE01000061_Professional_Chapter_Wise_PYQ.pdf',
      totalQuestions: questions.length,
      chapterCount: 7,
      legacyPyqListingHidden: true,
      sortOrder: 1,
      updatedAt: now
    }
  ];

  const chMap = new Map();
  for (const q of questions) {
    const ch = Number(q.chapterId);
    if (!chMap.has(ch)) chMap.set(ch, { chapterId: ch, title: q.chapterTitle, sessions: new Map(), count: 0 });
    const rec = chMap.get(ch);
    rec.count++;
    const sKey = slugSession(q.sourcePaper);
    if (!rec.sessions.has(sKey)) rec.sessions.set(sKey, { key: sKey, label: String(q.sourcePaper).trim().toUpperCase(), count: 0 });
    rec.sessions.get(sKey).count++;
  }

  for (const ch of [...chMap.keys()].sort((a, b) => a - b)) {
    const rec = chMap.get(ch);
    const chFolderId = `egd_pyq_sol_ch${ch}`;
    folders.push({
      folderId: chFolderId,
      parentFolderId: 'egd_pyq_solution_root',
      subjectId: 'egd',
      courseCode: OFFICIAL_COURSE_CODE,
      legacyAltCodes: LEGACY_ALT_CODES,
      chapterId: ch,
      name: `CHAPTER ${ch} — ${rec.title}`,
      folderType: 'PYQ_SOLUTION_CHAPTER',
      totalQuestions: rec.count,
      examSessionCount: rec.sessions.size,
      sortOrder: ch,
      updatedAt: now
    });
    const order = ['winter_2024', 'summer_2025', 'winter_2025', 'summer_2026'];
    const sortedSessions = [...rec.sessions.values()].sort((a, b) => {
      const ia = order.indexOf(a.key);
      const ib = order.indexOf(b.key);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
    sortedSessions.forEach((s, idx) => {
      folders.push({
        folderId: `egd_pyq_sol_ch${ch}_${s.key}`,
        parentFolderId: chFolderId,
        subjectId: 'egd',
        courseCode: OFFICIAL_COURSE_CODE,
        legacyAltCodes: LEGACY_ALT_CODES,
        chapterId: ch,
        examSession: s.label,
        name: s.label,
        folderType: 'PYQ_SOLUTION_EXAM_SESSION',
        totalQuestions: s.count,
        sortOrder: idx + 1,
        updatedAt: now
      });
    });
  }

  const pyqItems = questions.map((q) => {
    const ch = Number(q.chapterId);
    const sKey = slugSession(q.sourcePaper);
    const legacy = legacyById.get(String(q.legacyQuestionId || '')) || null;
    const hasLegacyAnswer = Boolean(legacy?.ans?.steps?.length);
    let stepCount = 0;
    let dimPrimitives = 0;
    let modelStatus = 'NOT_APPLICABLE';
    if (q.requiresDrawing) {
      const m = engine.getModel(q.questionId);
      stepCount = m ? m.steps.length : 0;
      dimPrimitives = Number(m?.dimensionAudit?.existingDimensionPrimitiveCount || 0);
      modelStatus = m ? String(m.validationStatus || 'PASSED') : 'MISSING_MODEL';
    }
    const answerStatus = (!hasLegacyAnswer || (q.requiresDrawing && modelStatus !== 'PASSED'))
      ? 'FACULTY_REVIEW_REQUIRED'
      : 'VERIFIED';
    return {
      questionId: q.questionId,
      legacyQuestionId: q.legacyQuestionId || '',
      subjectId: 'egd',
      courseCode: OFFICIAL_COURSE_CODE,
      legacyAltCodes: LEGACY_ALT_CODES,
      folderId: `egd_pyq_sol_ch${ch}_${sKey}`,
      chapterFolderId: `egd_pyq_sol_ch${ch}`,
      rootFolderId: 'egd_pyq_solution_root',
      chapterId: ch,
      chapterTitle: q.chapterTitle,
      sourcePaper: q.sourcePaper,
      sourceExamQuestion: q.sourceExamQuestion,
      marks: q.marks,
      sourcePdfPage: q.sourcePdfPage,
      questionText: q.questionText,
      questionType: q.questionType,
      requiresDrawing: Boolean(q.requiresDrawing),
      diagramId: q.diagramId || null,
      generatorId: q.generatorId || null,
      stepCount,
      dimPrimitives,
      hasLegacyAnswer,
      answerStatus,
      isPublished: true,
      sourceTag: 'BE01000061_PYQ_PDF_ONLY',
      updatedAt: now
    };
  });

  return { folders, pyqItems };
}

function toFsValue(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toFsValue) } };
  if (typeof v === 'object') {
    const fields = {};
    for (const [k, val] of Object.entries(v)) fields[k] = toFsValue(val);
    return { mapValue: { fields } };
  }
  return { stringValue: String(v) };
}

function toFsFields(obj) {
  const fields = {};
  for (const [k, val] of Object.entries(obj)) fields[k] = toFsValue(val);
  return fields;
}

async function fsPatch(collectionName, docId, obj, token) {
  const url = `${FS_BASE}/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}`;
  const r = await fetch(url, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: toFsFields(obj) })
  });
  if (!r.ok) {
    const txt = await r.text().catch(() => '');
    throw new Error(`Firestore PATCH ${collectionName}/${docId} failed (HTTP ${r.status}): ${txt.slice(0, 200)}`);
  }
}

async function fsDelete(collectionName, docId, token) {
  const url = `${FS_BASE}/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}`;
  const r = await fetch(url, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok && r.status !== 404) throw new Error(`Firestore DELETE ${collectionName}/${docId} failed (HTTP ${r.status})`);
}

async function rtdbPut(nodePath, payload, token) {
  const r = await fetch(`${RTDB_URL}/${nodePath}.json?access_token=${encodeURIComponent(token)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!r.ok) throw new Error(`RTDB PUT ${nodePath} failed (HTTP ${r.status})`);
}

async function main() {
  const plan = buildMigrationPlan();
  const rootCount = plan.folders.filter((f) => f.folderType === 'PYQ_SOLUTION_ROOT').length;
  const chCount = plan.folders.filter((f) => f.folderType === 'PYQ_SOLUTION_CHAPTER').length;
  const examCount = plan.folders.filter((f) => f.folderType === 'PYQ_SOLUTION_EXAM_SESSION').length;
  const drawCount = plan.pyqItems.filter((q) => q.requiresDrawing).length;
  const theoryCount = plan.pyqItems.length - drawCount;
  const verifiedCount = plan.pyqItems.filter((q) => q.answerStatus === 'VERIFIED').length;
  const reviewCount = plan.pyqItems.length - verifiedCount;

  console.log('=== EGD PYQ SOLUTION Firestore Migration Plan ===');
  console.log(`Mode: ${mode}`);
  console.log(`Project / DB: ${PROJECT_ID} / ${DATABASE_ID}`);
  console.log(`Official code: ${OFFICIAL_COURSE_CODE} (legacy alias retained: ${LEGACY_ALT_CODES.join(', ')})`);
  console.log(`Folders: ${rootCount} root + ${chCount} chapters + ${examCount} non-empty exam subfolders = ${plan.folders.length}`);
  console.log(`PYQ items: ${plan.pyqItems.length} (${drawCount} drawing, ${theoryCount} theory)`);
  console.log(`Answer statuses: ${verifiedCount} VERIFIED, ${reviewCount} FACULTY_REVIEW_REQUIRED`);
  console.log('Safety: zero deletes, zero edits to other subjects, zero edits to Sheet/Assignment records.');

  if (mode === 'dry-run') {
    console.log('\n[DRY-RUN] Sample folder IDs:');
    plan.folders.slice(0, 12).forEach((f) => console.log(`  - ${f.folderId} -> ${f.name} (parent=${f.parentFolderId})`));
    console.log(`  ... (${plan.folders.length - 12} more folders)`);
    console.log('\n[DRY-RUN] No Firebase writes performed. Pass --apply with GOOGLE_OAUTH_ACCESS_TOKEN in Cloud Shell to execute.');
    return;
  }

  const token = String(process.env.GOOGLE_OAUTH_ACCESS_TOKEN || '').trim();
  if (!token) {
    console.error('ERROR: Set GOOGLE_OAUTH_ACCESS_TOKEN="$(gcloud auth print-access-token)" before running --apply or --rollback.');
    process.exit(1);
  }

  if (mode === 'rollback') {
    if (!rollbackFile || !fs.existsSync(rollbackFile)) {
      console.error('ERROR: Provide a valid backup JSON path: --rollback <backup.json>');
      process.exit(1);
    }
    const backup = JSON.parse(fs.readFileSync(rollbackFile, 'utf8'));
    if (backup.rtdbChapterFolders) {
      await rtdbPut('chapter_folders', backup.rtdbChapterFolders, token);
      console.log('Restored RTDB chapter_folders from backup.');
    }
    for (const f of plan.folders) {
      await fsDelete('egd_pyq_solution_folders', f.folderId, token);
    }
    for (const q of plan.pyqItems) {
      await fsDelete('egd_pyq_solution_items', q.questionId, token);
    }
    console.log(`Rollback complete: removed ${plan.folders.length} folder docs & ${plan.pyqItems.length} item docs created by this migration. Legacy records untouched.`);
    return;
  }

  // --apply
  const rtRes = await fetch(`${RTDB_URL}/chapter_folders.json?access_token=${encodeURIComponent(token)}`);
  const existingFolders = rtRes.ok ? ((await rtRes.json().catch(() => ({}))) || {}) : {};
  const backupPath = path.join(os.tmpdir(), `egd_pyq_sol_backup_${Date.now()}.json`);
  fs.writeFileSync(backupPath, JSON.stringify({ backedUpAt: new Date().toISOString(), rtdbChapterFolders: existingFolders }, null, 2), 'utf8');
  console.log(`Saved pre-migration backup: ${backupPath}`);

  for (const f of plan.folders) {
    await fsPatch('egd_pyq_solution_folders', f.folderId, f, token);
    await rtdbPut(`chapter_folders/${f.folderId}`, f, token);
  }
  for (const q of plan.pyqItems) {
    await fsPatch('egd_pyq_solution_items', q.questionId, q, token);
  }
  console.log(`Applied cleanly: ${plan.folders.length} folders + ${plan.pyqItems.length} PYQ records upserted.`);
  console.log(`Rollback command: node scripts/migrate-egd-pyq-solution-firestore.mjs --rollback "${backupPath}"`);
}

main().catch((err) => {
  console.error('Migration error:', err);
  process.exit(1);
});
