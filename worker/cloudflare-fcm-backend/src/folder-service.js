/**
 * EGD Drafting Studio folder service.
 * Firestore (configured named database) is the authoritative store.
 * Realtime Database mirrors:
 *   chapter_folders        developer-only live view
 *   public_chapter_folders student-safe live view (only effectively visible folders)
 * A small public_folder_access mirror is written to the DEFAULT Firestore database
 * for Cloud Storage rules, because Storage Rules can look up only the default DB.
 */
import { getGoogleOAuthToken } from './firebase-token.js';

const PROJECT_FALLBACK = 'gen-lang-client-0312185195';
const firestoreBase = (env, databaseId = env.FIRESTORE_DATABASE_ID || '(default)') =>
  `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID || PROJECT_FALLBACK}/databases/${encodeURIComponent(databaseId)}/documents`;
const rtdbBase = (env) => env.FIREBASE_RTDB_URL || `https://${PROJECT_FALLBACK}-default-rtdb.firebaseio.com`;
const storageBucket = (env) => env.FIREBASE_STORAGE_BUCKET || `${env.FIREBASE_PROJECT_ID || PROJECT_FALLBACK}.firebasestorage.app`;

const newId = () => `FLD_${crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}_${Math.random().toString(36).slice(2, 12)}`}`;
const cleanName = (value) => {
  const name = String(value || '').trim();
  if (!name || name.length > 120) throw new Error('Folder name must contain 1–120 characters.');
  if (/[\\/\u0000-\u001F]/.test(name)) throw new Error('Folder name contains unsupported characters.');
  return name;
};

async function accessToken(env) {
  if (env && env.__testAccessToken) return env.__testAccessToken;
  return getGoogleOAuthToken(env);
}

function decodeValue(v) {
  if (!v || typeof v !== 'object') return v;
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('timestampValue' in v) return v.timestampValue;
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decodeValue);
  if ('mapValue' in v) return decodeFields(v.mapValue.fields || {});
  if ('bytesValue' in v) return v.bytesValue;
  return null;
}
function decodeFields(fields = {}) {
  return Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, decodeValue(v)]));
}
function encodeValue(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(encodeValue) } };
  if (typeof v === 'object') return { mapValue: { fields: encodeFields(v) } };
  return { stringValue: String(v) };
}
function encodeFields(obj = {}) {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined).map(([k, v]) => [k, encodeValue(v)]));
}
function fromFsDoc(doc) {
  const data = decodeFields(doc?.fields || {});
  return {
    ...data,
    folderId: String(data.folderId || doc.name.split('/').pop()),
    parentFolderId: String(data.parentFolderId || ''),
    chapterId: String(data.chapterId || '1'),
    name: String(data.name || 'Untitled Folder'),
    published: data.published === true,
    locked: data.locked === true,
    contentCount: Number(data.contentCount || 0),
    createdAt: String(data.createdAt || ''),
    updatedAt: String(data.updatedAt || ''),
    updatedBy: String(data.updatedBy || ''),
    _rawFields: doc?.fields || {}
  };
}
function publicFolderShape(f) {
  return {
    folderId: f.folderId,
    parentFolderId: f.parentFolderId || '',
    chapterId: String(f.chapterId || '1'),
    name: f.name,
    published: f.published === true,
    locked: f.locked === true,
    contentCount: Number(f.contentCount || 0),
    createdAt: f.createdAt || '',
    updatedAt: f.updatedAt || '',
    updatedBy: f.updatedBy || ''
  };
}

async function listCollection(env, collectionPath, fetchImpl = fetch, databaseId) {
  const base = firestoreBase(env, databaseId);
  let pageToken = '';
  const docs = [];
  for (let page = 0; page < 50; page++) {
    const qs = new URLSearchParams({ pageSize: '1000' });
    if (pageToken) qs.set('pageToken', pageToken);
    const res = await fetchImpl(`${base}/${collectionPath}?${qs}`, { headers: { Authorization: `Bearer ${await accessToken(env)}` } });
    if (res.status === 404) return docs;
    if (!res.ok) throw new Error(`Firestore read failed for ${collectionPath} (HTTP ${res.status}).`);
    const body = await res.json().catch(() => ({}));
    docs.push(...(body.documents || []));
    pageToken = body.nextPageToken || '';
    if (!pageToken) return docs;
  }
  throw new Error(`Firestore page limit exceeded for ${collectionPath}.`);
}

async function getRawFolder(env, folderId, fetchImpl = fetch) {
  const res = await fetchImpl(`${firestoreBase(env)}/chapter_folders/${encodeURIComponent(folderId)}`, {
    headers: { Authorization: `Bearer ${await accessToken(env)}` }
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Firestore folder read failed (HTTP ${res.status}).`);
  return await res.json();
}

