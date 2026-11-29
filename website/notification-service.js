import { fetchWebFcmToken, listenForegroundMessages } from './firebase-messaging.js';
import { requestNotificationPermissionWithConsent } from './notification-permission.js';

export const WORKER_BACKEND_URL = window.EGD_FCM_WORKER_URL || 'https://shivangmanvar2009.egd360studio.workers.dev';

export function getWebDeviceId() {
  let id = localStorage.getItem('egd_web_device_id');
  if (!id) {
    id = 'web_' + Math.random().toString(36).slice(2, 12);
    localStorage.setItem('egd_web_device_id', id);
  }
  return id;
}

export async function registerWebDeviceWithWorker(idToken) {
  const perm = await requestNotificationPermissionWithConsent();
  if (perm !== 'granted') return { ok: false, reason: perm };
  const res = await fetchWebFcmToken();
  if (!res.ok) return res;
  const deviceId = getWebDeviceId();
  const resp = await fetch(`${WORKER_BACKEND_URL}/api/devices/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${idToken}` },
    body: JSON.stringify({
      deviceId,
      fid: res.firebaseInstallationId || '',
      fcmToken: res.token,
      platform: 'web',
      appVersion: '2.8.0',
      isActive: true,
      notificationEnabled: true
    })
  });
  return { ok: resp.ok, deviceId, fid: res.firebaseInstallationId || '' };
}

export { listenForegroundMessages };
