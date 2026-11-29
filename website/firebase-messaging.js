// EGD Drafting Studio v2.7.0 — Official Modular Firebase Installations + Cloud Messaging SDK
import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js';
import { getInstallations, getId } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-installations.js';
import { getMessaging, getToken, onMessage, isSupported } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging.js';

export const FIREBASE_CONFIG = window.EGD_FIREBASE_CONFIG || {
  apiKey: "AIzaSyDHcyWoN9dBwiYJZIwQPW-D87WqZDO5wQ4",
  authDomain: "gen-lang-client-0312185195.firebaseapp.com",
  databaseURL: "https://gen-lang-client-0312185195-default-rtdb.firebaseio.com",
  projectId: "gen-lang-client-0312185195",
  storageBucket: "gen-lang-client-0312185195.firebasestorage.app",
  messagingSenderId: "348975638533",
  appId: "1:348975638533:web:75a6f5ee02b76669e7546c"
};

export const VAPID_PUBLIC_KEY = window.EGD_VAPID_PUBLIC_KEY || "";

let _appInstance = null;
let _messagingInstance = null;

function ensureApp() {
  if (_appInstance) return _appInstance;
  _appInstance = getApps().length ? getApps()[0] : initializeApp(FIREBASE_CONFIG);
  return _appInstance;
}

export async function fetchWebInstallationId() {
  try {
    const installations = getInstallations(ensureApp());
    return await getId(installations);
  } catch (e) {
    return "";
  }
}

export async function initWebMessaging() {
  if (_messagingInstance) return _messagingInstance;
  try {
    const supported = await isSupported();
    if (!supported) return null;
    _messagingInstance = getMessaging(ensureApp());
    return _messagingInstance;
  } catch (err) {
    console.warn('[FCM Web] Messaging unsupported:', err);
    return null;
  }
}

export async function fetchWebFcmToken() {
  const messaging = await initWebMessaging();
  if (!messaging) return { ok: false, reason: 'unsupported_browser' };
  const vapidKey = window.EGD_VAPID_PUBLIC_KEY || VAPID_PUBLIC_KEY;
  if (!vapidKey || vapidKey.includes('YOUR_')) {
    return { ok: false, reason: 'missing_vapid_public_key' };
  }
  const swReg = ('serviceWorker' in navigator)
    ? await navigator.serviceWorker.register('./firebase-messaging-sw.js').catch(() => undefined)
    : undefined;
  const fid = await fetchWebInstallationId();
  const token = await getToken(messaging, {
    vapidKey,
    serviceWorkerRegistration: swReg
  });
  if (!token) return { ok: false, reason: 'no_token_returned', firebaseInstallationId: fid };
  return { ok: true, token, fcmRegistrationToken: token, firebaseInstallationId: fid };
}

export async function listenForegroundMessages(onPayload) {
  const messaging = await initWebMessaging();
  if (!messaging) return () => {};
  return onMessage(messaging, (payload) => {
    if (typeof onPayload === 'function') onPayload(payload);
  });
}