async function putDocument(env, path, id, data, fetchImpl = fetch, databaseId) {
  const res = await fetchImpl(`${firestoreBase(env, databaseId)}/${path}/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${await accessToken(env)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: encodeFields(data) })
  });
  if (!res.ok) throw new Error(`Firestore write failed for ${path}/${id} (HTTP ${res.status}).`);
}
async function deleteDocument(env, path, id, fetchImpl = fetch, databaseId) {
  const res = await fetchImpl(`${firestoreBase(env, databaseId)}/${path}/${encodeURIComponent(id)}`, {
    method: 'DELETE', headers: { Authorization: `Bearer ${await accessToken(env)}` }
  });
  if (!res.ok && res.status !== 404) throw new Error(`Firestore delete failed for ${path}/${id} (HTTP ${res.status}).`);
}

async function writeFolder(env, record, existingRaw = null, fetchImpl = fetch) {
  const fields = { ...(existingRaw?.fields || {}), ...encodeFields(record) };
  const params = new URLSearchParams();
  Object.keys(fields).forEach((field) => params.append('updateMask.fieldPaths', field));
  const res = await fetchImpl(`${firestoreBase(env)}/chapter_folders/${encodeURIComponent(record.folderId)}?${params}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${await accessToken(env)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields })
  });
  if (!res.ok) throw new Error(`Firestore folder write failed (HTTP ${res.status}).`);
  return record;
}

async function rtdbWrite(env, path, value, fetchImpl = fetch) {
  const tok = await accessToken(env);
  const url = `${rtdbBase(env)}/${path}.json?access_token=${encodeURIComponent(tok)}`;
  const res = await fetchImpl(url, {
    method: value === null ? 'DELETE' : 'PUT',
    ...(value === null ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) })
  });
  if (!res.ok) throw new Error(`Realtime Database mirror failed for ${path} (HTTP ${res.status}).`);
}

function isEffectivelyVisible(folder, folderMap) {
  let current = folder;
  const seen = new Set();
  while (current) {
    if (seen.has(current.folderId)) return false; // reject parent cycles
    seen.add(current.folderId);
    if (current.published !== true || current.locked === true) return false;
    const parentId = String(current.parentFolderId || '');
    current = parentId ? folderMap.get(parentId) : null;
    if (parentId && !current) return false; // orphaned child is not exposed to students
  }
  return true;
}
export function isFolderVisibleToStudent(folder, folderMap = new Map()) {
  return Boolean(folder && isEffectivelyVisible(folder, folderMap));
}
export function collectFolderDescendants(rootId, folders) {
  const byParent = new Map();
  for (const f of folders) {
    const p = String(f.parentFolderId || '');
    if (!byParent.has(p)) byParent.set(p, []);
    byParent.get(p).push(f);
  }
  const result = [];
  const queue = [String(rootId)];
  const seen = new Set(queue);
  while (queue.length) {
    const parent = queue.shift();
    for (const child of byParent.get(parent) || []) {
      if (seen.has(child.folderId)) continue;
      seen.add(child.folderId);
      result.push(child);
      queue.push(child.folderId);
    }
  }
  return result;
}

