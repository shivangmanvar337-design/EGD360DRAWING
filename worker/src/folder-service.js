/**
 * EGD Drafting Studio v3.9.7 — Ancestor-Aware Folder Management & Live Sync Service
 *
 * Authoritative write path (Cloudflare Worker):
 *   1. Firestore `chapter_folders/{folderId}` (authoritative Developer record)
 *   2. Effective visibility calculation across entire ancestor chain (cycle/orphan fail-closed)
 *   3. Fail-closed order on unpublish / lock / delete:
 *        remove Student-safe RTDB `public_chapter_folders/{folderId}` & Firestore `public_folder_access/{folderId}` FIRST
 *   4. Developer-only RTDB mirror `chapter_folders/{folderId}`
 *   5. Student-safe RTDB mirror `public_chapter_folders/{folderId}` (minimal projection only)
 *   6. Firestore sidecar `public_folder_access/{folderId}` (minimal visibility marker for Firestore & Storage rules)
 *
 * NOTE: Firestore, RTDB, and Storage are separate services and NOT a single atomic transaction.
 * Every multi-step mutation returns `{ operationId, revision, syncStatus, partialFailure, failures, atomic: false }`.
 */
import { getGoogleOAuthToken } from './firebase-token.js';

const MAX_NAME_LEN = 120;
const FORBIDDEN_NAME_RE = /[\x00-\x1f\x7f/\\]|\.\./;

// In-memory idempotency cache (per isolate, supplemented by deterministic operationId)
const recentOpCache = new Map();
// Short-TTL folder snapshot cache (15s) to prevent full-collection Firestore rescans on rapid folder opens.
// Automatically invalidated on any write and bypassed whenever a custom fetchImpl is injected.
const FOLDER_LIST_CACHE_TTL_MS = 120000;
let firestore429CooldownUntil = 0;
let folderListCache = { key: '', ts: 0, items: null };
export function invalidateFolderCache() { folderListCache = { key: '', ts: 0, items: null }; }

const firestoreBase = (env, dbOverride = null) =>
  `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID || 'gen-lang-client-0312185195'}/databases/${dbOverride || env.FIRESTORE_DATABASE_ID || 'ai-studio-android-egd360st-3c2027a5-3bd1-4a49-b5fa-4321c759f4f9'}/documents`;

const rtdbBase = (env) =>
  env.FIREBASE_RTDB_URL || 'https://gen-lang-client-0312185195-default-rtdb.firebaseio.com';

export function validateFolderName(rawName) {
  const clean = String(rawName || '').trim();
  if (!clean) throw new Error('Folder name is required.');
  if (clean.length > MAX_NAME_LEN) throw new Error(`Folder name must be ${MAX_NAME_LEN} characters or fewer.`);
  if (FORBIDDEN_NAME_RE.test(clean)) throw new Error('Folder name contains forbidden path or control characters.');
  return clean;
}

