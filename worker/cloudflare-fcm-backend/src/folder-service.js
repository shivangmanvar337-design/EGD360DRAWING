/**
 * EGD Drafting Studio — Real-Time Bidirectional Folder Synchronization Service
 * Persists to Firestore `chapter_folders/{folderId}` AND mirrors to Firebase RTDB
 * `chapter_folders/{folderId}` so both Android APK and Website update live without logout/login.
 * Supports: Create, Rename/Edit, Copy, Publish/Unpublish, Lock/Unlock, Preview, Delete (cascade).
 */
import { getGoogleOAuthToken } from './firebase-token.js';

const firestoreBase = (env) =>
  `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID || 'gen-lang-client-0312185195'}/databases/${env.FIRESTORE_DATABASE_ID}/documents`;

const rtdbBase = (env) =>
  env.FIREBASE_RTDB_URL || 'https://gen-lang-client-0312185195-default-rtdb.firebaseio.com';

function toFsFields(f) {
  return {
    folderId: { stringValue: String(f.folderId) },
    parentFolderId: { stringValue: String(f.parentFolderId || '') },
    chapterId: { stringValue: String(f.chapterId || '1') },
    name: { stringValue: String(f.name || 'Untitled Folder') },
    published: { booleanValue: Boolean(f.published) },
    locked: { booleanValue: Boolean(f.locked) },
    contentCount: { integerValue: String(Number(f.contentCount || 0)) },
    createdAt: { timestampValue: String(f.createdAt || new Date().toISOString()) },
    updatedAt: { timestampValue: String(f.updatedAt || new Date().toISOString()) },
    updatedBy: { stringValue: String(f.updatedBy || '') }
  };
}

function fromFsDoc(doc) {
  const f = doc?.fields || {};
  return {
    folderId: f.folderId?.stringValue || doc.name.split('/').pop(),
    parentFolderId: f.parentFolderId?.stringValue || '',
    chapterId: f.chapterId?.stringValue || '1',
    name: f.name?.stringValue || 'Untitled Folder',
    published: f.published?.booleanValue === true,
    locked: f.locked?.booleanValue === true,
    contentCount: Number(f.contentCount?.integerValue || 0),
    createdAt: f.createdAt?.timestampValue || '',
    updatedAt: f.updatedAt?.timestampValue || '',
    updatedBy: f.updatedBy?.stringValue || ''
  };
}

export function isFolderVisibleToStudent(folder) {
  return Boolean(folder && folder.published === true && folder.locked === false);
}

async function mirrorFolderToRtdb(env, tok, folderId, recordOrNull, fetchImpl = fetch) {
  try {
    const url = `${rtdbBase(env)}/chapter_folders/${encodeURIComponent(folderId)}.json?access_token=${encodeURIComponent(tok)}`;
    if (recordOrNull === null) {
      await fetchImpl(url, { method: 'DELETE' });
    } else {
      await fetchImpl(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(recordOrNull)
      });
    }
  } catch (_) {}
}

export async function listFolders(env, { isDeveloper = false, chapterId = null } = {}, fetchImpl = fetch) {
  const tok = await getGoogleOAuthToken(env);
  const r = await fetchImpl(`${firestoreBase(env)}/chapter_folders?pageSize=200`, {
    headers: { Authorization: `Bearer ${tok}` }
  });
  if (!r.ok) return [];
  const j = await r.json().catch(() => ({}));
  let list = (j.documents || []).map(fromFsDoc);
  if (chapterId != null && String(chapterId).trim() !== '') {
    list = list.filter(x => String(x.chapterId) === String(chapterId));
  }
  if (!isDeveloper) {
    list = list.filter(isFolderVisibleToStudent);
  }
  list.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  return list;
}

export async function getFolderById(env, folderId, fetchImpl = fetch) {
  const cleanId = String(folderId || '').trim();
  if (!cleanId) return null;
  const tok = await getGoogleOAuthToken(env);
  const r = await fetchImpl(`${firestoreBase(env)}/chapter_folders/${encodeURIComponent(cleanId)}`, {
    headers: { Authorization: `Bearer ${tok}` }
  });
  if (!r.ok) return null;
  return fromFsDoc(await r.json());
}