async function syncMirrors(env, folders, fetchImpl = fetch) {
  const tok = await accessToken(env);
  const map = new Map(folders.map(f => [f.folderId, f]));
  const privateMirror = Object.fromEntries(folders.map(f => [f.folderId, publicFolderShape(f)]));
  const publicList = folders.filter(f => isEffectivelyVisible(f, map));
  const publicMirror = Object.fromEntries(publicList.map(f => [f.folderId, publicFolderShape(f)]));
  await rtdbWrite(env, 'chapter_folders', privateMirror, fetchImpl);
  await rtdbWrite(env, 'public_chapter_folders', publicMirror, fetchImpl);

  // Cloud Storage Rules can look up only the DEFAULT database; Firestore
  // content rules use a same-database sidecar. Mirror only visibility flags,
  // never private content, to both database instances.
  const sidecarDatabases = [...new Set(['(default)', env.FIRESTORE_DATABASE_ID || '(default)'])];
  const allowedIds = new Set(publicList.map(f => f.folderId));
  for (const databaseId of sidecarDatabases) {
    const prior = await listCollection(env, 'public_folder_access', fetchImpl, databaseId);
    for (const doc of prior) {
      const id = doc.name.split('/').pop();
      if (!allowedIds.has(id)) await deleteDocument(env, 'public_folder_access', id, fetchImpl, databaseId);
    }
    for (const f of publicList) {
      await putDocument(env, 'public_folder_access', f.folderId, {
        folderId: f.folderId,
        chapterId: String(f.chapterId || '1'),
        published: true,
        locked: false,
        updatedAt: new Date().toISOString()
      }, fetchImpl, databaseId);
    }
  }
}

export async function listFolders(env, { isDeveloper = false, chapterId = null } = {}, fetchImpl = fetch) {
  const docs = await listCollection(env, 'chapter_folders', fetchImpl);
  const all = docs.map(fromFsDoc);
  const map = new Map(all.map(f => [f.folderId, f]));
  let list = isDeveloper ? all : all.filter(f => isEffectivelyVisible(f, map));
  if (chapterId != null && String(chapterId).trim() !== '') list = list.filter(f => String(f.chapterId) === String(chapterId));
  list.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  return list.map(({ _rawFields, ...safe }) => safe);
}

export async function getFolderById(env, folderId, fetchImpl = fetch) {
  const cleanId = String(folderId || '').trim();
  if (!cleanId) return null;
  const doc = await getRawFolder(env, cleanId, fetchImpl);
  return doc ? fromFsDoc(doc) : null;
}

export async function upsertFolder(env, folder, adminUid, fetchImpl = fetch) {
  const name = cleanName(folder.name);
  const folderId = String(folder.folderId || newId()).trim();
  if (!/^[A-Za-z0-9_-]{1,180}$/.test(folderId)) throw new Error('Invalid folder ID.');
  const chapterId = String(folder.chapterId || '1').trim();
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(chapterId)) throw new Error('Invalid chapter ID.');
  const parentFolderId = String(folder.parentFolderId || '').trim();
  if (parentFolderId && parentFolderId === folderId) throw new Error('A folder cannot be its own parent.');
  if (parentFolderId) {
    const parent = await getFolderById(env, parentFolderId, fetchImpl);
    if (!parent) throw new Error('Parent folder not found.');
    if (String(parent.chapterId) !== chapterId) throw new Error('Parent folder must belong to the same chapter.');
    // Walk the ancestor chain to prevent moving a folder underneath one of its descendants.
    let ancestor = parent;
    const seenAncestors = new Set();
    while (ancestor) {
      if (ancestor.folderId === folderId) throw new Error('Folder move would create a parent cycle.');
      if (seenAncestors.has(ancestor.folderId)) throw new Error('Existing parent cycle detected; repair the hierarchy first.');
      seenAncestors.add(ancestor.folderId);
      ancestor = ancestor.parentFolderId ? await getFolderById(env, ancestor.parentFolderId, fetchImpl) : null;
    }
  }

  const oldRaw = await getRawFolder(env, folderId, fetchImpl);
  const old = oldRaw ? fromFsDoc(oldRaw) : null;
  const now = new Date().toISOString();
  const record = {
    ...(old || {}),
    ...folder,
    folderId,
    parentFolderId,
    chapterId,
    name,
    published: folder.published === true,
    locked: folder.locked === true,
    contentCount: Math.max(0, Number(folder.contentCount ?? old?.contentCount ?? 0) || 0),
    createdAt: old?.createdAt || folder.createdAt || now,
    updatedAt: now,
    updatedBy: String(adminUid || '')
  };
  delete record._rawFields;
  await writeFolder(env, record, oldRaw, fetchImpl);
  const allDocs = await listCollection(env, 'chapter_folders', fetchImpl);
  const all = allDocs.map(fromFsDoc);
  await syncMirrors(env, all, fetchImpl);
  const { _rawFields, ...safe } = record;
  return safe;
}

