/**
 * EGD Drafting Studio v3.9.7 — Real-Time Ancestor-Aware Bidirectional Folder Sync Service
 * Persists to Firestore `chapter_folders/{folderId}` AND mirrors to Firebase RTDB
 * `chapter_folders/{folderId}` with computed `effectiveStudentVisible` across ancestors.
 *
 * Visibility rule:
 *   A folder is visible to Students ONLY when it AND every ancestor has
 *   `published === true && locked === false`. Orphan or cyclic ancestors fail closed (false).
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
    effectiveStudentVisible: { booleanValue: Boolean(f.effectiveStudentVisible) },
    contentCount: { integerValue: String(Number(f.contentCount || 0)) },
    createdAt: { timestampValue: String(f.createdAt || new Date().toISOString()) },
    updatedAt: { timestampValue: String(f.updatedAt || new Date().toISOString()) },
    updatedBy: { stringValue: String(f.updatedBy || '') }
  };
}

function fromFsDoc(doc) {
  const f = doc?.fields || {};
  const published = f.published?.booleanValue === true;
  const locked = f.locked?.booleanValue === true;
  const hasEffective = typeof f.effectiveStudentVisible?.booleanValue === 'boolean';
  return {
    folderId: f.folderId?.stringValue || doc.name.split('/').pop(),
    parentFolderId: f.parentFolderId?.stringValue || '',
    chapterId: f.chapterId?.stringValue || '1',
    name: f.name?.stringValue || 'Untitled Folder',
    published,
    locked,
    effectiveStudentVisible: hasEffective ? f.effectiveStudentVisible.booleanValue : (published && !locked),
    contentCount: Number(f.contentCount?.integerValue || 0),
    createdAt: f.createdAt?.timestampValue || '',
    updatedAt: f.updatedAt?.timestampValue || '',
    updatedBy: f.updatedBy?.stringValue || ''
  };
}

/**
 * Pure helper: computes whether `folder` is visible to Students considering
 * its own published/locked state AND every ancestor in `folderMap` (Map<folderId, folder>).
 * Fails closed on cyclic parent references or missing/orphan parentFolderId.
 */
export function computeEffectiveStudentVisibility(folder, folderMap = null) {
  if (!folder || folder.published !== true || folder.locked === true) return false;
  if (!folder.parentFolderId) return true;
  if (!folderMap) return Boolean(folder.effectiveStudentVisible !== false);

  const visited = new Set([folder.folderId]);
  let curParentId = String(folder.parentFolderId).trim();
  while (curParentId) {
    if (visited.has(curParentId)) return false; // cycle detected -> fail closed
    visited.add(curParentId);
    const parent = folderMap.get(curParentId);
    if (!parent) return false; // orphan child -> fail closed
    if (parent.published !== true || parent.locked === true) return false;
    curParentId = String(parent.parentFolderId || '').trim();
  }
  return true;
}

export function isFolderVisibleToStudent(folder, allFolders = null) {
  if (!folder) return false;
  if (Array.isArray(allFolders)) {
    const map = new Map(allFolders.map((f) => [f.folderId, f]));
    return computeEffectiveStudentVisibility(folder, map);
  }
  return Boolean(folder.published === true && folder.locked === false && folder.effectiveStudentVisible !== false);
}

export function detectParentCycle(folderId, proposedParentId, allFolders = []) {
  const cleanParent = String(proposedParentId || '').trim();
  if (!cleanParent) return false;
  if (cleanParent === folderId) return true;
  const map = new Map(allFolders.map((f) => [f.folderId, f]));
  const visited = new Set([folderId]);
  let cur = cleanParent;
  while (cur) {
    if (visited.has(cur)) return true;
    visited.add(cur);
    const node = map.get(cur);
    if (!node) return false;
    cur = String(node.parentFolderId || '').trim();
  }
  return false;
}

async function mirrorFolderToRtdb(env, tok, folderId, recordOrNull, fetchImpl = fetch) {
  try {
    const url = `${rtdbBase(env)}/chapter_folders/${encodeURIComponent(folderId)}.json?access_token=${encodeURIComponent(tok)}`;
    if (recordOrNull === null) {
      const r = await fetchImpl(url, { method: 'DELETE' });
      return r.ok;
    }
    const r = await fetchImpl(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(recordOrNull)
    });
    return r.ok;
  } catch (_) {
    return false;
  }
}

