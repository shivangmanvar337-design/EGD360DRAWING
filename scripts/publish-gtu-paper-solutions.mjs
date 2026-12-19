#!/usr/bin/env node
/**
 * EGD Drafting Studio — Idempotent Firebase Publisher for the 4 GTU Paper Solution Folders
 *
 * 1. Locates existing GTU PAPERS / PAPERS root folder (never creates a duplicate parent).
 * 2. Publishes the 4 separate solution subfolders directly under GTU PAPERS in exact order:
 *    - GTU SUMMER 2026 PAPER SOLUTION (25 original questions)
 *    - GTU SUMMER 2025 PAPER SOLUTION (25 original questions)
 *    - GTU WINTER 2025 PAPER SOLUTION (25 original questions)
 *    - GTU WINTER 2024 PAPER SOLUTION (23 original questions)
 * 3. Syncs Firestore (chapter_folders, public_folder_access, published_content) AND
 *    RTDB mirrors (chapter_folders, public_chapter_folders, published_content_mirror)
 *    so Student App, Developer App & Website update automatically with zero reinstall.
 * 4. Publishes exactly 8 idempotent notification records (4 folder-published + 4 questions-available)
 *    and dispatches FCM push via FCM HTTP v1 using stable unique eventIds.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ID = 'gen-lang-client-0312185195';
const DATABASE_ID = 'ai-studio-android-egd360st-3c2027a5-3bd1-4a49-b5fa-4321c759f4f9';
const RTDB_URL = 'https://gen-lang-client-0312185195-default-rtdb.firebaseio.com';
const FS_BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents`;
const DEV_UID = 'wndMxxj8LmOGBYkJX7gklU9J9ty1';

function normalizeGtuQCode(value) {
  const m = String(value || '').match(/Q\s*\.?\s*(\d+)\s*\(\s*([a-z])\s*\)\s*(?:[-–—]\s*)?(OR)?/i);
  return m ? `Q.${m[1]}(${m[2].toLowerCase()})${m[3] ? '|OR' : ''}` : '';
}
function resolveVerifiedPyq(records, session, year, qNo) {
  const key = normalizeGtuQCode(qNo);
  const found = records.find((r) => {
    const occurrences = Array.isArray(r.sessions) && r.sessions.length ? r.sessions : [`${r.session} • ${r.qCode}`];
    const sessionRaw = String(session || '').trim();
    const sessionLabel = /\b20\d{2}\b/.test(sessionRaw) ? sessionRaw : `${sessionRaw} ${year}`;
    return occurrences.some((occ) => {
      const parts = String(occ).split('•');
      const occSession = String(parts.shift() || '').trim().toLowerCase();
      return occSession === sessionLabel.toLowerCase() && normalizeGtuQCode(parts.join('•').trim()) === key;
    });
  });
  if (!found) throw new Error(`No authoritative PDF mapping for ${session} ${year} ${qNo}; refusing to publish unverified mapping.`);
  return found;
}
function classifyPublishedQuestion(record) {
  if (!record.requiresDrawing || !record.sheetId) return 'THEORY';
  return /diagonal\s*scale|construct\s*a\s*scale|two\s*lemons|find\s+the\s+true\s+length|find\s+TL|find\s+its\s+inclination|determine\s+the\s+real\s+distance|determine\s+the\s+true\s+inclinations|distance between/i.test(record.text) ? 'NUMERICAL' : 'DRAWING';
}

const token = String(process.env.GOOGLE_OAUTH_ACCESS_TOKEN || '').trim();
if (!token) {
  console.error('ERROR: Pass GOOGLE_OAUTH_ACCESS_TOKEN="$(gcloud auth print-access-token)" when running this script.');
  process.exit(1);
}

const fsStr = (v) => ({ stringValue: String(v ?? '') });
const fsBool = (v) => ({ booleanValue: Boolean(v) });
const fsInt = (v) => ({ integerValue: String(Number(v) || 0) });

async function fsPatch(docPath, fields) {
  const r = await fetch(`${FS_BASE}/${docPath}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields })
  });
  if (!r.ok) {
    const txt = await r.text().catch(() => '');
    throw new Error(`Firestore PATCH ${docPath} failed (HTTP ${r.status}): ${txt.slice(0, 200)}`);
  }
  return r.json();
}

async function rtdbPut(nodePath, payload) {
  const r = await fetch(`${RTDB_URL}/${nodePath}.json?access_token=${encodeURIComponent(token)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!r.ok) {
    const txt = await r.text().catch(() => '');
    throw new Error(`RTDB PUT ${nodePath} failed (HTTP ${r.status}): ${txt.slice(0, 200)}`);
  }
}

async function persistFolder(rec) {
  const fields = {
    folderId: fsStr(rec.folderId),
    name: fsStr(rec.name),
    chapterId: fsStr(rec.chapterId),
    parentFolderId: fsStr(rec.parentFolderId || ''),
    order: fsInt(rec.order || 0),
    published: fsBool(true),
    isPublished: fsBool(true),
    locked: fsBool(false),
    isLocked: fsBool(false),
    deleting: fsBool(false),
    createdBy: fsStr(DEV_UID),
    createdAt: { timestampValue: rec.createdAt },
    updatedAt: { timestampValue: rec.updatedAt }
  };
  await fsPatch(`chapter_folders/${encodeURIComponent(rec.folderId)}`, fields);
  await fsPatch(`public_folder_access/${encodeURIComponent(rec.folderId)}`, {
    folderId: fsStr(rec.folderId),
    chapterId: fsStr(rec.chapterId),
    parentFolderId: fsStr(rec.parentFolderId || ''),
    published: fsBool(true),
    locked: fsBool(false),
    effectiveStudentVisible: fsBool(true),
    updatedAt: { timestampValue: rec.updatedAt }
  });
  await rtdbPut(`chapter_folders/${encodeURIComponent(rec.folderId)}`, rec);
  await rtdbPut(`public_chapter_folders/${encodeURIComponent(rec.folderId)}`, {
    folderId: rec.folderId,
    name: rec.name,
    chapterId: rec.chapterId,
    parentFolderId: rec.parentFolderId || '',
    order: rec.order || 0,
    published: true,
    locked: false,
    effectiveStudentVisible: true,
    updatedAt: rec.updatedAt
  });
}

async function findParentGtuPapersFolder() {
  const r = await fetch(`${RTDB_URL}/chapter_folders.json?access_token=${encodeURIComponent(token)}`);
  const obj = r.ok ? await r.json().catch(() => ({})) : {};
  const list = obj && typeof obj === 'object' ? Object.values(obj).filter(Boolean) : [];
  const match = list.find((f) => /^(GTU\s*PAPERS|PAPERS)$/i.test(String(f.name || '').trim()) && !f.parentFolderId);
  if (match) return match;
  const now = new Date().toISOString();
  const rootFolder = {
    folderId: 'FLD_GTU_PAPERS_ROOT',
    name: 'GTU PAPERS',
    chapterId: 'ALL',
    parentFolderId: '',
    published: true,
    locked: false,
    effectiveStudentVisible: true,
    createdBy: DEV_UID,
    createdAt: now,
    updatedAt: now
  };
  await persistFolder(rootFolder);
  return rootFolder;
}

async function dispatchNotification(eventId, title, message, folderId, chapterId, folderName) {
  const now = new Date().toISOString();
  const deepLink = `https://egd360drawing.web.app/?chapter=${encodeURIComponent(chapterId)}&folder=${encodeURIComponent(folderName)}&folderId=${encodeURIComponent(folderId)}&type=FOLDER&notificationId=${encodeURIComponent(eventId)}`;
  await fsPatch(`notifications/${encodeURIComponent(eventId)}`, {
    notificationId: fsStr(eventId),
    eventId: fsStr(eventId),
    title: fsStr(title),
    message: fsStr(message),
    category: fsStr('Content Update'),
    notificationType: fsStr('FOLDER'),
    targetChapterId: fsStr(chapterId),
    targetFolder: fsStr(folderName),
    folderId: fsStr(folderId),
    contentId: fsStr(folderId),
    deepLink: fsStr(deepLink),
    targetUrl: fsStr(deepLink),
    createdBy: fsStr(DEV_UID),
    createdAt: { timestampValue: now },
    status: fsStr('published')
  });
  try {
    const fcmRes = await fetch(`https://fcm.googleapis.com/v1/projects/${PROJECT_ID}/messages:send`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: {
          topic: 'egd_all_students',
          notification: { title, body: message },
          android: { priority: 'HIGH', notification: { channel_id: 'egd_push_channel', sound: 'default' } },
          data: {
            title,
            body: message,
            notificationId: eventId,
            type: 'FOLDER',
            chapterId: String(chapterId),
            targetChapterId: String(chapterId),
            folderId: String(folderId),
            targetFolder: String(folderName),
            contentId: String(folderId),
            category: 'Content Update',
            destination: deepLink,
            deepLink
          }
        }
      })
    });
    console.log(`  🔔 Notification [${eventId}]: ${title} (FCM HTTP ${fcmRes.status})`);
  } catch (err) {
    console.warn(`  ⚠️ FCM topic send warning for ${eventId}:`, err.message);
  }
}

async function main() {
  const datasetPath = path.join(__dirname, 'gtu_paper_solutions_dataset.json');
  const papers = JSON.parse(fs.readFileSync(datasetPath, 'utf8'));
  const verifiedPyqs = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'reports', 'BE01000061_VERIFIED_PYQS.json'), 'utf8'));
  if (!Array.isArray(verifiedPyqs) || verifiedPyqs.length !== 94) throw new Error('Authoritative 94-record GTU PYQ report is missing or invalid.');

  const parentFolder = await findParentGtuPapersFolder();
  console.log(`✅ Found parent folder: "${parentFolder.name}" (${parentFolder.folderId}, chapterId=${parentFolder.chapterId})`);

  let totalQuestionsPublished = 0;

  for (const paper of papers) {
    const now = new Date().toISOString();
    const folderRec = {
      folderId: paper.folderId,
      name: paper.name,
      chapterId: String(parentFolder.chapterId || 'ALL'),
      parentFolderId: String(parentFolder.folderId),
      order: paper.order,
      published: true,
      locked: false,
      effectiveStudentVisible: true,
      createdBy: DEV_UID,
      createdAt: now,
      updatedAt: now
    };
    await persistFolder(folderRec);
    console.log(`📁 Published folder #${paper.order}: ${paper.name} (${paper.folderId})`);

    for (let i = 0; i < paper.questions.length; i++) {
      const [qNo, marks, hasCad, statement, solutionText, stepsText] = paper.questions[i];
      const officialPyq = resolveVerifiedPyq(verifiedPyqs, paper.session, paper.year, qNo);
      if (Boolean(hasCad) !== Boolean(officialPyq.requiresDrawing)) console.warn(`   ⚠️ Correcting stale dataset CAD flag from authoritative PDF map: ${paper.session} ${paper.year} ${qNo} (${officialPyq.id})`);
      const questionType = classifyPublishedQuestion(officialPyq);
      const contentId = `GTU_${paper.session.toUpperCase()}_${paper.year}_Q${String(i + 1).padStart(2, '0')}`;
      const title = `${qNo} • GTU ${paper.session} ${paper.year}`;
      const itemPayload = {
        contentId,
        chapterId: String(parentFolder.chapterId || 'ALL'),
        folderId: `CONTENT_${contentId}`,
        customFolderId: paper.folderId,
        category: 'PYQ',
        questionNumber: qNo,
        assignmentNumber: '',
        title,
        statement,
        dimensions: '',
        angles: '',
        solutionText,
        stepsText,
        examYear: paper.year,
        examSession: paper.session,
        marks: String(marks),
        verifiedPyq: true,
        englishOverview: solutionText,
        gujaratiOverview: '',
        formulas: '',
        examples: '',
        attachmentUrl: '',
        interactiveSheetEnabled: Boolean(officialPyq.requiresDrawing),
        interactiveSheetId: officialPyq.sheetId || '',
        verifiedPyqId: officialPyq.id,
        questionType,
        requiresDrawing: Boolean(officialPyq.requiresDrawing),
        premiumOnly: false,
        published: true,
        isPublished: true,
        isLocked: false,
        status: 'published',
        createdBy: DEV_UID,
        createdAt: now,
        updatedAt: now
      };

      await fsPatch(`published_content/${encodeURIComponent(contentId)}`, {
        contentId: fsStr(contentId),
        chapterId: fsStr(itemPayload.chapterId),
        folderId: fsStr(itemPayload.folderId),
        customFolderId: fsStr(paper.folderId),
        category: fsStr('PYQ'),
        questionNumber: fsStr(qNo),
        assignmentNumber: fsStr(''),
        title: fsStr(title),
        statement: fsStr(statement),
        dimensions: fsStr(''),
        angles: fsStr(''),
        solutionText: fsStr(solutionText),
        stepsText: fsStr(stepsText),
        examYear: fsStr(paper.year),
        examSession: fsStr(paper.session),
        marks: fsStr(String(marks)),
        verifiedPyq: fsBool(true),
        englishOverview: fsStr(solutionText),
        gujaratiOverview: fsStr(''),
        formulas: fsStr(''),
        examples: fsStr(''),
        attachmentUrl: fsStr(''),
        interactiveSheetEnabled: fsBool(Boolean(officialPyq.requiresDrawing)),
        interactiveSheetId: fsStr(officialPyq.sheetId || ''),
        verifiedPyqId: fsStr(officialPyq.id),
        questionType: fsStr(questionType),
        requiresDrawing: fsBool(Boolean(officialPyq.requiresDrawing)),
        premiumOnly: fsBool(false),
        published: fsBool(true),
        isPublished: fsBool(true),
        isLocked: fsBool(false),
        status: fsStr('published'),
        createdBy: fsStr(DEV_UID),
        createdAt: { timestampValue: now },
        updatedAt: { timestampValue: now }
      });
      await rtdbPut(`published_content_mirror/${encodeURIComponent(contentId)}`, itemPayload);
      totalQuestionsPublished++;
    }
    console.log(`   ✅ Published ${paper.questions.length} original questions & solutions into ${paper.name}`);
  }

  console.log('\n📣 Dispatching exactly 8 initial notifications (4 Folder Published + 4 Questions Available)...');
  for (const paper of papers) {
    await dispatchNotification(
      paper.notifFolderEventId,
      paper.notifFolderTitle,
      paper.notifFolderMsg,
      paper.folderId,
      String(parentFolder.chapterId || 'ALL'),
      paper.name
    );
  }
  for (const paper of papers) {
    await dispatchNotification(
      paper.notifQEventId,
      paper.notifQTitle,
      paper.notifQMsg,
      paper.folderId,
      String(parentFolder.chapterId || 'ALL'),
      paper.name
    );
  }

  console.log(`\n🎉 COMPLETE! Published 4 GTU solution folders, ${totalQuestionsPublished} original verified questions & solutions, and 8 notifications!`);
}

main().catch((err) => {
  console.error('❌ Publisher failed:', err);
  process.exit(1);
});
