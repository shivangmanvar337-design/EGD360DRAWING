import { getGoogleOAuthToken } from './firebase-token.js';
import { dispatchNotifications } from './notification-service.js';
import { listPermanentNotifications } from './firestore.js';

const fsBase = (env) =>
  `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID || 'gen-lang-client-0312185195'}/databases/${env.FIRESTORE_DATABASE_ID}/documents`;

export async function setNotificationReadStatus(env, uid, notificationId, isRead) {
  const t = await getGoogleOAuthToken(env);
  const now = new Date().toISOString();
  const payload = JSON.stringify({
    fields: {
      notificationId: { stringValue: String(notificationId) },
      read: { booleanValue: Boolean(isRead) },
      readAt: { timestampValue: now },
      updatedAt: { timestampValue: now }
    }
  });
  const mask = 'updateMask.fieldPaths=notificationId&updateMask.fieldPaths=read&updateMask.fieldPaths=readAt&updateMask.fieldPaths=updatedAt';
  const [r1, r2] = await Promise.all([
    fetch(`${fsBase(env)}/userNotifications/${encodeURIComponent(uid)}/items/${encodeURIComponent(notificationId)}?${mask}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
      body: payload
    }),
    fetch(`${fsBase(env)}/user_notification_status/${encodeURIComponent(uid)}/items/${encodeURIComponent(notificationId)}?${mask}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
      body: payload
    })
  ]);
  return r1.ok || r2.ok;
}

export async function markAllNotificationsReadForUser(env, uid) {
  const items = await listPermanentNotifications(env, uid, 100);
  const unread = items.filter((x) => !x.read);
  let updated = 0;
  for (let i = 0; i < unread.length; i += 10) {
    const res = await Promise.all(
      unread.slice(i, i + 10).map((x) => setNotificationReadStatus(env, uid, x.notificationId, true).catch(() => false))
    );
    updated += res.filter(Boolean).length;
  }
  return { ok: true, updatedCount: updated };
}

export async function publishSharedNotificationEvent(env, {
  eventId,
  contentId = '',
  folderId = '',
  notificationType = 'CONTENT_UPDATE',
  title,
  message,
  category = 'Content Update',
  targetChapterId = '1',
  targetFolder = 'Sheet Questions',
  deepLink = 'https://egd360drawing.web.app/',
  createdBy = '',
  platform = 'both'
}) {
  const t = await getGoogleOAuthToken(env);
  const cleanEventId = String(eventId || `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`).replace(/[^A-Za-z0-9._-]/g, '_');
  const existing = await fetch(`${fsBase(env)}/app_notifications/${encodeURIComponent(cleanEventId)}`, {
    headers: { Authorization: `Bearer ${t}` }
  });
  if (existing.ok) {
    return { ok: true, duplicatePrevented: true, eventId: cleanEventId, notificationTriggered: false };
  }

  const report = await dispatchNotifications(env, {
    title,
    message,
    platform,
    audience: 'all',
    topic: 'all_users',
    notificationId: cleanEventId,
    type: notificationType,
    chapterId: targetChapterId,
    folderId,
    targetChapterId,
    targetFolder,
    contentId: contentId || cleanEventId,
    destination: deepLink,
    deepLink
  });

  const now = new Date().toISOString();
  const status = report.failureCount > 0 && report.successCount === 0
    ? 'failed'
    : (report.failureCount > 0 ? 'partial_fcm_accepted' : 'fcm_accepted');

  const fields = {
    notificationId: { stringValue: cleanEventId },
    eventId: { stringValue: cleanEventId },
    contentId: { stringValue: String(contentId || cleanEventId) },
    folderId: { stringValue: String(folderId || '') },
    type: { stringValue: String(notificationType || category) },
    title: { stringValue: String(title || 'EGD Update') },
    message: { stringValue: String(message || '') },
    category: { stringValue: String(category) },
    targetChapterId: { stringValue: String(targetChapterId || '1') },
    targetFolder: { stringValue: String(targetFolder || '') },
    targetUrl: { stringValue: String(deepLink || 'https://egd360drawing.web.app/') },
    targetPlatform: { stringValue: String(platform) },
    targetAudience: { stringValue: 'all' },
    recipientType: { stringValue: 'all_users' },
    targetUid: { stringValue: 'all' },
    createdAt: { timestampValue: now },
    createdBy: { stringValue: String(createdBy || '') },
    status: { stringValue: status },
    totalRecipients: { integerValue: String(report.totalRecipients ?? report.total ?? 0) },
    successCount: { integerValue: String(report.successCount || 0) },
    failureCount: { integerValue: String(report.failureCount || 0) },
    invalidTokenCount: { integerValue: String(report.invalidTokenCount || 0) },
    errorCode: { stringValue: String(report.errorCode || report.topicErrorCode || '') },
    failureReason: { stringValue: String(report.failureReason || report.topicError || '') }
  };

  await Promise.all([
    fetch(`${fsBase(env)}/app_notifications/${encodeURIComponent(cleanEventId)}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields })
    }),
    fetch(`${fsBase(env)}/notifications/${encodeURIComponent(cleanEventId)}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields })
    }),
    fetch(`${fsBase(env)}/notificationLogs/${encodeURIComponent(cleanEventId)}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields })
    })
  ]).catch(() => {});

  return { ok: true, duplicatePrevented: false, eventId: cleanEventId, notificationTriggered: true, status, report };
}

export async function listAdminNotificationsWithLogs(env, limit = 50) {
  const t = await getGoogleOAuthToken(env);
  const r = await fetch(`${fsBase(env)}/notificationLogs?pageSize=${limit}`, {
    headers: { Authorization: `Bearer ${t}` }
  });
  if (!r.ok) return [];
  const data = await r.json().catch(() => ({}));
  const out = (data.documents || []).map((doc) => {
    const f = doc.fields || {};
    return {
      notificationId: f.notificationId?.stringValue || doc.name.split('/').pop(),
      eventId: f.eventId?.stringValue || f.notificationId?.stringValue || doc.name.split('/').pop(),
      contentId: f.contentId?.stringValue || '',
      title: f.title?.stringValue || 'Announcement',
      message: f.message?.stringValue || '',
      category: f.category?.stringValue || 'General Announcements',
      targetChapterId: f.targetChapterId?.stringValue || '1',
      targetPlatform: f.targetPlatform?.stringValue || 'both',
      recipientType: f.recipientType?.stringValue || f.targetAudience?.stringValue || 'all_users',
      targetAudience: f.targetAudience?.stringValue || f.recipientType?.stringValue || 'all_users',
      targetUid: f.targetUid?.stringValue || '',
      status: f.status?.stringValue || 'fcm_accepted',
      successCount: Number(f.successCount?.integerValue || 0),
      failureCount: Number(f.failureCount?.integerValue || 0),
      errorCode: f.errorCode?.stringValue || '',
      failureReason: f.failureReason?.stringValue || '',
      createdAt: f.createdAt?.timestampValue || '',
      failedDeliveries: []
    };
  });
  out.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return out;
}