async function writeFolderRecord(env, tok, record, fetchImpl = fetch) {
  const r = await fetchImpl(`${firestoreBase(env)}/chapter_folders/${encodeURIComponent(record.folderId)}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: toFsFields(record) })
  });
  if (!r.ok) throw new Error(`Firestore folder write failed (HTTP ${r.status})`);
  const rtdbMirrored = await mirrorFolderToRtdb(env, tok, record.folderId, record, fetchImpl);
  return { record, rtdbMirrored };
}

export async function listFolders(env, { isDeveloper = false, chapterId = null } = {}, fetchImpl = fetch) {
  const tok = await getGoogleOAuthToken(env);
  const r = await fetchImpl(`${firestoreBase(env)}/chapter_folders?pageSize=200`, {
    headers: { Authorization: `Bearer ${tok}` }
  });
  if (!r.ok) return [];
  const j = await r.json().catch(() => ({}));
  const all = (j.documents || []).map(fromFsDoc);
  const map = new Map(all.map((x) => [x.folderId, x]));
  let list = all.map((x) => ({
    ...x,
    effectiveStudentVisible: computeEffectiveStudentVisibility(x, map)
  }));
  if (chapterId != null && String(chapterId).trim() !== '') {
    list = list.filter((x) => String(x.chapterId) === String(chapterId));
  }
  if (!isDeveloper) {
    list = list.filter((x) => x.effectiveStudentVisible === true);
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
  const all = await listFolders(env, { isDeveloper: true }, fetchImpl);
  const now = new Date().toISOString();
  const folderId = String(folder.folderId || ('FLD_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7)));
  const parentFolderId = String(folder.parentFolderId || '').trim();

  if (parentFolderId && detectParentCycle(folderId, parentFolderId, all)) {
    throw new Error('Cyclic parent folder relationship rejected');
  }

  const record = {
    folderId,
    parentFolderId,
    chapterId: String(folder.chapterId || '1'),
    name: String(folder.name || 'New Folder').trim(),
    published: folder.published === true,
    locked: folder.locked === true,
    effectiveStudentVisible: false,
    contentCount: Number(folder.contentCount || 0),
    createdAt: folder.createdAt || now,
    updatedAt: now,
    updatedBy: String(adminUid || '')
  };

  const map = new Map(all.map((f) => [f.folderId, f]));
  map.set(folderId, record);
  record.effectiveStudentVisible = computeEffectiveStudentVisibility(record, map);

  const tok = await getGoogleOAuthToken(env);
  await writeFolderRecord(env, tok, record, fetchImpl);
  return record;
}

export async function renameFolder(env, folderId, newName, adminUid, fetchImpl = fetch) {
  const cleanName = String(newName || '').trim();
  if (!cleanName) throw new Error('New folder name is required');
  const src = await getFolderById(env, folderId, fetchImpl);
  if (!src) throw new Error('Folder not found');
  return upsertFolder(env, { ...src, name: cleanName }, adminUid, fetchImpl);
}

/**
 * Recursively copies a folder and all its descendants with unique IDs.
 */
export async function copyFolder(env, sourceFolderId, adminUid, fetchImpl = fetch) {
  const all = await listFolders(env, { isDeveloper: true }, fetchImpl);
  const src = all.find((f) => f.folderId === sourceFolderId);
  if (!src) throw new Error('Source folder not found');

  const tok = await getGoogleOAuthToken(env);
  const idMap = new Map();
  const created = [];
  const visited = new Set();

  async function cloneSubtree(orig, newParentId, isRoot) {
    if (visited.has(orig.folderId)) return null;
    visited.add(orig.folderId);
    const newId = 'FLD_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    idMap.set(orig.folderId, newId);
    const now = new Date().toISOString();
    const rec = {
      ...orig,
      folderId: newId,
      parentFolderId: newParentId,
      name: isRoot ? `${orig.name} (Copy)` : orig.name,
      createdAt: now,
      updatedAt: now,
      updatedBy: String(adminUid || '')
    };
    const map = new Map([...all, ...created].map((f) => [f.folderId, f]));
    map.set(newId, rec);
    rec.effectiveStudentVisible = computeEffectiveStudentVisibility(rec, map);
    await writeFolderRecord(env, tok, rec, fetchImpl);
    created.push(rec);

    const children = all.filter((f) => f.parentFolderId === orig.folderId);
    for (const ch of children) {
      await cloneSubtree(ch, newId, false);
    }
    return rec;
  }

  const copiedRoot = await cloneSubtree(src, src.parentFolderId || '', true);
  return {
    copiedFolder: copiedRoot,
    copiedSubfolders: Math.max(0, created.length - 1),
    copiedIds: created.map((c) => c.folderId)
  };
}

async function propagateVisibilityToDescendants(env, rootRecord, all, adminUid, fetchImpl = fetch) {
  const tok = await getGoogleOAuthToken(env);
  const map = new Map(all.map((f) => [f.folderId, f]));
  map.set(rootRecord.folderId, rootRecord);
  rootRecord.effectiveStudentVisible = computeEffectiveStudentVisibility(rootRecord, map);
  await writeFolderRecord(env, tok, rootRecord, fetchImpl);

  const descendants = [];
  const queue = [rootRecord.folderId];
  const seen = new Set(queue);
  while (queue.length > 0) {
    const pid = queue.shift();
    for (const f of all) {
      if (f.parentFolderId === pid && !seen.has(f.folderId)) {
        seen.add(f.folderId);
        queue.push(f.folderId);
        descendants.push(f);
      }
    }
  }

  let updatedDescendants = 0;
  for (const d of descendants) {
    const nextVis = computeEffectiveStudentVisibility(d, map);
    if (d.effectiveStudentVisible !== nextVis) {
      const updated = {
        ...d,
        effectiveStudentVisible: nextVis,
        updatedAt: new Date().toISOString(),
        updatedBy: String(adminUid || '')
      };
      map.set(d.folderId, updated);
      await writeFolderRecord(env, tok, updated, fetchImpl);
      updatedDescendants++;
    }
  }
  return { folder: rootRecord, updatedDescendants };
}

export async function setFolderPublishState(env, folderId, published, adminUid, fetchImpl = fetch) {
  const all = await listFolders(env, { isDeveloper: true }, fetchImpl);
  const src = all.find((f) => f.folderId === folderId);
  if (!src) throw new Error('Folder not found');
  const updated = { ...src, published: Boolean(published), updatedAt: new Date().toISOString(), updatedBy: String(adminUid || '') };
  const res = await propagateVisibilityToDescendants(env, updated, all, adminUid, fetchImpl);
  return res.folder;
}

export async function setFolderLockState(env, folderId, locked, adminUid, fetchImpl = fetch) {
  const all = await listFolders(env, { isDeveloper: true }, fetchImpl);
  const src = all.find((f) => f.folderId === folderId);
  if (!src) throw new Error('Folder not found');
  const updated = { ...src, locked: Boolean(locked), updatedAt: new Date().toISOString(), updatedBy: String(adminUid || '') };
  const res = await propagateVisibilityToDescendants(env, updated, all, adminUid, fetchImpl);
  return res.folder;
}

/**
 * Recursive delete with honest partial-failure reporting (Firestore + RTDB are not cross-service atomic).
 */
export async function deleteFolderCascade(env, folderId, fetchImpl = fetch) {
  const all = await listFolders(env, { isDeveloper: true }, fetchImpl);
  const target = all.find((f) => f.folderId === folderId);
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
  const failedIds = [];
  const rtdbMirrorFailures = [];

  for (const id of toDelete) {
    try {
      const r = await fetchImpl(`${firestoreBase(env)}/chapter_folders/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${tok}` }
      });
      if (r.ok || r.status === 404) {
        deletedCount++;
        const mirrored = await mirrorFolderToRtdb(env, tok, id, null, fetchImpl);
        if (!mirrored) rtdbMirrorFailures.push(id);
      } else {
        failedIds.push({ folderId: id, status: r.status });
      }
    } catch (e) {
      failedIds.push({ folderId: id, error: String(e?.message || 'Delete failed') });
    }
  }

  return {
    deletedFolderId: folderId,
    deletedCount,
    failedIds,
    rtdbMirrorFailures,
    partialFailure: failedIds.length > 0 || rtdbMirrorFailures.length > 0,
    atomic: false
  };
}
