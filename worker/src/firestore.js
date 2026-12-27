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

export async function listActiveDevices(env, { targetUids = null, platform = 'both' }) {
  const t = await getGoogleOAuthToken(env);
  const r = await fetch(`${base(env)}:runQuery`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'devices', allDescendants: true }], where: { fieldFilter: { field: { fieldPath: 'isActive' }, op: 'EQUAL', value: { booleanValue: true } } } } })
  });
  if (!r.ok) return [];
  const out = [];
  for (const row of await r.json()) {
    const f = row.document?.fields;
    const tok = f?.fcmToken?.stringValue || f?.fcmRegistrationToken?.stringValue;
    if (!tok) continue;
    const parts = row.document.name.split('/'), uid = parts[parts.length - 3], plat = f.platform?.stringValue || 'android';
    if (platform !== 'both' && plat !== platform) continue;
    if (targetUids && !targetUids.includes(uid)) continue;
    out.push({ uid, deviceId: f.deviceId?.stringValue || parts.at(-1), fcmToken: tok, platform: plat });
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
    targetAudience: { stringValue: String(logEntry.recipientType || 'all_users') },
    recipientType: { stringValue: String(logEntry.recipientType || 'all_users') },
    targetUid: { stringValue: String(logEntry.targetUid || '') },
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

  // 2. Permanent student-readable inbox record in notifications/{id}
  await fetch(`${base(env)}/notifications/${id}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: commonFields })
  }).catch(() => {});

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
  if (readRes && readRes.ok) {
    const rj = await readRes.json().catch(() => ({}));
    for (const doc of (rj.documents || [])) {
      const f = doc.fields || {};
      const nid = f.notificationId?.stringValue || doc.name.split('/').pop();
      if (f.read?.booleanValue === true) {
        readMap.set(nid, f.readAt?.timestampValue || '');
      }
    }
  }

  const items = [];
  if (notifRes.ok) {
    const nj = await notifRes.json().catch(() => ({}));
    for (const doc of (nj.documents || [])) {
      const f = doc.fields || {};
      const docTargetUid = f.targetUid?.stringValue || '';
      if (docTargetUid && docTargetUid !== String(uid || '')) continue;
      const nid = f.notificationId?.stringValue || doc.name.split('/').pop();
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
  const r = await fetch(`${base(env)}/userNotifications/${encodeURIComponent(uid)}/items/${encodeURIComponent(notificationId)}`, {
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
