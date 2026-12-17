import { listActiveDevices, markTokenInvalid } from './firestore.js';
import { sendFcmV1Message } from './fcm-client.js';

export async function dispatchNotifications(env, p) {
  const platform = p.platform || 'both';
  const audience = p.audience || 'all';
  let sent = 0, failed = 0, topicSent = false, topicError = null;

  // Broadcast to primary 'all_users' topic (and explicit custom topic if provided)
  if (audience === 'topic' || (audience === 'all' && (platform === 'android' || platform === 'both'))) {
    const primaryTopic = p.topic || 'all_users';
    const tr = await sendFcmV1Message(env, {
      topic: primaryTopic,
      title: p.title,
      body: p.message,
      imageUrl: p.imageUrl,
      category: p.category,
      type: p.type,
      deepLink: p.deepLink,
      destination: p.destination || p.deepLink,
      notificationId: p.notificationId || p.eventId,
      chapterId: p.chapterId || p.targetChapterId,
      targetChapterId: p.targetChapterId || p.chapterId,
      folderId: p.folderId,
      targetFolder: p.targetFolder,
      contentId: p.contentId,
      platform: 'android'
    });
    if (tr.ok) {
      sent++;
      topicSent = true;
    } else {
      failed++;
      topicError = tr.data?.error?.message || `HTTP ${tr.status}`;
    }
    if (audience === 'topic') {
      return { total: 1, sent, failed, topic: primaryTopic, topicSent, topicError, successCount: sent, failureCount: failed };
    }
  }

  // Also dispatch to individual/selected/web device tokens stored in Firestore
  const uids = audience === 'individual' ? [p.targetUid] : (audience === 'selected' ? p.targetUids : null);
  const tokenPlatform = (audience === 'all' && topicSent && platform === 'both') ? 'web' : platform;
  const devs = (audience === 'all' && topicSent && platform === 'android')
    ? []
    : await listActiveDevices(env, { targetUids: uids, platform: tokenPlatform });

  for (let i = 0; i < devs.length; i += 10) {
    await Promise.all(devs.slice(i, i + 10).map(async (d) => {
      const r = await sendFcmV1Message(env, {
        token: d.fcmToken,
        title: p.title,
        body: p.message,
        imageUrl: p.imageUrl,
        category: p.category,
        type: p.type,
        deepLink: p.deepLink,
        destination: p.destination || p.deepLink,
        notificationId: p.notificationId || p.eventId,
        chapterId: p.chapterId || p.targetChapterId,
        targetChapterId: p.targetChapterId || p.chapterId,
        folderId: p.folderId,
        targetFolder: p.targetFolder,
        contentId: p.contentId,
        platform: d.platform
      });
      if (r.ok) sent++;
      else {
        failed++;
        const code = r.data?.error?.details?.[0]?.errorCode || r.data?.error?.status || '';
        if (['UNREGISTERED', 'INVALID_ARGUMENT', 'NOT_FOUND'].includes(code)) {
          await markTokenInvalid(env, d.uid, d.deviceId);
        }
      }
    }));
  }

  return {
    total: devs.length + (topicSent ? 1 : 0),
    sent,
    failed,
    successCount: sent,
    failureCount: failed,
    topic: p.topic || 'all_users',
    topicSent,
    topicError
  };
}