export async function upsertFolder(env, folder, adminUid, fetchImpl = fetch) {
  const tok = await getGoogleOAuthToken(env);
  const now = new Date().toISOString();
  const folderId = String(folder.folderId || ('FLD_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7)));
  const record = {
    folderId,
    parentFolderId: String(folder.parentFolderId || ''),
    chapterId: String(folder.chapterId || '1'),
    name: String(folder.name || 'New Folder').trim(),
    published: folder.published === true,
    locked: folder.locked === true,
    contentCount: Number(folder.contentCount || 0),
    createdAt: folder.createdAt || now,
    updatedAt: now,
    updatedBy: String(adminUid || '')
  };
  const r = await fetchImpl(`${firestoreBase(env)}/chapter_folders/${encodeURIComponent(folderId)}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: toFsFields(record) })
  });
  if (!r.ok) throw new Error(`Firestore folder write failed (HTTP ${r.status})`);
  await mirrorFolderToRtdb(env, tok, folderId, record, fetchImpl);
  return record;
}

export async function renameFolder(env, folderId, newName, adminUid, fetchImpl = fetch) {
  const cleanName = String(newName || '').trim();
  if (!cleanName) throw new Error('New folder name is required');
  const src = await getFolderById(env, folderId, fetchImpl);
  if (!src) throw new Error('Folder not found');
  return upsertFolder(env, { ...src, name: cleanName }, adminUid, fetchImpl);
}

export async function copyFolder(env, sourceFolderId, adminUid, fetchImpl = fetch) {
  const all = await listFolders(env, { isDeveloper: true }, fetchImpl);
  const src = all.find(f => f.folderId === sourceFolderId);
  if (!src) throw new Error('Source folder not found');

  const newRootId = 'FLD_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
  const copiedRoot = await upsertFolder(env, {
    ...src,
    folderId: newRootId,
    name: `${src.name} (Copy)`,
    createdAt: new Date().toISOString()
  }, adminUid, fetchImpl);

  const children = all.filter(f => f.parentFolderId === sourceFolderId);
  const copiedChildren = [];
  for (const ch of children) {
    const childCopy = await upsertFolder(env, {
      ...ch,
      folderId: 'FLD_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      parentFolderId: newRootId,
      createdAt: new Date().toISOString()
    }, adminUid, fetchImpl);
    copiedChildren.push(childCopy);
  }
  return { copiedFolder: copiedRoot, copiedSubfolders: copiedChildren.length };
}

export async function setFolderPublishState(env, folderId, published, adminUid, fetchImpl = fetch) {
  const src = await getFolderById(env, folderId, fetchImpl);
  if (!src) throw new Error('Folder not found');
  return upsertFolder(env, { ...src, published: Boolean(published) }, adminUid, fetchImpl);
}

export async function setFolderLockState(env, folderId, locked, adminUid, fetchImpl = fetch) {
  const src = await getFolderById(env, folderId, fetchImpl);
  if (!src) throw new Error('Folder not found');
  return upsertFolder(env, { ...src, locked: Boolean(locked) }, adminUid, fetchImpl);
}

export async function deleteFolderCascade(env, folderId, fetchImpl = fetch) {
  const all = await listFolders(env, { isDeveloper: true }, fetchImpl);
  const target = all.find(f => f.folderId === folderId);
  if (!target) throw new Error('Folder not found');

  const toDelete = new Set([folderId]);
  let added = true;
  while (added) {
    added = false;
    for (const f of all) {
      if (f.parentFolderId && toDelete.has(f.parentFolderId) && !toDelete.has(f.folderId)) {
        toDelete.add(f.folderId);
        added = true;
      }
    }
  }

  const tok = await getGoogleOAuthToken(env);
  let deletedCount = 0;
  for (const id of toDelete) {
    const r = await fetchImpl(`${firestoreBase(env)}/chapter_folders/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tok}` }
    });
    if (r.ok || r.status === 404) {
      deletedCount++;
      await mirrorFolderToRtdb(env, tok, id, null, fetchImpl);
    }
  }
  return { deletedFolderId: folderId, deletedCount };
}
