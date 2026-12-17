import { getGoogleOAuthToken } from './firebase-token.js';

export async function sendFcmV1Message(env, { token, topic, title, body, imageUrl, category, type, deepLink, destination, targetChapterId, chapterId, targetFolder, folderId, contentId, notificationId, platform }) {
  const at = await getGoogleOAuthToken(env);
  const pid = env.FIREBASE_PROJECT_ID || 'gen-lang-client-0312185195';
  const msg = {
    notification: { title: String(title), body: String(body), ...(imageUrl ? { image: imageUrl } : {}) },
    data: {
      title: String(title),
      body: String(body),
      notificationId: String(notificationId || ''),
      type: String(type || category || 'GENERAL'),
      chapterId: String(chapterId || targetChapterId || '1'),
      targetChapterId: String(targetChapterId || chapterId || '1'),
      folderId: String(folderId || ''),
      targetFolder: String(targetFolder || ''),
      contentId: String(contentId || ''),
      category: String(category || 'General Announcements'),
      destination: String(destination || deepLink || 'https://egd360drawing.web.app/'),
      deepLink: String(deepLink || destination || 'https://egd360drawing.web.app/')
    }
  };
  if (token) msg.token = token;
  else if (topic) msg.topic = topic;

  if (!platform || platform === 'android' || platform === 'both') {
    msg.android = {
      priority: 'HIGH',
      notification: {
        channel_id: 'egd_push_channel',
        sound: 'default'
      }
    };
  }
  if (!platform || platform === 'web' || platform === 'both') {
    msg.webpush = {
      fcm_options: { link: deepLink || 'https://egd360drawing.web.app/' }
    };
  }

  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${pid}/messages:send`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${at}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: msg })
  });
  return { ok: r.ok, status: r.status, data: await r.json().catch(() => ({})) };
}