export async function renameFolder(env, folderId, newName, adminUid, fetchImpl = fetch) {
  const src = await getFolderById(env, folderId, fetchImpl);
  if (!src) throw new Error('Folder not found.');
  return upsertFolder(env, { ...src, name: cleanName(newName) }, adminUid, fetchImpl);
}

async function listStorageObjects(env, prefix, fetchImpl = fetch) {
  const tok = await accessToken(env);
  const bucket = storageBucket(env);
  const out = [];
  let pageToken = '';
  for (let page = 0; page < 100; page++) {
    const qs = new URLSearchParams({ prefix, maxResults: '1000' });
    if (pageToken) qs.set('pageToken', pageToken);
    const res = await fetchImpl(`https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(bucket)}/o?${qs}`, {
      headers: { Authorization: `Bearer ${tok}` }
    });
    if (res.status === 404) return out;
    if (!res.ok) throw new Error(`Storage listing failed (HTTP ${res.status}).`);
    const data = await res.json().catch(() => ({}));
    out.push(...(data.items || []));
    pageToken = data.nextPageToken || '';
    if (!pageToken) return out;
  }
  throw new Error('Storage object pagination limit exceeded.');
}
async function copyStorageObject(env, srcName, dstName, fetchImpl = fetch) {
  const tok = await accessToken(env), bucket = storageBucket(env);
  const url = `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(srcName)}/copyTo/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(dstName)}`;
  const res = await fetchImpl(url, { method: 'POST', headers: { Authorization: `Bearer ${tok}` } });
  if (!res.ok) throw new Error(`Storage copy failed for ${srcName} (HTTP ${res.status}).`);
}
async function deleteStorageObject(env, name, fetchImpl = fetch) {
  const tok = await accessToken(env), bucket = storageBucket(env);
  const res = await fetchImpl(`https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(name)}`, {
    method: 'DELETE', headers: { Authorization: `Bearer ${tok}` }
  });
  if (!res.ok && res.status !== 404) throw new Error(`Storage delete failed for ${name} (HTTP ${res.status}).`);
}
async function listNestedContent(env, folder, fetchImpl = fetch) {
  return listCollection(env, `chapters/${encodeURIComponent(String(folder.chapterId || '1'))}/folders/${encodeURIComponent(folder.folderId)}/contents`, fetchImpl);
}
async function copyNestedContent(env, source, destination, fetchImpl = fetch) {
  const docs = await listNestedContent(env, source, fetchImpl);
  for (const doc of docs) {
    const newContentId = newId();
    const data = decodeFields(doc.fields || {});
    const oldPrefix = `chapters/${source.chapterId}/${source.folderId}/`;
    const newPrefix = `chapters/${destination.chapterId}/${destination.folderId}/`;
    const replacePaths = (v) => {
      if (typeof v === 'string') return v.startsWith(oldPrefix) ? newPrefix + v.slice(oldPrefix.length) : v;
      if (Array.isArray(v)) return v.map(replacePaths);
      if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, replacePaths(x)]));
      return v;
    };
    const copy = replacePaths(data);
    copy.folderId = destination.folderId;
    copy.chapterId = String(destination.chapterId);
    copy.copiedFromContentId = doc.name.split('/').pop();
    copy.updatedAt = new Date().toISOString();
    await putDocument(env, `chapters/${encodeURIComponent(String(destination.chapterId))}/folders/${encodeURIComponent(destination.folderId)}/contents`, newContentId, copy, fetchImpl);
  }
  return docs.length;
}