export function makeOperationId(prefix = 'OP') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function toFsFields(f) {
  return {
    folderId: { stringValue: String(f.folderId) },
    parentFolderId: { stringValue: String(f.parentFolderId || '') },
    chapterId: { stringValue: String(f.chapterId || '1') },
    name: { stringValue: String(f.name || 'Untitled Folder') },
    published: { booleanValue: Boolean(f.published) },
    locked: { booleanValue: Boolean(f.locked) },
    effectiveStudentVisible: { booleanValue: Boolean(f.effectiveStudentVisible) },
    deleting: { booleanValue: Boolean(f.deleting) },
    revision: { integerValue: String(Number(f.revision || 1)) },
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
  const deleting = f.deleting?.booleanValue === true;
  const hasEffective = typeof f.effectiveStudentVisible?.booleanValue === 'boolean';
  return {
    folderId: f.folderId?.stringValue || (doc?.name ? doc.name.split('/').pop() : ''),
    parentFolderId: f.parentFolderId?.stringValue || '',
    chapterId: f.chapterId?.stringValue || '1',
    name: f.name?.stringValue || 'Untitled Folder',
    published,
    locked,
    deleting,
    revision: Number(f.revision?.integerValue || 1),
    effectiveStudentVisible: hasEffective ? f.effectiveStudentVisible.booleanValue : (published && !locked && !deleting),
    contentCount: Number(f.contentCount?.integerValue || 0),
    createdAt: f.createdAt?.timestampValue || '',
    updatedAt: f.updatedAt?.timestampValue || '',
    updatedBy: f.updatedBy?.stringValue || ''
  };
}

/**
 * Minimal Student-safe public projection — strips private Developer audit fields.
 */
export function toPublicFolderProjection(f) {
  return {
    folderId: String(f.folderId),
    parentFolderId: String(f.parentFolderId || ''),
    chapterId: String(f.chapterId || '1'),
    name: String(f.name || ''),
    contentCount: Number(f.contentCount || 0),
    revision: Number(f.revision || 1),
    updatedAt: String(f.updatedAt || '')
  };
}

/**
 * One authoritative visibility definition:
 * visible(folder) is true ONLY when:
 *   - folder exists & is not pending delete (`deleting !== true`)
 *   - folder.published === true && folder.locked === false
 *   - every ancestor exists, is not deleting, and has published === true && locked === false
 *   - no cycle exists in the parent chain
 */
export function computeEffectiveStudentVisibility(folder, folderMap = null) {
  if (!folder || folder.deleting === true || folder.published !== true || folder.locked === true) return false;
  const parentId = String(folder.parentFolderId || '').trim();
  if (!parentId) return true;
  if (!folderMap) return Boolean(folder.effectiveStudentVisible !== false);

  const visited = new Set([String(folder.folderId)]);
  let cur = parentId;
  while (cur) {
    if (visited.has(cur)) return false; // cycle -> fail closed
    visited.add(cur);
    const parent = folderMap.get(cur);
    if (!parent) return false; // orphan -> fail closed
    if (parent.deleting === true || parent.published !== true || parent.locked === true) return false;
    cur = String(parent.parentFolderId || '').trim();
  }
  return true;
}

export function isFolderVisibleToStudent(folder, allFolders = null) {
  if (!folder) return false;
  if (Array.isArray(allFolders)) {
    const map = new Map(allFolders.map((f) => [String(f.folderId), f]));
    return computeEffectiveStudentVisibility(folder, map);
  }
  return Boolean(folder.deleting !== true && folder.published === true && folder.locked === false && folder.effectiveStudentVisible !== false);
}

export function detectParentCycle(folderId, proposedParentId, allFolders = []) {
  const cleanParent = String(proposedParentId || '').trim();
  if (!cleanParent) return false;
  if (cleanParent === String(folderId)) return true;
  const map = new Map(allFolders.map((f) => [String(f.folderId), f]));
  const visited = new Set([String(folderId)]);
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

/**
 * Collects all descendant folders in breadth-first order (safe against cycles).
 */
export function collectFolderDescendants(rootFolderId, allFolders = []) {
  const result = [];
  const queue = [String(rootFolderId)];
  const visited = new Set(queue);
  while (queue.length > 0) {
    const pid = queue.shift();
    for (const f of allFolders) {
      const fid = String(f.folderId);
      if (String(f.parentFolderId || '') === pid && !visited.has(fid)) {
        visited.add(fid);
        queue.push(fid);
        result.push(f);
      }
    }
  }
  return result;
}

async function putOrDeleteRtdb(env, tok, path, valueOrNull, fetchImpl = fetch) {
  try {
    const url = `${rtdbBase(env)}/${path}.json?access_token=${encodeURIComponent(tok)}`;
    const r = valueOrNull === null
      ? await fetchImpl(url, { method: 'DELETE' })
      : await fetchImpl(url, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(valueOrNull)
        });
    return { ok: Boolean(r && r.ok), status: r?.status || 0 };
  } catch (e) {
    return { ok: false, status: 0, error: String(e?.message || 'RTDB mirror failed') };
  }
}

async function syncPublicAccessSidecar(env, tok, record, visible, fetchImpl = fetch) {
  const url = `${firestoreBase(env)}/public_folder_access/${encodeURIComponent(record.folderId)}`;
  try {
    if (!visible) {
      const r = await fetchImpl(url, { method: 'DELETE', headers: { Authorization: `Bearer ${tok}` } });
      return { ok: Boolean(r && (r.ok || r.status === 404)), status: r?.status || 0 };
    }
    const r = await fetchImpl(url, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fields: {
          folderId: { stringValue: String(record.folderId) },
          chapterId: { stringValue: String(record.chapterId || '1') },
          visible: { booleanValue: true },
          revision: { integerValue: String(Number(record.revision || 1)) },
          updatedAt: { timestampValue: String(record.updatedAt || new Date().toISOString()) }
        }
      })
    });
    return { ok: Boolean(r && r.ok), status: r?.status || 0 };
  } catch (e) {
    return { ok: false, status: 0, error: String(e?.message || 'Sidecar sync failed') };
  }
}

