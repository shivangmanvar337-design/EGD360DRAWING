import { listActiveDevices, markTokenInvalid } from './firestore.js';
import { sendFcmV1Message } from './fcm-client.js';

export async function dispatchNotifications(env, p, deps = {}) {
  const sendFn = deps.sendFcmV1Message || sendFcmV1Message;
  const listDevsFn = deps.listActiveDevices || listActiveDevices;
  const markInvalidFn = deps.markTokenInvalid || markTokenInvalid;

  const platform = p.platform || 'both';
  const audience = p.audience || 'all';
  let sent = 0, failed = 0, invalidTokenCount = 0;
  let topicSent = false, topicError = '', topicErrorCode = '';
  const failureSamples = [];

  function recordFailure(code, message) {
    if (failureSamples.length < 5) {
      failureSamples.push({ code: String(code || 'FCM_ERROR'), message: String(message || 'Delivery failed') });
    }
  }

  // Broadcast to primary 'all_users' topic (and explicit custom topic if provided)
  if (audience === 'topic' || (audience === 'all' && (platform === 'android' || platform === 'both'))) {
    const primaryTopic = p.topic || 'all_users';
    const tr = await sendFn(env, {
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
      topicErrorCode = tr.errorCode || `HTTP_${tr.status || 0}`;
      topicError = tr.errorMessage || tr.data?.error?.message || `HTTP ${tr.status}`;
      recordFailure(topicErrorCode, topicError);
    }
    if (audience === 'topic') {
      return {
        total: 1,
        totalRecipients: 1,
        sent,
        failed,
        invalidTokenCount: 0,
        topic: primaryTopic,
        topicSent,
        topicError: topicError || null,
        topicErrorCode,
        errorCode: topicErrorCode,
        failureReason: topicError,
        successCount: sent,
        failureCount: failed,
        deliveryNote: 'FCM HTTP v1 acceptance count (distinct from end-device OS display receipt).'
      };
    }
  }

  // Also dispatch to individual/selected/web device tokens stored in Firestore
  let uids = null;
  if (audience === 'individual') {
    const cleanTargetUid = String(p.targetUid || '').trim();
    if (!cleanTargetUid) {
      return {
        total: 0,
        totalRecipients: 0,
        sent: 0,
        failed: 0,
        invalidTokenCount: 0,
        successCount: 0,
        failureCount: 0,
        topic: p.topic || 'all_users',
        topicSent: false,
        topicError: null,
        topicErrorCode: '',
        errorCode: 'MISSING_TARGET_UID',
        failureReason: 'targetUid is required for individual notifications.',
        failureSamples: [],
        deliveryNote: 'No recipient UID provided.'
      };
    }
    uids = [cleanTargetUid];
  } else if (audience === 'selected' || audience === 'selected_users') {
    const cleanList = Array.isArray(p.targetUids)
      ? p.targetUids.map((x) => String(x || '').trim()).filter(Boolean)
      : (String(p.targetUid || '').trim() ? [String(p.targetUid || '').trim()] : []);
    if (cleanList.length === 0) {
      return {
        total: 0,
        totalRecipients: 0,
        sent: 0,
        failed: 0,
        invalidTokenCount: 0,
        successCount: 0,
        failureCount: 0,
        topic: p.topic || 'all_users',
        topicSent: false,
        topicError: null,
        topicErrorCode: '',
        errorCode: 'MISSING_TARGET_UIDS',
        failureReason: 'targetUids is required for selected notifications.',
        failureSamples: [],
        deliveryNote: 'No recipient UIDs provided.'
      };
    }
    uids = cleanList;
  }
  const tokenPlatform = (audience === 'all' && topicSent && platform === 'both') ? 'web' : platform;
  const devs = (audience === 'all' && topicSent && platform === 'android')
    ? []
    : await listDevsFn(env, { targetUids: uids, platform: tokenPlatform });

  // Deduplicate tokens so the same device never receives duplicate requests
  const seenTokens = new Set();
  const uniqueDevs = [];
  for (const d of devs) {
    const tok = String(d && d.fcmToken || '').trim();
    if (!tok || seenTokens.has(tok)) continue;
    seenTokens.add(tok);
    uniqueDevs.push(d);
  }

  for (let i = 0; i < uniqueDevs.length; i += 10) {
    await Promise.all(uniqueDevs.slice(i, i + 10).map(async (d) => {
      const r = await sendFn(env, {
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
      if (r.ok) {
        sent++;
      } else {
        failed++;
        const code = r.errorCode || r.data?.error?.details?.[0]?.errorCode || r.data?.error?.status || `HTTP_${r.status || 0}`;
        const msg = r.errorMessage || r.data?.error?.message || `HTTP ${r.status}`;
        recordFailure(code, msg);
        // Only invalidate tokens that FCM explicitly confirms are UNREGISTERED / SENDER_ID_MISMATCH / malformed token
        const isDefinitelyInvalidToken = Boolean(
          r.isInvalidToken === true ||
          code === 'UNREGISTERED' ||
          code === 'SENDER_ID_MISMATCH' ||
          (code === 'INVALID_ARGUMENT' && /registration token|not a valid fcm/i.test(msg))
        );
        if (isDefinitelyInvalidToken) {
          invalidTokenCount++;
          await markInvalidFn(env, d.uid, d.deviceId);
        }
      }
    }));
  }

  const totalRecipients = uniqueDevs.length + ((audience === 'all' && (platform === 'android' || platform === 'both')) ? 1 : 0);
  const primaryErr = failureSamples[0] || { code: '', message: '' };

  return {
    total: totalRecipients,
    totalRecipients,
    sent,
    failed,
    invalidTokenCount,
    successCount: sent,
    failureCount: failed,
    topic: p.topic || 'all_users',
    topicSent,
    topicError: topicError || null,
    topicErrorCode,
    errorCode: primaryErr.code,
    failureReason: primaryErr.message,
    failureSamples,
    deliveryNote: 'FCM HTTP v1 acceptance count (distinct from end-device OS display receipt).'
  };
}
