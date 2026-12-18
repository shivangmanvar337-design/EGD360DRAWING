import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;
import assert from 'node:assert/strict';
import { sendFcmV1Message } from './src/fcm-client.js';
import { dispatchNotifications } from './src/notification-service.js';
import { resetGoogleOAuthTokenCacheForTests } from './src/firebase-token.js';

const { generateKeyPairSync } = await import('node:crypto');
const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
});

const env = {
  FIREBASE_PROJECT_ID: 'gen-lang-client-0312185195',
  FIREBASE_CLIENT_EMAIL: 'egd-fcm-test@gen-lang-client-0312185195.iam.gserviceaccount.com',
  FIREBASE_PRIVATE_KEY: privateKey
};

const origFetch = globalThis.fetch;
try {
  resetGoogleOAuthTokenCacheForTests();
  globalThis.fetch = async (url) => {
    if (String(url) === 'https://oauth2.googleapis.com/token') {
      return new Response(JSON.stringify({ access_token: 'fcm-test-oauth-tok', expires_in: 3600 }), { status: 200 });
    }
    return new Response(JSON.stringify({}), { status: 404 });
  };

  // TEST 1: Single Android device + data:image sanitization (must NOT send non-HTTPS image to FCM!)
  let sentBody = null;
  const r1 = await sendFcmV1Message(env, {
    token: 'valid_android_tok_1',
    title: 'EGD App Update',
    body: 'Install v4.2.5 now',
    imageUrl: 'data:image/png;base64,AAAA',
    deepLink: 'https://github.com/shivangmanvar337-design/EGD360DRAWING/releases/download/v4.2.5/EGD-PRO-RELEASE.apk',
    platform: 'android'
  }, async (_u, opts) => {
    sentBody = JSON.parse(opts.body);
    return new Response(JSON.stringify({ name: 'projects/gen-lang-client-0312185195/messages/m1' }), { status: 200 });
  });
  assert.equal(r1.ok, true);
  assert.equal(r1.messageId, 'projects/gen-lang-client-0312185195/messages/m1');
  assert.equal(sentBody.message.notification.image, undefined, 'Non-HTTPS data:image must be stripped from FCM payload');
  assert.equal(sentBody.message.android.notification.channel_id, 'egd_push_channel');
  console.log('PASS [01] | Single Android device FCM HTTP v1 accepted & non-HTTPS image sanitized');

  // TEST 2: Transient 503 error retries with backoff and succeeds; UNREGISTERED never retries
  let transientCalls = 0;
  const r2 = await sendFcmV1Message(env, {
    token: 'tok_flaky',
    title: 'Retry Test',
    body: 'Transient recovery',
    platform: 'android',
    maxRetries: 2
  }, async () => {
    transientCalls++;
    if (transientCalls === 1) {
      return new Response(JSON.stringify({ error: { code: 503, status: 'UNAVAILABLE', message: 'Backend unavailable' } }), { status: 503 });
    }
    return new Response(JSON.stringify({ name: 'projects/gen-lang-client-0312185195/messages/m2' }), { status: 200 });
  });
  assert.equal(r2.ok, true);
  assert.equal(transientCalls, 2, 'Transient 503 retried once and succeeded');

  let unregCalls = 0;
  const r3 = await sendFcmV1Message(env, {
    token: 'tok_dead',
    title: 'Dead Token',
    body: 'Should not retry',
    platform: 'android',
    maxRetries: 2
  }, async () => {
    unregCalls++;
    return new Response(JSON.stringify({
      error: { code: 404, status: 'NOT_FOUND', message: 'Requested entity was not found.', details: [{ errorCode: 'UNREGISTERED' }] }
    }), { status: 404 });
  });
  assert.equal(r3.ok, false);
  assert.equal(unregCalls, 1, 'Permanently UNREGISTERED token must NOT be retried');
  assert.equal(r3.isInvalidToken, true);
  console.log('PASS [02] | Transient 503 retried with backoff; permanent UNREGISTERED never retried');

  // TEST 3: 15-device batch delivery (12 valid, 2 UNREGISTERED -> cleaned up, 1 generic payload INVALID_ARGUMENT -> NOT wiped)
  const devices15 = Array.from({ length: 15 }, (_, i) => ({
    uid: `student_${i + 1}`,
    deviceId: `dev_${i + 1}`,
    fcmToken: `tok_${i + 1}`,
    platform: 'android'
  }));
  const invalidated = [];
  const report15 = await dispatchNotifications(env, {
    title: '15-Device Broadcast',
    message: 'New Chapter 1 PYQ published',
    audience: 'selected',
    targetUids: devices15.map((d) => d.uid),
    platform: 'android'
  }, {
    listActiveDevices: async () => devices15,
    markTokenInvalid: async (_e, uid, devId) => { invalidated.push(`${uid}:${devId}`); },
    sendFcmV1Message: async (_e, msg) => {
      if (msg.token === 'tok_13' || msg.token === 'tok_14') {
        return { ok: false, status: 404, errorCode: 'UNREGISTERED', errorMessage: 'Token unregistered', isInvalidToken: true };
      }
      if (msg.token === 'tok_15') {
        return { ok: false, status: 400, errorCode: 'INVALID_ARGUMENT', errorMessage: 'Invalid webpush link field', isInvalidToken: false };
      }
      return { ok: true, status: 200, messageId: `m_${msg.token}`, errorCode: '', errorMessage: '', isInvalidToken: false };
    }
  });
  assert.equal(report15.totalRecipients, 15);
  assert.equal(report15.successCount, 12);
  assert.equal(report15.failureCount, 3);
  assert.equal(report15.invalidTokenCount, 2);
  assert.deepEqual(invalidated.sort(), ['student_13:dev_13', 'student_14:dev_14'], 'Only UNREGISTERED tokens invalidated; generic INVALID_ARGUMENT did NOT wipe tok_15');
  assert.equal(report15.errorCode, 'UNREGISTERED');
  assert.ok(report15.failureReason.length > 0);
  console.log('PASS [03] | 15-device delivery: 12 FCM accepted, 3 failed, 2 invalid cleaned, 0 false invalidations');
  console.log('V425_FCM_DELIVERY_SUMMARY: 3/3 PASSED');
} finally {
  globalThis.fetch = origFetch;
  resetGoogleOAuthTokenCacheForTests();
}