/**
 * Synchronizes Developer RTDB mirror (`chapter_folders`), Student-safe RTDB mirror (`public_chapter_folders`),
 * and Firestore `public_folder_access` sidecar. Reports exact per-target status (never claims atomicity).
 */
export async function syncMirrors(env, tok, record, { removeCompletely = false } = {}, fetchImpl = fetch) {
  const visible = !removeCompletely && record.effectiveStudentVisible === true;
  const failures = [];

  // Fail-closed: revoke Student-safe access markers FIRST when hiding or deleting
  if (!visible) {
    const pubRtdb = await putOrDeleteRtdb(env, tok, `public_chapter_folders/${encodeURIComponent(record.folderId)}`, null, fetchImpl);
    if (!pubRtdb.ok) failures.push({ target: 'rtdb:public_chapter_folders', folderId: record.folderId, status: pubRtdb.status });
    const sidecar = await syncPublicAccessSidecar(env, tok, record, false, fetchImpl);
    if (!sidecar.ok) failures.push({ target: 'firestore:public_folder_access', folderId: record.folderId, status: sidecar.status });
  }

  // Update Developer-only private RTDB mirror
  const privRtdb = await putOrDeleteRtdb(
    env,
    tok,
    `chapter_folders/${encodeURIComponent(record.folderId)}`,
    removeCompletely ? null : record,
    fetchImpl
  );
  if (!privRtdb.ok) failures.push({ target: 'rtdb:chapter_folders', folderId: record.folderId, status: privRtdb.status });

  // Grant Student-safe access markers ONLY AFTER authoritative record & private mirror are updated
  if (visible) {
    const sidecar = await syncPublicAccessSidecar(env, tok, record, true, fetchImpl);
    if (!sidecar.ok) failures.push({ target: 'firestore:public_folder_access', folderId: record.folderId, status: sidecar.status });
    const pubRtdb = await putOrDeleteRtdb(
      env,
      tok,
      `public_chapter_folders/${encodeURIComponent(record.folderId)}`,
      toPublicFolderProjection(record),
      fetchImpl
    );
    if (!pubRtdb.ok) failures.push({ target: 'rtdb:public_chapter_folders', folderId: record.folderId, status: pubRtdb.status });
  }

  return {
    syncStatus: failures.length === 0 ? 'synced' : 'partial',
    partialFailure: failures.length > 0,
    failures
  };
}

