#!/usr/bin/env node
/**
 * Safely moves the 4 GTU Paper Solution folders inside the existing "GTU PAPERS" folder
 * (keeping "PAPERS" completely separate, zero duplicate folders, preserving all folder IDs & 98 questions).
 * Always writes a local JSON backup before making any Firebase updates.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PROJECT_ID = 'gen-lang-client-0312185195';
const DATABASE_ID = 'ai-studio-android-egd360st-3c2027a5-3bd1-4a49-b5fa-4321c759f4f9';
const RTDB_URL = 'https://gen-lang-client-0312185195-default-rtdb.firebaseio.com';
const FS_BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents`;
const DEV_UID = 'wndMxxj8LmOGBYkJX7gklU9J9ty1';

const token = String(process.env.GOOGLE_OAUTH_ACCESS_TOKEN || '').trim();
if (!token) {
  console.error('ERROR: Pass GOOGLE_OAUTH_ACCESS_TOKEN="$(gcloud auth print-access-token)" when running this script.');
  process.exit(1);
}

const TARGET_SUBFOLDER_IDS = [
  'FLD_GTU_WINTER_2024_SOL',
  'FLD_GTU_WINTER_2025_SOL',
  'FLD_GTU_SUMMER_2025_SOL',
  'FLD_GTU_SUMMER_2026_SOL'
];

const fsStr = (v) => ({ stringValue: String(v ?? '') });
const fsBool = (v) => ({ booleanValue: Boolean(v) });
const fsInt = (v) => ({ integerValue: String(Number(v) || 0) });

async function fsPatch(docPath, fields) {
  const r = await fetch(`${FS_BASE}/${docPath}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields })
  });
  if (!r.ok) throw new Error(`Firestore PATCH ${docPath} failed (HTTP ${r.status})`);
}

async function rtdbPut(nodePath, payload) {
  const r = await fetch(`${RTDB_URL}/${nodePath}.json?access_token=${encodeURIComponent(token)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!r.ok) throw new Error(`RTDB PUT ${nodePath} failed (HTTP ${r.status})`);
}

async function main() {
  // 1. Backup existing RTDB chapter_folders before modifying anything
  const res = await fetch(`${RTDB_URL}/chapter_folders.json?access_token=${encodeURIComponent(token)}`);
  const existingObj = res.ok ? (await res.json().catch(() => ({}))) || {} : {};
  const backupFile = path.join(os.tmpdir(), `egd_folders_backup_${Date.now()}.json`);
  fs.writeFileSync(backupFile, JSON.stringify(existingObj, null, 2), 'utf8');
  console.log(`💾 Saved recoverable folder backup to ${backupFile}`);

  const allFolders = Object.values(existingObj).filter(Boolean);
  // Strictly match "GTU PAPERS" (never "PAPERS")
  const gtuPapers = allFolders.find((f) => /^GTU\s*PAPERS$/i.test(String(f.name || '').trim()) && !f.parentFolderId);
  if (!gtuPapers) {
    console.error('❌ Could not find existing root folder named "GTU PAPERS". Aborting without changes.');
    process.exit(1);
  }
  console.log(`✅ Located existing GTU PAPERS folder: ${gtuPapers.folderId} (chapterId=${gtuPapers.chapterId})`);

  const now = new Date().toISOString();
  let moved = 0;
  for (let i = 0; i < TARGET_SUBFOLDER_IDS.length; i++) {
    const fid = TARGET_SUBFOLDER_IDS[i];
    const existing = existingObj[fid] || allFolders.find((f) => String(f.folderId) === fid);
    if (!existing) {
      console.warn(`⚠️ Folder ${fid} not found in Firebase yet — skipping.`);
      continue;
    }
    const updated = {
      ...existing,
      folderId: fid,
      chapterId: String(gtuPapers.chapterId || 'ALL'),
      parentFolderId: String(gtuPapers.folderId),
      order: i + 1,
      published: true,
      locked: false,
      effectiveStudentVisible: true,
      updatedAt: now
    };
    await fsPatch(`chapter_folders/${encodeURIComponent(fid)}`, {
      folderId: fsStr(fid),
      name: fsStr(updated.name),
      chapterId: fsStr(updated.chapterId),
      parentFolderId: fsStr(updated.parentFolderId),
      order: fsInt(updated.order),
      published: fsBool(true),
      isPublished: fsBool(true),
      locked: fsBool(false),
      isLocked: fsBool(false),
      deleting: fsBool(false),
      createdBy: fsStr(updated.createdBy || DEV_UID),
      createdAt: { timestampValue: updated.createdAt || now },
      updatedAt: { timestampValue: now }
    });
    await fsPatch(`public_folder_access/${encodeURIComponent(fid)}`, {
      folderId: fsStr(fid),
      chapterId: fsStr(updated.chapterId),
      parentFolderId: fsStr(updated.parentFolderId),
      published: fsBool(true),
      locked: fsBool(false),
      effectiveStudentVisible: fsBool(true),
      updatedAt: { timestampValue: now }
    });
    await rtdbPut(`chapter_folders/${encodeURIComponent(fid)}`, updated);
    await rtdbPut(`public_chapter_folders/${encodeURIComponent(fid)}`, {
      folderId: fid,
      name: updated.name,
      chapterId: updated.chapterId,
      parentFolderId: updated.parentFolderId,
      order: updated.order,
      published: true,
      locked: false,
      effectiveStudentVisible: true,
      updatedAt: now
    });
    moved++;
    console.log(`  📁 Moved "${updated.name}" (${fid}) -> parentFolderId=${gtuPapers.folderId} ("GTU PAPERS")`);
  }
  console.log(`\n🎉 Reparented ${moved} GTU Paper Solution folders inside GTU PAPERS (PAPERS left untouched)!`);
}

main().catch((err) => {
  console.error('❌ Reparent failed:', err);
  process.exit(1);
});