export async function copyFolder(env, sourceFolderId, adminUid, fetchImpl = fetch) {
  const docs = await listCollection(env, 'chapter_folders', fetchImpl);
  const all = docs.map(fromFsDoc);
  const byId = new Map(all.map(f => [f.folderId, f]));
  const source = byId.get(String(sourceFolderId));
  if (!source) throw new Error('Source folder not found.');
  const descendants = collectFolderDescendants(source.folderId, all);
  const subtree = [source, ...descendants];
  const idMap = new Map(subtree.map(f => [f.folderId, newId()]));
  const copied = [];
  let filesCopied = 0, contentDocsCopied = 0;

  // Copy folders in parent-before-child breadth-first order.
  for (const item of subtree) {
    const cloneId = idMap.get(item.folderId);
    const mappedParent = item.folderId === source.folderId
      ? String(source.parentFolderId || '')
      : (idMap.get(item.parentFolderId) || String(item.parentFolderId || ''));
    const clone = {
      ...item,
      _rawFields: undefined,
      folderId: cloneId,
      parentFolderId: mappedParent,
      name: item.folderId === source.folderId ? `${item.name} (Copy)` : item.name,
      published: false,
      locked: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      updatedBy: String(adminUid || ''),
      copiedFromFolderId: item.folderId
    };
    await writeFolder(env, clone, null, fetchImpl);
    copied.push(clone);

    const oldPrefix = `chapters/${item.chapterId}/${item.folderId}/`;
    const newPrefix = `chapters/${clone.chapterId}/${clone.folderId}/`;
    const objects = await listStorageObjects(env, oldPrefix, fetchImpl);
    for (const obj of objects) {
      const dest = newPrefix + obj.name.slice(oldPrefix.length);
      await copyStorageObject(env, obj.name, dest, fetchImpl);
      filesCopied++;
    }
    contentDocsCopied += await copyNestedContent(env, item, clone, fetchImpl);
  }

  const refreshed = (await listCollection(env, 'chapter_folders', fetchImpl)).map(fromFsDoc);
  await syncMirrors(env, refreshed, fetchImpl);
  const { _rawFields, ...copiedRoot } = copied[0];
  return { copiedFolder: copiedRoot, copiedSubfolders: Math.max(0, copied.length - 1), filesCopied, contentDocsCopied };
}

export async function setFolderPublishState(env, folderId, published, adminUid, fetchImpl = fetch) {
  if (typeof published !== 'boolean') throw new Error('published must be a boolean.');
  const src = await getFolderById(env, folderId, fetchImpl);
  if (!src) throw new Error('Folder not found.');
  return upsertFolder(env, { ...src, published }, adminUid, fetchImpl);
}
export async function setFolderLockState(env, folderId, locked, adminUid, fetchImpl = fetch) {
  if (typeof locked !== 'boolean') throw new Error('locked must be a boolean.');
  const src = await getFolderById(env, folderId, fetchImpl);
  if (!src) throw new Error('Folder not found.');
  return upsertFolder(env, { ...src, locked }, adminUid, fetchImpl);
}