async function writeAuthoritativeFolder(env, tok, record, fetchImpl = fetch) {
  invalidateFolderCache();
  const r = await fetchImpl(`${firestoreBase(env)}/chapter_folders/${encodeURIComponent(record.folderId)}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: toFsFields(record) })
  });
  if (!r.ok) throw new Error(`Authoritative Firestore folder write failed (HTTP ${r.status})`);
  return syncMirrors(env, tok, record, { removeCompletely: false }, fetchImpl);
}

export async function listFolders(env, { isDeveloper = false, chapterId = null } = {}, fetchImpl = fetch) {
  const cacheKey = `${env?.FIREBASE_PROJECT_ID || ''}:${env?.FIRESTORE_DATABASE_ID || ''}`;
  const useCache = fetchImpl === fetch;
  let all = null;
  if (useCache && folderListCache.items && folderListCache.key === cacheKey && (Date.now() - folderListCache.ts) < FOLDER_LIST_CACHE_TTL_MS) {
    all = folderListCache.items;
  } else {
    const tok = await getGoogleOAuthToken(env);
    if (useCache && Date.now() < firestore429CooldownUntil) {
      const rtdbPath = isDeveloper ? 'chapter_folders' : 'public_chapter_folders';
      const rtdbRes = await fetchImpl(`${rtdbBase(env)}/${rtdbPath}.json?access_token=${encodeURIComponent(tok)}`).catch(() => null);
      if (rtdbRes && rtdbRes.ok) {
        const rtdbObj = await rtdbRes.json().catch(() => null);
        all = (rtdbObj && typeof rtdbObj === 'object' ? Object.values(rtdbObj).filter(Boolean) : []).map((f) => isDeveloper ? f : ({ ...f, published: true, locked: false, deleting: false, effectiveStudentVisible: true }));
        folderListCache = { key: cacheKey, ts: Date.now(), items: all };
      }
    }
    if (!all) {
      all = [];
    let pageToken = '';
    let pageCount = 0;
    do {
      const qs = new URLSearchParams({ pageSize: '200' });
      if (pageToken) qs.set('pageToken', pageToken);
      const r = await fetchImpl(`${firestoreBase(env)}/chapter_folders?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${tok}` }
      });
      if (!r.ok) {
        if ((r.status === 429 || r.status >= 500)) {
          if (useCache && folderListCache.items && folderListCache.key === cacheKey) {
            all = folderListCache.items;
            break;
          }
          if (r.status === 429 && useCache) firestore429CooldownUntil = Date.now() + 300000;
          // Fallback to Firebase RTDB mirror (separate quota from Firestore)
          const rtdbPath = isDeveloper ? 'chapter_folders' : 'public_chapter_folders';
          const rtdbRes = await fetchImpl(`${rtdbBase(env)}/${rtdbPath}.json?access_token=${encodeURIComponent(tok)}`).catch(() => null);
          if (rtdbRes && rtdbRes.ok) {
            const rtdbObj = await rtdbRes.json().catch(() => null);
            all = (rtdbObj && typeof rtdbObj === 'object' ? Object.values(rtdbObj).filter(Boolean) : []).map((f) => isDeveloper ? f : ({ ...f, published: true, locked: false, deleting: false, effectiveStudentVisible: true }));
            if (useCache) folderListCache = { key: cacheKey, ts: Date.now(), items: all };
            break;
          }
        }
        throw new Error(`Unable to list Firebase folders (Firestore HTTP ${r.status}).`);
      }
      const j = await r.json().catch(() => ({}));
      if (Array.isArray(j.documents)) all.push(...j.documents.map(fromFsDoc));
      pageToken = String(j.nextPageToken || '');
      pageCount++;
      if (pageToken && pageCount >= 100) {
        throw new Error('Folder list exceeded the safe 100-page limit.');
      }
    } while (pageToken);
      if (useCache) folderListCache = { key: cacheKey, ts: Date.now(), items: all };
    }
  }
  const map = new Map(all.map((x) => [String(x.folderId), x]));
  let list = all
    .filter((x) => !x.deleting)
    .map((x) => ({
      ...x,
      effectiveStudentVisible: computeEffectiveStudentVisibility(x, map)
    }));
  if (chapterId != null && String(chapterId).trim() !== '') {
    list = list.filter((x) => String(x.chapterId) === String(chapterId));
  }
  if (!isDeveloper) {
    return list
      .filter((x) => x.effectiveStudentVisible === true)
      .map(toPublicFolderProjection)
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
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

/**
 * Developer-only Read-Only Preview: returns folder, descendants, and visibility flags without mutating anything.
 */
export async function getFolderPreview(env, folderId, fetchImpl = fetch) {
  const all = await listFolders(env, { isDeveloper: true }, fetchImpl);
  const target = all.find((f) => String(f.folderId) === String(folderId));
  if (!target) throw new Error('Folder not found');
  const descendants = collectFolderDescendants(target.folderId, all);
  return {
    readOnly: true,
    folder: target,
    descendants,
    descendantCount: descendants.length,
    studentAccessible: target.effectiveStudentVisible === true
  };
}

/**
 * Student-safe Folder Contents: strictly enforces effective visibility across entire ancestor chain.
 */
export async function getStudentFolderContents(env, folderId, fetchImpl = fetch) {
  const all = await listFolders(env, { isDeveloper: true }, fetchImpl);
  const map = new Map(all.map((f) => [String(f.folderId), f]));
  const target = map.get(String(folderId));
  if (!target || !computeEffectiveStudentVisibility(target, map)) {
    return { allowed: false, status: 403, error: 'Folder is unavailable or restricted.' };
  }
  const visibleChildren = all
    .filter((f) => String(f.parentFolderId) === String(folderId) && computeEffectiveStudentVisibility(f, map))
    .map(toPublicFolderProjection);
  return {
    allowed: true,
    status: 200,
    folder: toPublicFolderProjection(target),
    subfolders: visibleChildren
  };
}

export async function upsertFolder(env, folder, adminUid, fetchImpl = fetch) {
  const opId = String(folder.operationId || makeOperationId('CREATE'));
  if (recentOpCache.has(opId)) return recentOpCache.get(opId);

  const cleanName = validateFolderName(folder.name);
  const chapterId = String(folder.chapterId || '1').trim();
  const parentFolderId = String(folder.parentFolderId || '').trim();
  const all = await listFolders(env, { isDeveloper: true }, fetchImpl);
  const existing = folder.folderId ? all.find((f) => String(f.folderId) === String(folder.folderId)) : null;
  const folderId = existing
    ? String(existing.folderId)
    : String(folder.folderId || ('FLD_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7)));

  if (!existing && all.some((f) => String(f.folderId) === folderId)) {
    throw new Error('Duplicate folder ID conflict.');
  }
  const normalizedName = cleanName.toLocaleLowerCase();
  const duplicateName = all.find((f) =>
    String(f.folderId) !== folderId &&
    String(f.chapterId) === chapterId &&
    String(f.parentFolderId || '') === parentFolderId &&
    String(f.name || '').trim().toLocaleLowerCase() === normalizedName &&
    f.deleting !== true
  );
  if (duplicateName) {
    throw new Error(`A folder named "${cleanName}" already exists in this chapter.`);
  }
  if (parentFolderId) {
    const parent = all.find((f) => String(f.folderId) === parentFolderId);
    if (!parent) throw new Error('Parent folder does not exist.');
    if (String(parent.chapterId) !== chapterId) throw new Error('Cross-chapter parent folder is not allowed.');
    if (detectParentCycle(folderId, parentFolderId, all)) throw new Error('Cyclic parent folder relationship rejected.');
  }

  const now = new Date().toISOString();
  // Safe defaults for newly created folders: published = false, locked = false
  const record = {
    folderId,
    parentFolderId,
    chapterId,
    name: cleanName,
    // A new folder honours the explicit publish choice made by the verified Developer.
    // Unspecified remains a safe draft; existing folders preserve state unless explicitly changed.
    published: existing
      ? (folder.published !== undefined ? Boolean(folder.published) : existing.published)
      : Boolean(folder.published),
    locked: existing ? (folder.locked !== undefined ? Boolean(folder.locked) : existing.locked) : false,
    deleting: false,
    revision: existing ? Number(existing.revision || 1) + 1 : 1,
    effectiveStudentVisible: false,
    contentCount: Number(folder.contentCount ?? existing?.contentCount ?? 0),
    createdAt: existing?.createdAt || folder.createdAt || now,
    updatedAt: now,
    updatedBy: String(adminUid || '')
  };

  const map = new Map(all.map((f) => [String(f.folderId), f]));
  map.set(folderId, record);
  record.effectiveStudentVisible = computeEffectiveStudentVisibility(record, map);

  const tok = await getGoogleOAuthToken(env);
  const sync = await writeAuthoritativeFolder(env, tok, record, fetchImpl);
  const result = {
    operationId: opId,
    folder: record,
    revision: record.revision,
    ...sync,
    atomic: false
  };
  recentOpCache.set(opId, result);
  return result;
}

export async function renameFolder(env, folderId, newName, adminUid, fetchImpl = fetch) {
  const cleanName = validateFolderName(newName);
  const src = await getFolderById(env, folderId, fetchImpl);
  if (!src) throw new Error('Folder not found');
  return upsertFolder(env, { ...src, name: cleanName }, adminUid, fetchImpl);
}

/**
 * Recursive copy: creates fresh unique IDs and forces copied folders to published=false, locked=false
 * so a copy can never accidentally become public.
 */
export async function copyFolder(env, sourceFolderId, adminUid, fetchImpl = fetch) {
  const opId = makeOperationId('COPY');
  const all = await listFolders(env, { isDeveloper: true }, fetchImpl);
  const src = all.find((f) => String(f.folderId) === String(sourceFolderId));
  if (!src) throw new Error('Source folder not found');

  const tok = await getGoogleOAuthToken(env);
  const created = [];
  const failures = [];
  const visited = new Set();

  async function cloneSubtree(orig, newParentId, isRoot) {
    if (visited.has(String(orig.folderId))) return null;
    visited.add(String(orig.folderId));
    const newId = 'FLD_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    const now = new Date().toISOString();
    const rec = {
      folderId: newId,
      parentFolderId: newParentId,
      chapterId: String(orig.chapterId || '1'),
      name: isRoot ? `${orig.name} (Copy)` : orig.name,
      published: false, // Always private on copy
      locked: false,
      deleting: false,
      revision: 1,
      effectiveStudentVisible: false,
      contentCount: Number(orig.contentCount || 0),
      createdAt: now,
      updatedAt: now,
      updatedBy: String(adminUid || '')
    };
    try {
      const sync = await writeAuthoritativeFolder(env, tok, rec, fetchImpl);
      if (sync.partialFailure) failures.push(...sync.failures);
      created.push(rec);
    } catch (e) {
      failures.push({ target: 'firestore:chapter_folders', folderId: newId, error: String(e?.message || 'Copy write failed') });
      return null;
    }

    const children = all.filter((f) => String(f.parentFolderId) === String(orig.folderId));
    for (const ch of children) {
      await cloneSubtree(ch, newId, false);
    }
    return rec;
  }

  const copiedRoot = await cloneSubtree(src, src.parentFolderId || '', true);
  return {
    operationId: opId,
    copiedFolder: copiedRoot,
    copiedSubfolders: Math.max(0, created.length - 1),
    copiedIds: created.map((c) => c.folderId),
    syncStatus: failures.length === 0 ? 'synced' : 'partial',
    partialFailure: failures.length > 0,
    failures,
    atomic: false
  };
}

async function propagateVisibilityToDescendants(env, rootRecord, all, adminUid, opPrefix, fetchImpl = fetch) {
  const opId = makeOperationId(opPrefix);
  const tok = await getGoogleOAuthToken(env);
  const map = new Map(all.map((f) => [String(f.folderId), f]));
  map.set(String(rootRecord.folderId), rootRecord);

  const descendants = collectFolderDescendants(rootRecord.folderId, all);
  const affected = [rootRecord, ...descendants];
  const failures = [];

  // Recompute effective visibility without mutating descendants' own published/locked flags
  for (const node of affected) {
    const nextVis = computeEffectiveStudentVisibility(node, map);
    const updated = {
      ...node,
      effectiveStudentVisible: nextVis,
      revision: Number(node.revision || 1) + 1,
      updatedAt: new Date().toISOString(),
      updatedBy: String(adminUid || '')
    };
    map.set(String(updated.folderId), updated);
    if (String(updated.folderId) === String(rootRecord.folderId)) {
      Object.assign(rootRecord, updated);
    }
    const sync = await writeAuthoritativeFolder(env, tok, updated, fetchImpl);
    if (sync.partialFailure) failures.push(...sync.failures);
  }

  return {
    operationId: opId,
    folder: rootRecord,
    updatedDescendants: descendants.length,
    revision: rootRecord.revision,
    syncStatus: failures.length === 0 ? 'synced' : 'partial',
    partialFailure: failures.length > 0,
    failures,
    atomic: false
  };
}

export async function setFolderPublishState(env, folderId, published, adminUid, fetchImpl = fetch) {
  const all = await listFolders(env, { isDeveloper: true }, fetchImpl);
  const src = all.find((f) => String(f.folderId) === String(folderId));
  if (!src) throw new Error('Folder not found');
  const updated = { ...src, published: Boolean(published), updatedAt: new Date().toISOString(), updatedBy: String(adminUid || '') };
  return propagateVisibilityToDescendants(env, updated, all, adminUid, published ? 'PUBLISH' : 'UNPUBLISH', fetchImpl);
}

export async function setFolderLockState(env, folderId, locked, adminUid, fetchImpl = fetch) {
  const all = await listFolders(env, { isDeveloper: true }, fetchImpl);
  const src = all.find((f) => String(f.folderId) === String(folderId));
  if (!src) throw new Error('Folder not found');
  const updated = { ...src, locked: Boolean(locked), updatedAt: new Date().toISOString(), updatedBy: String(adminUid || '') };
  return propagateVisibilityToDescendants(env, updated, all, adminUid, locked ? 'LOCK' : 'UNLOCK', fetchImpl);
}

/**
 * Safe cascade delete:
 *   1. Requires `confirmed === true`
 *   2. Revokes Student public visibility markers FIRST for root + all descendants (fail-closed)
 *   3. Deletes children BEFORE parents (reverse BFS order) to avoid orphan records
 *   4. Reports exact remainingIds & partialFailure (never claims cross-service atomicity)
 */
export async function deleteFolderCascade(env, folderId, { confirmed = false } = {}, fetchImpl = fetch) {
  invalidateFolderCache();
  if (confirmed !== true) {
    throw new Error('Deletion requires explicit confirmed: true');
  }
  const opId = makeOperationId('DELETE');
  const all = await listFolders(env, { isDeveloper: true }, fetchImpl);
  const target = all.find((f) => String(f.folderId) === String(folderId));
  if (!target) throw new Error('Folder not found');

  const descendants = collectFolderDescendants(target.folderId, all);
  // Delete children before parents (deepest first)
  const orderedToDelete = [...descendants.reverse(), target];
  const tok = await getGoogleOAuthToken(env);

  const failures = [];
  // Step 1: Revoke all public Student visibility markers immediately (fail-closed)
  for (const node of orderedToDelete) {
    const revoke = await syncMirrors(env, tok, { ...node, effectiveStudentVisible: false, deleting: true }, { removeCompletely: true }, fetchImpl);
    if (revoke.partialFailure) failures.push(...revoke.failures);
  }

  // Step 2: Delete authoritative Firestore records children-first
  let deletedCount = 0;
  const remainingIds = [];
  for (const node of orderedToDelete) {
    try {
      const r = await fetchImpl(`${firestoreBase(env)}/chapter_folders/${encodeURIComponent(node.folderId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${tok}` }
      });
      if (r.ok || r.status === 404) {
        deletedCount++;
      } else {
        remainingIds.push(node.folderId);
        failures.push({ target: 'firestore:chapter_folders', folderId: node.folderId, status: r.status });
      }
    } catch (e) {
      remainingIds.push(node.folderId);
      failures.push({ target: 'firestore:chapter_folders', folderId: node.folderId, error: String(e?.message || 'Delete failed') });
    }
  }

  return {
    operationId: opId,
    deletedFolderId: folderId,
    deletedCount,
    remainingIds,
    syncStatus: failures.length === 0 ? 'synced' : 'partial',
    partialFailure: failures.length > 0 || remainingIds.length > 0,
    failures,
    atomic: false
  };
}
