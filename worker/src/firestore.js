import { getGoogleOAuthToken } from './firebase-token.js';
const base = (env) => `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID || 'gen-lang-client-0312185195'}/databases/${env.FIRESTORE_DATABASE_ID}/documents`;

export async function upsertUserDevice(env, uid, d) {
  const t = await getGoogleOAuthToken(env), now = new Date().toISOString();
  const tok = d.fcmToken || d.fcmRegistrationToken || '';
  const fid = d.fid || d.firebaseInstallationId || '';
  const docUrl = `${base(env)}/users/${uid}/devices/${d.deviceId}`;
  const existing = await fetch(docUrl, { headers: { Authorization: `Bearer ${t}` } });
  const exists = existing.ok;
  const fields = {
    deviceId: { stringValue: d.deviceId },
    fid: { stringValue: fid },
    fcmToken: { stringValue: tok },
    platform: { stringValue: d.platform || 'android' },
    deviceName: { stringValue: d.deviceName || '' },
    appVersion: { stringValue: d.appVersion || '3.9.4' },
    updatedAt: { timestampValue: now },
    isActive: { booleanValue: true },
    notificationEnabled: { booleanValue: true },
    tokenStatus: { stringValue: 'active' }
  };
  if (!exists) fields.createdAt = { timestampValue: now };
  const mask = Object.keys(fields).map(k => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join('&');
  const r = await fetch(`${docUrl}?${mask}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields })
  });
  return r.ok;
}

export async function deactivateUserDevice(env, uid, deviceId) {
  const t = await getGoogleOAuthToken(env), now = new Date().toISOString();
  const r = await fetch(`${base(env)}/users/${uid}/devices/${deviceId}?updateMask.fieldPaths=isActive&updateMask.fieldPaths=notificationEnabled&updateMask.fieldPaths=tokenStatus&updateMask.fieldPaths=updatedAt`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { isActive: { booleanValue: false }, notificationEnabled: { booleanValue: false }, tokenStatus: { stringValue: 'logged_out' }, updatedAt: { timestampValue: now } } })
  });
  return r.ok;
}

function extractDeviceEntry(uid, deviceId, f, targetPlatform) {
  if (!f || typeof f !== 'object') return null;
  if (f.isActive?.booleanValue === false) return null;
  if (f.notificationEnabled?.booleanValue === false) return null;
  const tokStatus = String(f.tokenStatus?.stringValue || '').trim().toLowerCase();
  if (tokStatus === 'invalid' || tokStatus === 'logged_out') return null;
  const tok = String(
    f.fcmToken?.stringValue ||
    f.fcmRegistrationToken?.stringValue ||
    f.token?.stringValue ||
    ''
  ).trim();
  if (!tok) return null;
  const plat = String(f.platform?.stringValue || 'android').trim().toLowerCase() || 'android';
  if (targetPlatform !== 'both' && plat !== targetPlatform) return null;
  return { uid, deviceId: f.deviceId?.stringValue || deviceId, fcmToken: tok, platform: plat };
}

export async function listActiveDevices(env, { targetUids = null, platform = 'both' }) {
  const t = await getGoogleOAuthToken(env);
  if (Array.isArray(targetUids)) {
    const cleanUids = [...new Set(
      targetUids.map((x) => String(x || '').trim()).filter((x) => x && x.toLowerCase() !== 'all')
    )];
    if (cleanUids.length === 0) return [];
    const seenTokens = new Set();
    const out = [];
    for (const uid of cleanUids) {
      const encUid = encodeURIComponent(uid);
      const [devRes, userRes, studentRes] = await Promise.all([
        fetch(`${base(env)}/users/${encUid}/devices?pageSize=50`, { headers: { Authorization: `Bearer ${t}` } }).catch(() => ({ ok: false })),
        fetch(`${base(env)}/users/${encUid}`, { headers: { Authorization: `Bearer ${t}` } }).catch(() => ({ ok: false })),
        fetch(`${base(env)}/students/${encUid}`, { headers: { Authorization: `Bearer ${t}` } }).catch(() => ({ ok: false }))
      ]);
      if (devRes && devRes.ok) {
        const dj = await devRes.json().catch(() => ({}));
        for (const doc of (dj.documents || [])) {
          const entry = extractDeviceEntry(uid, String(doc.name || '').split('/').pop(), doc.fields, platform);
          if (entry && !seenTokens.has(entry.fcmToken)) {
            seenTokens.add(entry.fcmToken);
            out.push(entry);
          }
        }
      }
      if (userRes && userRes.ok) {
        const uj = await userRes.json().catch(() => ({}));
        const entry = extractDeviceEntry(uid, 'user_doc', uj.fields, platform);
        if (entry && !seenTokens.has(entry.fcmToken)) {
          seenTokens.add(entry.fcmToken);
          out.push(entry);
        }
      }
      if (studentRes && studentRes.ok) {
        const sj = await studentRes.json().catch(() => ({}));
        const entry = extractDeviceEntry(uid, 'student_doc', sj.fields, platform);
        if (entry && !seenTokens.has(entry.fcmToken)) {
          seenTokens.add(entry.fcmToken);
          out.push(entry);
        }
      }
    }
    return out;
  }

  // Only executed for intentional global broadcasts (targetUids === null)
  const r = await fetch(`${base(env)}:runQuery`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'devices', allDescendants: true }], where: { fieldFilter: { field: { fieldPath: 'isActive' }, op: 'EQUAL', value: { booleanValue: true } } } } })
  });
  if (!r.ok) return [];
  const out = [];
  for (const row of await r.json()) {
    const f = row.document?.fields;
    const parts = String(row.document?.name || '').split('/');
    const uid = parts[parts.length - 3];
    const entry = extractDeviceEntry(uid, parts.at(-1), f, platform);
    if (entry) out.push(entry);
  }
  return out;
}

export async function markTokenInvalid(env, uid, deviceId) {
  const t = await getGoogleOAuthToken(env), now = new Date().toISOString();
  await fetch(`${base(env)}/users/${uid}/devices/${deviceId}?updateMask.fieldPaths=isActive&updateMask.fieldPaths=tokenStatus&updateMask.fieldPaths=notificationEnabled&updateMask.fieldPaths=updatedAt`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { isActive: { booleanValue: false }, tokenStatus: { stringValue: 'invalid' }, notificationEnabled: { booleanValue: false }, updatedAt: { timestampValue: now } } })
  }).catch(() => {});
}

export async function writeNotificationLog(env, logEntry) {
  const t = await getGoogleOAuthToken(env), now = new Date().toISOString();
  const id = 'notif_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  const recipientType = String(logEntry.recipientType || logEntry.targetAudience || 'all_users');
  const recLower = recipientType.toLowerCase();
  const rawTargetUid = String(logEntry.targetUid || '').trim();
  const targetUidsList = Array.isArray(logEntry.targetUids)
    ? [...new Set(logEntry.targetUids.map((x) => String(x || '').trim()).filter((x) => x && x.toLowerCase() !== 'all'))]
    : [];
  const isIndividual = ['individual', 'user', 'single'].includes(recLower) || (rawTargetUid && rawTargetUid.toLowerCase() !== 'all' && targetUidsList.length <= 1);
  const isSelected = ['selected', 'selected_users'].includes(recLower) || targetUidsList.length > 1;
  const isTargeted = isIndividual || isSelected;
  const recipientUids = isTargeted
    ? [...new Set([...(rawTargetUid && rawTargetUid.toLowerCase() !== 'all' ? [rawTargetUid] : []), ...targetUidsList])]
    : [];
  const effectiveAud = isSelected && recipientUids.length > 1 ? 'selected_users' : (isTargeted ? 'individual' : recipientType);
  const effectiveTargetUid = isTargeted ? (recipientUids.length === 1 ? recipientUids[0] : '') : 'all';

  const commonFields = {
    notificationId: { stringValue: id },
    title: { stringValue: String(logEntry.title || '') },
    message: { stringValue: String(logEntry.message || '') },
    imageUrl: { stringValue: String(logEntry.imageUrl || '') },
    targetUrl: { stringValue: String(logEntry.deepLink || logEntry.targetUrl || '') },
    targetChapterId: { stringValue: String(logEntry.targetChapterId || '1') },
    targetFolder: { stringValue: String(logEntry.targetFolder || '') },
    folderId: { stringValue: String(logEntry.folderId || '') },
    category: { stringValue: String(logEntry.category || 'General Announcements') },
    targetPlatform: { stringValue: String(logEntry.targetPlatform || 'both') },
    targetAudience: { stringValue: effectiveAud },
    recipientType: { stringValue: effectiveAud },
    targetUid: { stringValue: effectiveTargetUid },
    createdAt: { timestampValue: now },
    createdBy: { stringValue: String(logEntry.createdBy || '') },
    status: { stringValue: String(logEntry.status || 'fcm_accepted') },
    totalRecipients: { integerValue: String(logEntry.totalRecipients ?? ((Number(logEntry.successCount || 0)) + (Number(logEntry.failureCount || 0)))) },
    successCount: { integerValue: String(logEntry.successCount || 0) },
    failureCount: { integerValue: String(logEntry.failureCount || 0) },
    invalidTokenCount: { integerValue: String(logEntry.invalidTokenCount || 0) },
    errorCode: { stringValue: String(logEntry.errorCode || '') },
    failureReason: { stringValue: String(logEntry.failureReason || '') }
  };

  // 1. Admin audit log in notificationLogs/{id}
  await fetch(`${base(env)}/notificationLogs/${id}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: commonFields })
  }).catch(() => {});

  if (isTargeted) {
    // 2a. Private direct notification strictly inside each recipient's inbox (never leaked to global /notifications)
    await Promise.all(recipientUids.map((rUid) =>
      fetch(`${base(env)}/userNotifications/${encodeURIComponent(rUid)}/items/${id}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fields: {
            ...commonFields,
            targetAudience: { stringValue: 'individual' },
            recipientType: { stringValue: 'individual' },
            targetUid: { stringValue: rUid },
            read: { booleanValue: false },
            isDirectMessage: { booleanValue: true }
          }
        })
      }).catch(() => {})
    ));
  } else {
    // 2b. Permanent student-readable broadcast inbox record in notifications/{id}
    await fetch(`${base(env)}/notifications/${id}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: commonFields })
    }).catch(() => {});
  }

  return id;
}

