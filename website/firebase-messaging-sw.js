importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');
importScripts('/firebase-config.js');

if (typeof EGD_FIREBASE_CONFIG !== 'undefined' && !firebase.apps.length) {
  firebase.initializeApp(EGD_FIREBASE_CONFIG);
}

const messaging = firebase.apps.length ? firebase.messaging() : null;
if (messaging) {
  messaging.onBackgroundMessage((payload) => {
    const data = payload.data || {};
    const title = (payload.notification && payload.notification.title) || data.title || 'EGD Drafting Studio';
    const body = (payload.notification && payload.notification.body) || data.body || 'New study material published!';
    const deepLink = data.deepLink || data.targetUrl || 'https://egd360drawing.web.app/';
    const tag = data.eventId || data.contentId || ('egd_' + Date.now());
    return self.registration.showNotification(title, {
      body,
      icon: '/favicon.ico',
      tag,
      renotify: false,
      data: { deepLink, targetChapterId: data.targetChapterId || '1', targetFolder: data.targetFolder || '' }
    });
  });
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification && event.notification.data && event.notification.data.deepLink) || 'https://egd360drawing.web.app/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith('https://egd360drawing.web.app') && 'focus' in client) {
          client.navigate(targetUrl).catch(() => {});
          return client.focus();
        }
      }
      if (clients.openWindow) return clients.openWindow(targetUrl);
    })
  );
});
