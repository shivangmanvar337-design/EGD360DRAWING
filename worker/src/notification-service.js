import { listActiveDevices, markTokenInvalid } from './firestore.js';
import { sendFcmV1Message } from './fcm-client.js';

export async function dispatchNotifications(env, p, deps = {}) {
  const sendFn = deps.sendFcmV1Message || sendFcmV1Message;
  const listDevsFn = deps.listActiveDevices || listActiveDevices;
  const markInvalidFn = deps.markTokenInvalid || markTokenInvalid;

  const platform = p.platform || 'both';
  const rawUid = String(p.targetUid || p.selectedUid || p.uid || p.studentUid || p.recipientUid || '').trim();
  const hasSingleTargetUid = Boolean(rawUid) && rawUid.toLowerCase() !== 'all';
  const rawAudience = String(p.audience || p.targetAudience || p.recipientType || '').trim().toLowerCase();
  const explicitSelectedList = Array.isArray(p.targetUids)
    ? p.targetUids.map((x) => String(x || '').trim()).filter((x) => x && x.toLowerCase() !== 'all')
    : null;

  let audience = 'all';
  if (rawAudience === 'individual' || rawAudience === 'user' || rawAudience === 'single') {
    audience = 'individual';
  } else if (rawAudience === 'selected' || rawAudience === 'selected_users') {
    audience = 'selected';
  } else if (rawAudience === 'topic' || rawAudience.startsWith('topic_')) {
    audience = 'topic';
  } else if (hasSingleTargetUid && !explicitSelectedList) {
    audience = 'individual';
  } else if (Array.isArray(p.targetUids)) {
    audience = explicitSelectedList.length === 1 ? 'individual' : 'selected';
  } else if (rawAudience === 'all' || rawAudience === 'all_users' || rawAudience === 'all_students' || !rawAudience) {
    audience = 'all';
  } else {
    audience = rawAudience;
  }

  const isTargeted = audience === 'individual' || audience === 'selected';
  let sent = 0, failed = 0, invalidTokenCount = 0;
  let topicSent = false, topicError = '', topicErrorCode = '';
  const failureSamples = [];

  function recordFailure(code, message) {
    if (failureSamples.length < 5) {
      failureSamples.push({ code: String(code || 'FCM_ERROR'), message: String(message || 'Delivery failed') });
    }
  }

  // Validate individual/selected recipient UIDs BEFORE any topic broadcast or Firestore scan
  let uids = null;
  if (audience === 'individual') {
    const cleanTargetUid = hasSingleTargetUid
      ? rawUid
      : (explicitSelectedList && explicitSelectedList.length === 1 ? explicitSelectedList[0] : '');
    if (!cleanTargetUid) {
      return {
        total: 0,
        totalRecipients: 0,
        sent: 0,
        failed: 0,
        invalidTokenCount: 0,
        successCount: 0,
        failureCount: 0,
        topic: null,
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
  } else if (audience === 'selected') {
    const cleanList = explicitSelectedList !== null
      ? explicitSelectedList
      : (hasSingleTargetUid ? [rawUid] : []);
    if (cleanList.length === 0) {
      return {
        total: 0,
        totalRecipients: 0,
        sent: 0,
        failed: 0,
        invalidTokenCount: 0,
        successCount: 0,
        failureCount: 0,
        topic: null,
        topicSent: false,
        topicError: null,
        topicErrorCode: '',
        errorCode: 'MISSING_TARGET_UIDS',
        failureReason: 'targetUids is required for selected notifications.',
        failureSamples: [],
        deliveryNote: 'No recipient UIDs provided.'
      };
    }
    uids = [...new Set(cleanList)];
  }

  // Broadcast to primary 'all_users' topic ONLY when intentionally broadcasting (never for targeted UIDs)
  if (!isTargeted && (audience === 'topic' || (audience === 'all' && (platform === 'android' || platform === 'both')))) {
    const customTopicFromAud = rawAudience.startsWith('topic_') ? String(p.audience || p.targetAudience || '').trim().replace(/^topic_/i, '') : '';
    const primaryTopic = p.topic || customTopicFromAud || 'all_users';
    const tr = await sendFn(env, {
      topic: primaryTopic,
      targetUid: 'all',
      recipientType: 'all_users',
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

  // Hard invariant: never fall back to querying all users if audience is not 'all'
  if (audience !== 'all' && (!Array.isArray(uids) || uids.length === 0)) {
    return {
      total: 0,
      totalRecipients: 0,
      sent: 0,
      failed: 0,
      invalidTokenCount: 0,
      successCount: 0,
      failureCount: 0,
      topic: null,
      topicSent: false,
      topicError: null,
      topicErrorCode: '',
      errorCode: 'MISSING_TARGET_UID',
      failureReason: 'Refused to query all users without explicit broadcast audience.',
      failureSamples: [],
      deliveryNote: 'Target validation prevented broadcast.'
    };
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
    if (isTargeted && !uids.includes(String(d && d.uid || '').trim())) continue;
    seenTokens.add(tok);
    uniqueDevs.push(d);
  }

  for (let i = 0; i < uniqueDevs.length; i += 10) {
    await Promise.all(uniqueDevs.slice(i, i + 10).map(async (d) => {
      const r = await sendFn(env, {
        token: d.fcmToken,
        targetUid: isTargeted ? d.uid : 'all',
        recipientType: isTargeted ? 'individual' : 'all_users',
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
        if (isDefinitelyInvalidToken && d.deviceId && d.deviceId !== 'user_doc' && d.deviceId !== 'student_doc') {
          invalidTokenCount++;
          await markInvalidFn(env, d.uid, d.deviceId);
        }
      }
    }));
  }

  const totalRecipients = uniqueDevs.length + ((!isTargeted && audience === 'all' && (platform === 'android' || platform === 'both')) ? 1 : 0);
  const primaryErr = failureSamples[0] || { code: '', message: '' };

  return {
    total: totalRecipients,
    totalRecipients,
    sent,
    failed,
    invalidTokenCount,
    successCount: sent,
    failureCount: failed,
    topic: isTargeted ? null : (p.topic || 'all_users'),
    topicSent,
    topicError: topicError || null,
    topicErrorCode,
    errorCode: primaryErr.code,
    failureReason: primaryErr.message,
    failureSamples,
    deliveryNote: 'FCM HTTP v1 acceptance count (distinct from end-device OS display receipt).'
  };
}