export async function listPermanentNotifications(env, uid, limit = 50) {
  const t = await getGoogleOAuthToken(env);
  const [notifRes, readRes] = await Promise.all([
    fetch(`${base(env)}/notifications?pageSize=${limit}`, { headers: { Authorization: `Bearer ${t}` } }),
    uid
      ? fetch(`${base(env)}/userNotifications/${encodeURIComponent(uid)}/items?pageSize=200`, { headers: { Authorization: `Bearer ${t}` } })
      : Promise.resolve({ ok: false })
  ]);

  const readMap = new Map();
  const directItems = [];
  if (readRes && readRes.ok) {
    const rj = await readRes.json().catch(() => ({}));
    for (const doc of (rj.documents || [])) {
      const f = doc.fields || {};
      const nid = f.notificationId?.stringValue || doc.name.split('/').pop();
      if (f.read?.booleanValue === true) {
        readMap.set(nid, f.readAt?.timestampValue || '');
      }
      const isDirect = Boolean(
        f.title?.stringValue &&
        (f.isDirectMessage?.booleanValue === true ||
          f.targetAudience?.stringValue === 'individual' ||
          f.recipientType?.stringValue === 'individual')
      );
      if (isDirect) {
        const directTargetUid = String(f.targetUid?.stringValue || uid || '').trim();
        if (directTargetUid && directTargetUid.toLowerCase() !== 'all' && directTargetUid !== String(uid || '')) {
          continue;
        }
        directItems.push({
          notificationId: nid,
          title: f.title?.stringValue || 'Announcement',
          message: f.message?.stringValue || '',
          imageUrl: f.imageUrl?.stringValue || '',
          targetUrl: f.targetUrl?.stringValue || '',
          targetChapterId: f.targetChapterId?.stringValue || '1',
          targetFolder: f.targetFolder?.stringValue || '',
          folderId: f.folderId?.stringValue || '',
          category: f.category?.stringValue || 'General Announcements',
          recipientType: 'individual',
          targetUid: directTargetUid,
          createdAt: f.createdAt?.timestampValue || '',
          status: f.status?.stringValue || 'fcm_accepted',
          read: f.read?.booleanValue === true,
          readAt: f.read?.booleanValue === true ? (f.readAt?.timestampValue || null) : null
        });
      }
    }
  }

  const items = [];
  const seenIds = new Set();
  for (const item of directItems) {
    if (!seenIds.has(item.notificationId)) {
      seenIds.add(item.notificationId);
      items.push(item);
    }
  }
  if (notifRes.ok) {
    const nj = await notifRes.json().catch(() => ({}));
    for (const doc of (nj.documents || [])) {
      const f = doc.fields || {};
      const nid = f.notificationId?.stringValue || doc.name.split('/').pop();
      if (seenIds.has(nid)) continue;
      // Strict isolation: only include records where targetUid === currentUser.uid or intentional broadcast ('all')
      const docAud = String(f.targetAudience?.stringValue || '').trim().toLowerCase();
      const docRecType = String(f.recipientType?.stringValue || '').trim().toLowerCase();
      const docTargetUid = String(f.targetUid?.stringValue || '').trim();
      const isTargetedAudience =
        ['individual', 'user', 'single', 'selected', 'selected_users'].includes(docAud) ||
        ['individual', 'user', 'single', 'selected', 'selected_users'].includes(docRecType);
      const isBroadcastUid = !docTargetUid || docTargetUid.toLowerCase() === 'all';
      if (isTargetedAudience) {
        if (!uid || docTargetUid !== String(uid)) continue;
      } else if (!isBroadcastUid && docTargetUid !== String(uid || '')) {
        continue;
      }
      seenIds.add(nid);
      items.push({
        notificationId: nid,
        title: f.title?.stringValue || 'Announcement',
        message: f.message?.stringValue || '',
        imageUrl: f.imageUrl?.stringValue || '',
        targetUrl: f.targetUrl?.stringValue || '',
        targetChapterId: f.targetChapterId?.stringValue || '1',
        targetFolder: f.targetFolder?.stringValue || '',
        folderId: f.folderId?.stringValue || '',
        category: f.category?.stringValue || 'General Announcements',
        recipientType: f.recipientType?.stringValue || 'all_users',
        targetUid: docTargetUid || 'all',
        createdAt: f.createdAt?.timestampValue || '',
        status: f.status?.stringValue || 'fcm_accepted',
        read: readMap.has(nid),
        readAt: readMap.get(nid) || null
      });
    }
  }
  items.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return items;
}

export async function markNotificationReadForUser(env, uid, notificationId) {
  const t = await getGoogleOAuthToken(env), now = new Date().toISOString();
  const mask = 'updateMask.fieldPaths=notificationId&updateMask.fieldPaths=read&updateMask.fieldPaths=readAt&updateMask.fieldPaths=updatedAt';
  const r = await fetch(`${base(env)}/userNotifications/${encodeURIComponent(uid)}/items/${encodeURIComponent(notificationId)}?${mask}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fields: {
        notificationId: { stringValue: String(notificationId) },
        read: { booleanValue: true },
        readAt: { timestampValue: now },
        updatedAt: { timestampValue: now }
      }
    })
  });
  return r.ok;
}