export async function getFolderPreview(env, folderId, fetchImpl = fetch) {
  const folder = await getFolderById(env, folderId, fetchImpl);
  if (!folder) throw new Error('Folder not found.');
  const [contentDocs, allFolderDocs] = await Promise.all([
    listNestedContent(env, folder, fetchImpl),
    listCollection(env, 'chapter_folders', fetchImpl)
  ]);
  const prefix = `chapters/${folder.chapterId}/${folder.folderId}/`;
  const files = await listStorageObjects(env, prefix, fetchImpl);
  const content = contentDocs.map(doc => ({ contentId: doc.name.split('/').pop(), ...decodeFields(doc.fields || {}) }));
  const childFolders = allFolderDocs.map(fromFsDoc).filter(item => item.parentFolderId === folder.folderId)
    .map(({ _rawFields, ...item }) => item);
  const { _rawFields, ...safeFolder } = folder;
  return { folder: safeFolder, childFolders, content, files: files.map(f => ({ name: f.name, size: Number(f.size || 0), contentType: f.contentType || '' })) };
}


export async function getStudentFolderContents(env, folderId, fetchImpl = fetch) {
  const docs = await listCollection(env, 'chapter_folders', fetchImpl);
  const all = docs.map(fromFsDoc);
  const map = new Map(all.map(f => [f.folderId, f]));
  const folder = map.get(String(folderId || ''));
  if (!folder) throw new Error('Folder not found.');
  if (!isEffectivelyVisible(folder, map)) throw new Error('Folder is not available to Students.');
  const contentDocs = await listNestedContent(env, folder, fetchImpl);
  const prefix = `chapters/${folder.chapterId}/${folder.folderId}/`;
  const files = await listStorageObjects(env, prefix, fetchImpl);
  const content = contentDocs.map(doc => ({ contentId: doc.name.split('/').pop(), ...decodeFields(doc.fields || {}) }));
  const childFolders = all.filter(item => item.parentFolderId === folder.folderId && isEffectivelyVisible(item, map))
    .map(({ _rawFields, ...item }) => item);
  const { _rawFields, ...safeFolder } = folder;
  return { folder: safeFolder, childFolders, content, files: files.map(f => ({ name: f.name, size: Number(f.size || 0), contentType: f.contentType || '' })) };
}

export async function deleteFolderCascade(env, folderId, fetchImpl = fetch, confirmed = false) {
  if (confirmed !== true) throw new Error('Deletion confirmation is required.');
  const docs = await listCollection(env, 'chapter_folders', fetchImpl);
  const all = docs.map(fromFsDoc);
  const target = all.find(f => f.folderId === String(folderId));
  if (!target) throw new Error('Folder not found.');
  const descendants = collectFolderDescendants(target.folderId, all);
  const toDelete = [target, ...descendants].reverse(); // children first
  let deletedCount = 0, deletedFiles = 0, deletedContentDocs = 0;
  for (const folder of toDelete) {
    const prefix = `chapters/${folder.chapterId}/${folder.folderId}/`;
    const objects = await listStorageObjects(env, prefix, fetchImpl);
    for (const obj of objects) { await deleteStorageObject(env, obj.name, fetchImpl); deletedFiles++; }
    const contentDocs = await listNestedContent(env, folder, fetchImpl);
    for (const doc of contentDocs) {
      const id = doc.name.split('/').pop();
      const path = `chapters/${encodeURIComponent(String(folder.chapterId))}/folders/${encodeURIComponent(folder.folderId)}/contents`;
      await deleteDocument(env, path, id, fetchImpl);
      deletedContentDocs++;
    }
    await deleteDocument(env, 'chapter_folders', folder.folderId, fetchImpl);
    deletedCount++;
  }

  // Remove any top-level published_content references explicitly bound to deleted folder IDs.
  const deletedIds = new Set(toDelete.map(f => f.folderId));
  const publishedDocs = await listCollection(env, 'published_content', fetchImpl);
  for (const doc of publishedDocs) {
    const data = decodeFields(doc.fields || {});
    if (deletedIds.has(String(data.folderId || ''))) {
      await deleteDocument(env, 'published_content', doc.name.split('/').pop(), fetchImpl);
    }
  }

  const remaining = (await listCollection(env, 'chapter_folders', fetchImpl)).map(fromFsDoc);
  await syncMirrors(env, remaining, fetchImpl);
  return { deletedFolderId: String(folderId), deletedCount, deletedFiles, deletedContentDocs };
}
