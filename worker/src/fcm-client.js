import { getGoogleOAuthToken } from './firebase-token.js';

const FCM_SCOPE = ['https://www.googleapis.com/auth/firebase.messaging'];
const TRANSIENT_FCM_CODES = new Set(['UNAVAILABLE', 'INTERNAL', 'QUOTA_EXCEEDED', 'RESOURCE_EXHAUSTED']);

function extractFcmError(status, data) {
  const err = data && data.error ? data.error : {};
  let errorCode = String(err.status || '').toUpperCase();
  if (Array.isArray(err.details)) {
    for (const d of err.details) {
      if (d && d.errorCode) {
        errorCode = String(d.errorCode).toUpperCase();
        break;
      }
    }
  }
  const errorMessage = String(err.message || (status ? `HTTP ${status}` : 'FCM request failed')).slice(0, 260);
  const msgLower = errorMessage.toLowerCase();
  const isInvalidToken =
    errorCode === 'UNREGISTERED' ||
    errorCode === 'SENDER_ID_MISMATCH' ||
    (errorCode === 'INVALID_ARGUMENT' && (msgLower.includes('registration token') || msgLower.includes('not a valid fcm')));
  const isTransient =
    !isInvalidToken && (status === 429 || status >= 500 || status === 0 || TRANSIENT_FCM_CODES.has(errorCode));
  return { errorCode: errorCode || `HTTP_${status || 0}`, errorMessage, isInvalidToken, isTransient };
}

function sanitizeHttpsUrl(url, fallback = '') {
  const clean = String(url || '').trim();
  if (/^https:\/\/[^\s]+$/i.test(clean) && clean.length <= 2048) return clean;
  return fallback;
}

export async function sendFcmV1Message(
  env,
  { token, topic, targetUid, recipientType, title, body, imageUrl, category, type, deepLink, destination, targetChapterId, chapterId, targetFolder, folderId, contentId, notificationId, platform, maxRetries = 2 },
  fetchImpl = fetch
) {
  const cleanToken = String(token || '').trim();
  const cleanTopic = String(topic || '').trim();
  const cleanTargetUid = String(targetUid || '').trim();
  if (cleanTargetUid && cleanTargetUid.toLowerCase() !== 'all' && !cleanToken) {
    return {
      ok: false,
      status: 400,
      messageId: '',
      errorCode: 'REFUSED_TOPIC_FOR_INDIVIDUAL',
      errorMessage: 'Refused to send individual targetUid notification without a device token.',
      isInvalidToken: false,
      isTransient: false,
      attempts: 0,
      data: {}
    };
  }
  if (!cleanToken && !cleanTopic) {
    return {
      ok: false,
      status: 400,
      messageId: '',
      errorCode: 'MISSING_FCM_TARGET',
      errorMessage: 'FCM token or topic is required.',
      isInvalidToken: false,
      isTransient: false,
      attempts: 0,
      data: {}
    };
  }

  let at = '';
  try {
    at = await getGoogleOAuthToken(env, FCM_SCOPE);
  } catch (_) {
    at = await getGoogleOAuthToken(env);
  }
  const pid = String(env.FIREBASE_PROJECT_ID || 'gen-lang-client-0312185195').trim();
  const safeImage = sanitizeHttpsUrl(imageUrl, '');
  const safeDeepLink = sanitizeHttpsUrl(deepLink || destination, 'https://egd360drawing.web.app/');

  const resolvedTargetUid = cleanTargetUid || (cleanTopic ? 'all' : '');
  const resolvedRecipientType = String(recipientType || (cleanToken && cleanTargetUid && cleanTargetUid.toLowerCase() !== 'all' ? 'individual' : (cleanTopic ? 'all_users' : '')));

  const msg = {
    notification: {
      title: String(title || 'EGD Drafting Studio').slice(0, 120),
      body: String(body || '').slice(0, 400),
      ...(safeImage ? { image: safeImage } : {})
    },
    data: {
      title: String(title || 'EGD Drafting Studio').slice(0, 120),
      body: String(body || '').slice(0, 400),
      notificationId: String(notificationId || ''),
      type: String(type || category || 'GENERAL'),
      chapterId: String(chapterId || targetChapterId || '1'),
      targetChapterId: String(targetChapterId || chapterId || '1'),
      folderId: String(folderId || ''),
      targetFolder: String(targetFolder || ''),
      contentId: String(contentId || ''),
      category: String(category || 'General Announcements'),
      targetUid: resolvedTargetUid,
      recipientType: resolvedRecipientType,
      destination: safeDeepLink,
      deepLink: safeDeepLink,
      ...(safeImage ? { imageUrl: safeImage, image: safeImage } : {})
    }
  };
  if (cleanToken) msg.token = cleanToken;
  else if (cleanTopic) msg.topic = cleanTopic;

  if (!platform || platform === 'android' || platform === 'both') {
    msg.android = {
      priority: 'HIGH',
      notification: {
        channel_id: 'egd_push_channel',
        sound: 'default',
        ...(safeImage ? { image: safeImage } : {})
      }
    };
  }
  if (!platform || platform === 'web' || platform === 'both') {
    msg.webpush = {
      fcm_options: { link: safeDeepLink },
      ...(safeImage ? { notification: { image: safeImage } } : {})
    };
  }

  let attempts = 0;
  let lastResult = { ok: false, status: 0, messageId: '', errorCode: 'UNKNOWN', errorMessage: 'No attempt executed', isInvalidToken: false, attempts: 0, data: {} };

  while (attempts <= maxRetries) {
    attempts++;
    try {
      const r = await fetchImpl(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(pid)}/messages:send`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${at}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: msg })
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok) {
        return {
          ok: true,
          status: r.status,
          messageId: String(data.name || ''),
          errorCode: '',
          errorMessage: '',
          isInvalidToken: false,
          attempts,
          data
        };
      }
      const parsed = extractFcmError(r.status, data);
      lastResult = { ok: false, status: r.status, messageId: '', ...parsed, attempts, data };
      if (!parsed.isTransient || attempts > maxRetries) break;
    } catch (err) {
      lastResult = {
        ok: false,
        status: 0,
        messageId: '',
        errorCode: 'NETWORK_ERROR',
        errorMessage: String(err && err.message || 'Network error'),
        isInvalidToken: false,
        isTransient: true,
        attempts,
        data: {}
      };
      if (attempts > maxRetries) break;
    }
    const backoffMs = 150 * Math.pow(3, attempts - 1);
    await new Promise((res) => setTimeout(res, backoffMs));
  }
  return lastResult;
}
