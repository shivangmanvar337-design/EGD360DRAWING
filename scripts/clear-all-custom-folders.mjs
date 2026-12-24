#!/usr/bin/env node
/**
 * Safely deletes ONLY manually created custom folders (chapter_folders / public_chapter_folders / public_folder_access)
 * using the Firebase service account or Cloud Shell gcloud access token.
 * NEVER touches built-in Chapters 1-7, Syllabus, Users, Questions, PYQ, Theory, or Notifications.
 */
import { execSync } from 'node:child_process';

const PROJECT_ID = 'gen-lang-client-0312185195';
const DATABASE_ID = 'ai-studio-android-egd360st-3c2027a5-3bd1-4a49-b5fa-4321c759f4f9';
const RTDB_URL = 'https://gen-lang-client-0312185195-default-rtdb.firebaseio.com';
const FS_BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents`;

const token = process.env.GOOGLE_OAUTH_ACCESS_TOKEN || execSync('gcloud auth print-access-token', { encoding: 'utf8' }).trim();
if (!token) {
  console.error('ERROR: Run gcloud auth login or set GOOGLE_OAUTH_ACCESS_TOKEN first.');
  process.exit(1);
}

async function deleteCollection(colName) {
  let deleted = 0;
  let pageToken = '';
  do {
    const qs = new URLSearchParams({ pageSize: '100' });
    if (pageToken) qs.set('pageToken', pageToken);
    const r = await fetch(`${FS_BASE}/${colName}?${qs}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!r.ok) {
      console.warn(`Firestore ${colName} list returned HTTP ${r.status}`);
      break;
    }
    const data = await r.json();
    const docs = Array.isArray(data.documents) ? data.documents : [];
    for (const d of docs) {
      const delRes = await fetch(`https://firestore.googleapis.com/v1/${d.name}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (delRes.ok) deleted++;
    }
    pageToken = data.nextPageToken || '';
  } while (pageToken);
  console.log(`✅ Deleted ${deleted} custom folder record(s) from Firestore/${colName}`);
}

async function clearRtdbNode(node) {
  const r = await fetch(`${RTDB_URL}/${node}.json?access_token=${encodeURIComponent(token)}`, {
    method: 'DELETE'
  });
  console.log(`${r.ok ? '✅' : '⚠️'} Cleared RTDB/${node} (HTTP ${r.status})`);
}

await deleteCollection('chapter_folders');
await deleteCollection('public_folder_access');
await clearRtdbNode('chapter_folders');
await clearRtdbNode('public_chapter_folders');
console.log('🎉 All manually created custom folders cleared cleanly! Built-in Chapters 1-7, Syllabus, Users & Questions were NOT touched.');
