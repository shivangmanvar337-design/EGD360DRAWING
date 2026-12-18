import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { resetGoogleOAuthTokenCacheForTests } from './src/firebase-token.js';
import { sendFcmV1Message } from './src/fcm-client.js';

const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' }
});

const originalFetch = globalThis.fetch;
const requests = [];
globalThis.fetch = async (url, options = {}) => {
  requests.push({ url: String(url), options });
  if (String(url).includes('oauth2.googleapis.com/token')) {
    return new Response(JSON.stringify({ access_token: 'test-access-token', expires_in: 3600 }), {
      status: 200, headers: { 'Content-Type': 'application/json' }
    });
  }
  if (String(url).includes('fcm.googleapis.com/v1/projects/')) {
    return new Response(JSON.stringify({ name: 'projects/test/messages/test-message-id' }), {
      status: 200, headers: { 'Content-Type': 'application/json' }
    });
  }
  throw new Error(`Unexpected URL in test: ${url}`);
};

try {
  resetGoogleOAuthTokenCacheForTests();
  const result = await sendFcmV1Message({
    FIREBASE_CLIENT_EMAIL: 'test-service-account@example.iam.gserviceaccount.com',
    FIREBASE_PRIVATE_KEY: privateKey,
    FIREBASE_PROJECT_ID: 'egd-test-project'
  }, {
    token: 'test-device-token',
    title: 'New PYQ published',
    body: 'Chapter 1 · Scales · Summer 2026 Q.1(c)',
    notificationId: 'notif-123',
    type: 'PYQ',
    chapterId: 'chapter-1',
    targetChapterId: 'chapter-1',
    folderId: 'folder-pyq',
    targetFolder: 'PYQ',
    contentId: 'content-456',
    category: 'PYQ',
    destination: 'https://egd360drawing.web.app/?chapter=chapter-1&category=PYQ&contentId=content-456',
    deepLink: 'https://egd360drawing.web.app/?chapter=chapter-1&category=PYQ&contentId=content-456',
    platform: 'android'
  });

  assert.equal(result.ok, true, 'FCM send should return success');
  const fcmRequest = requests.find((r) => r.url.includes('fcm.googleapis.com/v1/projects/'));
  assert.ok(fcmRequest, 'FCM v1 endpoint should be called');
  const message = JSON.parse(fcmRequest.options.body).message;
  assert.equal(message.token, 'test-device-token');
  assert.equal(message.data.notificationId, 'notif-123');
  assert.equal(message.data.type, 'PYQ');
  assert.equal(message.data.chapterId, 'chapter-1');
  assert.equal(message.data.targetChapterId, 'chapter-1');
  assert.equal(message.data.folderId, 'folder-pyq');
  assert.equal(message.data.targetFolder, 'PYQ');
  assert.equal(message.data.contentId, 'content-456');
  assert.equal(message.data.category, 'PYQ');
  assert.equal(message.data.destination, 'https://egd360drawing.web.app/?chapter=chapter-1&category=PYQ&contentId=content-456');
  assert.equal(message.data.deepLink, message.data.destination);
  assert.equal(message.android.notification.channel_id, 'egd_push_channel');
  console.log('PASS — FCM v1 includes stable notification/content IDs, chapter/category/folder metadata, deep link and Android channel.');
} finally {
  globalThis.fetch = originalFetch;
  resetGoogleOAuthTokenCacheForTests();
}
