// EGD Drafting Studio v2.6.0 — Firebase Cloud Messaging Background Service Worker
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyDHcyWoN9dBwiYJZIwQPW-D87WqZDO5wQ4",
  authDomain: "gen-lang-client-0312185195.firebaseapp.com",
  databaseURL: "https://gen-lang-client-0312185195-default-rtdb.firebaseio.com",
  projectId: "gen-lang-client-0312185195",
  storageBucket: "gen-lang-client-0312185195.firebasestorage.app",
  messagingSenderId: "348975638533",
  appId: "1:348975638533:web:75a6f5ee02b76669e7546c"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  // Prevent duplicate notification display when notification payload is already handled by FCM
  if (payload && payload.notification) return;
  const data = (payload && payload.data) || {};
  const title = data.title || 'EGD Drafting Studio';
  const body = data.body || 'New Engineering Graphics & Drawing update available.';
  const deepLink = data.deepLink || data.url || '/';
  self.registration.showNotification(title, {
    body,
    icon: '/favicon.ico',
    data: { url: deepLink }
  });
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification && event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) return clients.openWindow(targetUrl);
    })
  );
});
