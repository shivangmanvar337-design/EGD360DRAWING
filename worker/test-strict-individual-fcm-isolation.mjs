import { webcrypto, generateKeyPairSync } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

import { validateNotificationPayload } from './src/validation.js';
import { dispatchNotifications } from './src/notification-service.js';
import { sendFcmV1Message } from './src/fcm-client.js';
import { listActiveDevices, writeNotificationLog, listPermanentNotifications } from './src/firestore.js';
import { resetGoogleOAuthTokenCacheForTests } from './src/firebase-token.js';

const repoRoot = path.resolve(import.meta.dirname, '..');
const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
});

const env = {
  FIREBASE_PROJECT_ID: 'gen-lang-client-0312185195',
  FIRESTORE_DATABASE_ID: 'test-db',
  FIREBASE_CLIENT_EMAIL: 'egd-fcm-test@gen-lang-client-0312185195.iam.gserviceaccount.com',
  FIREBASE_PRIVATE_KEY: privateKey
};

// 1. Validation aliases & rejecting 'all' / empty UID
assert.equal(validateNotificationPayload({ title: 'T', message: 'M', targetAudience: 'USER' }), 'targetUid is required for individual audience');
assert.equal(validateNotificationPayload({ title: 'T', message: 'M', targetAudience: 'USER', selectedUid: '' }), 'targetUid is required for individual audience');
assert.equal(validateNotificationPayload({ title: 'T', message: 'M', audience: 'individual', targetUid: 'all' }), 'targetUid is required for individual audience');
assert.equal(validateNotificationPayload({ title: 'T', message: 'M', targetAudience: 'USER', selectedUid: 'stu_A' }), null);
assert.equal(validateNotificationPayload({ title: 'T', message: 'M', audience: 'selected_users', targetUids: ['all', '  '] }), 'targetUid or targetUids is required for selected audience');
console.log('PASS [01] | Validation strictly rejects missing/empty/all UIDs across aliases');

// 2. dispatchNotifications strictly routes targeted payloads without topic fallback
{
  const requestedUids = [];
  const calls = [];
  const r1 = await dispatchNotifications(env, {
    title: 'Direct Note',
    message: 'Check Sheet 5',
    targetUid: 'stu_A',
    topic: 'all_users' // stray topic must be ignored!
  }, {
    listActiveDevices: async (_env, opts) => {
      requestedUids.push(opts.targetUids);
      return [
        { uid: 'stu_A', deviceId: 'dev1', fcmToken: 'tok_A1', platform: 'android' },
        { uid: 'stu_B', deviceId: 'devB', fcmToken: 'tok_B_MUST_NOT_SEND', platform: 'android' }
      ];
    },
    sendFcmV1Message: async (_env, msg) => {
      calls.push(msg);
      return { ok: true, messageId: 'm1' };
    },
    markTokenInvalid: async () => {}
  });
  assert.deepEqual(requestedUids, [['stu_A']]);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].topic, undefined);
  assert.equal(calls[0].token, 'tok_A1');
  assert.equal(calls[0].targetUid, 'stu_A');
  assert.equal(calls[0].recipientType, 'individual');
  assert.equal(r1.topic, null);
  assert.equal(r1.topicSent, false);

  const r2 = await dispatchNotifications(env, {
    title: 'Bad',
    message: 'No UID',
    targetAudience: 'USER',
    selectedUid: ''
  }, {
    listActiveDevices: async () => { throw new Error('Must not query devices'); },
    sendFcmV1Message: async () => { throw new Error('Must not send FCM'); }
  });
  assert.equal(r2.errorCode, 'MISSING_TARGET_UID');
  assert.equal(r2.topic, null);

  const r3 = await dispatchNotifications(env, {
    title: 'Bad All',
    message: 'UID is all',
    audience: 'individual',
    targetUid: 'all'
  }, {
    listActiveDevices: async () => { throw new Error('Must not query devices'); },
    sendFcmV1Message: async () => { throw new Error('Must not send FCM'); }
  });
  assert.equal(r3.errorCode, 'MISSING_TARGET_UID');
  console.log('PASS [02] | dispatchNotifications never broadcasts targeted payloads or leaks across UIDs');
}

// 3. sendFcmV1Message refuses topic when targetUid is specific and includes targetUid in data
{
  const refused = await sendFcmV1Message(env, {
    topic: 'all_users',
    targetUid: 'stu_A',
    title: 'Leak Attempt',
    body: 'Blocked'
  }, async () => { throw new Error('Must not hit FCM HTTP endpoint'); });
  assert.equal(refused.ok, false);
  assert.equal(refused.errorCode, 'REFUSED_TOPIC_FOR_INDIVIDUAL');

  resetGoogleOAuthTokenCacheForTests();
  const prevFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url) === 'https://oauth2.googleapis.com/token') {
      return new Response(JSON.stringify({ access_token: 'mock-tok', expires_in: 3600 }), { status: 200 });
    }
    throw new Error('Unexpected global fetch: ' + url);
  };
  let sentBody = null;
  let okRes;
  try {
    okRes = await sendFcmV1Message(env, {
      token: 'tok_A1',
      targetUid: 'stu_A',
      recipientType: 'individual',
      title: 'Hello A',
      body: 'Only A'
    }, async (url, init = {}) => {
      sentBody = JSON.parse(init.body);
      return new Response(JSON.stringify({ name: 'projects/p/messages/1' }), { status: 200 });
    });
  } finally {
    globalThis.fetch = prevFetch;
  }
  assert.equal(okRes.ok, true);
  assert.equal(sentBody.message.token, 'tok_A1');
  assert.equal(sentBody.message.topic, undefined);
  assert.equal(sentBody.message.data.targetUid, 'stu_A');
  assert.equal(sentBody.message.data.recipientType, 'individual');
  console.log('PASS [03] | sendFcmV1Message blocks topic for individual targetUid and tags FCM data payload');
}

// 4. listActiveDevices direct single-user fetch (zero :runQuery) + writeNotificationLog + listPermanentNotifications isolation
const origFetch = globalThis.fetch;
try {
  resetGoogleOAuthTokenCacheForTests();
  const seenUrls = [];
  const dbDocs = new Map([
    ['users/stu_A', { name: 'projects/p/databases/test-db/documents/users/stu_A', fields: { fcmToken: { stringValue: 'tok_user_A' } } }],
    ['students/stu_A', { name: 'projects/p/databases/test-db/documents/students/stu_A', fields: { fcmToken: { stringValue: 'tok_student_A' } } }],
    ['users/stu_A/devices/d1', { name: 'projects/p/databases/test-db/documents/users/stu_A/devices/d1', fields: { deviceId: { stringValue: 'd1' }, fcmToken: { stringValue: 'tok_dev_A' }, isActive: { booleanValue: true }, platform: { stringValue: 'android' } } }],
    ['users/stu_A/devices/d_inactive', { name: 'projects/p/databases/test-db/documents/users/stu_A/devices/d_inactive', fields: { deviceId: { stringValue: 'd_inactive' }, fcmToken: { stringValue: 'tok_inactive_A' }, isActive: { booleanValue: false }, platform: { stringValue: 'android' } } }],
    ['users/stu_B', { name: 'projects/p/databases/test-db/documents/users/stu_B', fields: { fcmToken: { stringValue: 'tok_user_B' } } }]
  ]);

  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u === 'https://oauth2.googleapis.com/token') {
      return new Response(JSON.stringify({ access_token: 'mock-tok', expires_in: 3600 }), { status: 200 });
    }
    seenUrls.push(u);
    if (u.includes(':runQuery')) {
      throw new Error('listActiveDevices MUST NOT execute collection-group :runQuery for targeted UIDs!');
    }
    const method = (init.method || 'GET').toUpperCase();
    const docPath = u.split('/documents/')[1]?.split('?')[0] || '';
    if (method === 'PATCH') {
      const body = JSON.parse(init.body || '{}');
      dbDocs.set(docPath, { name: `projects/p/databases/test-db/documents/${docPath}`, fields: body.fields || {} });
      return new Response(JSON.stringify(dbDocs.get(docPath)), { status: 200 });
    }
    if (method === 'GET') {
      if (dbDocs.has(docPath)) {
        return new Response(JSON.stringify(dbDocs.get(docPath)), { status: 200 });
      }
      const docs = [];
      for (const [k, v] of dbDocs.entries()) {
        if (k.startsWith(docPath + '/') && !k.slice(docPath.length + 1).includes('/')) {
          docs.push(v);
        }
      }
      if (docs.length > 0 || docPath.endsWith('/devices') || docPath.endsWith('/items') || docPath === 'notifications') {
        return new Response(JSON.stringify({ documents: docs }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    }
    return new Response('{}', { status: 404 });
  };

  const emptyDevs = await listActiveDevices(env, { targetUids: [], platform: 'both' });
  assert.deepEqual(emptyDevs, []);
  assert.equal(seenUrls.length, 0);

  const devsA = await listActiveDevices(env, { targetUids: ['stu_A'], platform: 'both' });
  assert.deepEqual(devsA.map((d) => d.fcmToken).sort(), ['tok_dev_A', 'tok_student_A', 'tok_user_A']);
  assert.ok(seenUrls.every((u) => !u.includes('stu_B') && !u.includes(':runQuery')));

  const bcastId = await writeNotificationLog(env, {
    title: 'Global Notice',
    message: 'All students',
    recipientType: 'all_users',
    targetUid: '',
    createdBy: 'dev'
  });
  assert.equal(dbDocs.get(`notifications/${bcastId}`).fields.targetUid.stringValue, 'all');

  const selId = await writeNotificationLog(env, {
    title: 'Group Notice',
    message: 'Only A and B',
    recipientType: 'selected_users',
    targetUids: ['stu_A', 'stu_B'],
    createdBy: 'dev'
  });
  assert.equal(dbDocs.has(`notifications/${selId}`), false);
  assert.equal(dbDocs.has(`userNotifications/stu_A/items/${selId}`), true);
  assert.equal(dbDocs.has(`userNotifications/stu_B/items/${selId}`), true);

  // Inject a malformed legacy doc inside global /notifications targeting stu_A
  dbDocs.set('notifications/legacy_stuA', {
    name: 'projects/p/databases/test-db/documents/notifications/legacy_stuA',
    fields: {
      notificationId: { stringValue: 'legacy_stuA' },
      title: { stringValue: 'Legacy Private A' },
      message: { stringValue: 'Secret' },
      targetAudience: { stringValue: 'individual' },
      targetUid: { stringValue: 'stu_A' },
      createdAt: { timestampValue: '2026-12-27T00:00:00.000Z' }
    }
  });

  const inboxA = await listPermanentNotifications(env, 'stu_A', 50);
  const inboxB = await listPermanentNotifications(env, 'stu_B', 50);
  const inboxC = await listPermanentNotifications(env, 'stu_C', 50);

  assert.equal(inboxA.some((x) => x.notificationId === bcastId), true);
  assert.equal(inboxA.some((x) => x.notificationId === selId), true);
  assert.equal(inboxA.some((x) => x.notificationId === 'legacy_stuA'), true);

  assert.equal(inboxB.some((x) => x.notificationId === bcastId), true);
  assert.equal(inboxB.some((x) => x.notificationId === selId), true);
  assert.equal(inboxB.some((x) => x.notificationId === 'legacy_stuA'), false);

  assert.equal(inboxC.some((x) => x.notificationId === bcastId), true);
  assert.equal(inboxC.some((x) => x.notificationId === selId), false);
  assert.equal(inboxC.some((x) => x.notificationId === 'legacy_stuA'), false);
  console.log('PASS [04] | Direct single-user Firestore lookup, selected_users private routing & strict inbox isolation verified');
} finally {
  globalThis.fetch = origFetch;
}

// 5. website/functions/index.js strict Cloud Function behavior
{
  const fnCode = fs.readFileSync(path.join(repoRoot, 'website/functions/index.js'), 'utf8');
  const sentMessages = [];
  const writtenDocs = new Map();
  let seq = 0;

  class HttpsError extends Error {
    constructor(code, message) { super(message); this.code = code; }
  }
  const makeSnap = (exists, data) => ({ exists, data: () => data });
  const mockDb = {
    collection: (col) => ({
      add: async (obj) => {
        const id = `cf_${++seq}`;
        writtenDocs.set(`${col}/${id}`, obj);
        return { id };
      },
      doc: (id) => ({
        set: async (obj) => { writtenDocs.set(`${col}/${id}`, obj); },
        get: async () => {
          if (col === 'users' && id === 'stu_A') return makeSnap(true, { fcmToken: 'cf_tok_A' });
          if (col === 'students' && id === 'stu_A') return makeSnap(true, { fcmToken: 'cf_tok_student_A' });
          if (col === 'fcm_tokens' && id === 'stu_A') return makeSnap(true, { token: 'cf_tok_A' });
          return makeSnap(false, null);
        },
        collection: (sub) => ({
          add: async (obj) => {
            const subId = `cf_${++seq}`;
            writtenDocs.set(`${col}/${id}/${sub}/${subId}`, obj);
            return { id: subId };
          },
          get: async () => {
            if (col === 'users' && id === 'stu_A' && sub === 'devices') {
              return { forEach: (fn) => fn({ data: () => ({ fcmToken: 'cf_tok_dev_A', isActive: true }) }) };
            }
            return { forEach: () => {} };
          }
        })
      })
    })
  };
  const mockAdmin = {
    initializeApp: () => {},
    firestore: Object.assign(() => mockDb, { FieldValue: { serverTimestamp: () => 'SERVER_TS' } }),
    messaging: () => ({
      send: async (msg) => { sentMessages.push(msg); return 'mid_' + sentMessages.length; }
    }),
    auth: () => ({ listUsers: async () => ({ users: [] }) })
  };
  const mockFunctions = {
    https: {
      HttpsError,
      onCall: (fn) => fn
    }
  };
  const mod = { exports: {} };
  vm.runInNewContext(fnCode, {
    require: (name) => {
      if (name === 'firebase-functions') return mockFunctions;
      if (name === 'firebase-admin') return mockAdmin;
      throw new Error('Unexpected require: ' + name);
    },
    module: mod,
    exports: mod.exports,
    Promise, Set, Array, String, Number, Boolean, Object, Map, console
  });

  const devCtx = { auth: { uid: 'dev_1', token: { admin: true, email: 'dev@egd.app' } } };

  await assert.rejects(
    () => mod.exports.sendFcmPushNotification({ title: 'Hi', body: 'B', targetAudience: 'USER', targetUid: '' }, devCtx),
    (e) => e.code === 'invalid-argument'
  );
  assert.equal(sentMessages.length, 0);

  const indRes = await mod.exports.sendFcmPushNotification({
    title: 'Personal CF',
    body: 'Only A',
    targetAudience: 'individual',
    selectedUid: 'stu_A'
  }, devCtx);
  assert.equal(indRes.targetUid, 'stu_A');
  assert.equal(indRes.sentCount, 3);
  assert.ok(sentMessages.every((m) => !m.topic && m.data.targetUid === 'stu_A'));
  assert.deepEqual(sentMessages.map((m) => m.token).sort(), ['cf_tok_A', 'cf_tok_dev_A', 'cf_tok_student_A']);
  assert.equal(writtenDocs.has(`notifications/${indRes.notifId}`), false);
  assert.equal(writtenDocs.get(`userNotifications/stu_A/items/${indRes.notifId}`).targetUid, 'stu_A');

  sentMessages.length = 0;
  const bRes = await mod.exports.sendFcmPushNotification({
    title: 'All CF',
    body: 'Broadcast',
    targetAudience: 'ALL'
  }, devCtx);
  assert.equal(bRes.targetUid, 'all');
  assert.equal(sentMessages.length, 1);
  assert.equal(sentMessages[0].topic, 'all_students');
  assert.equal(writtenDocs.get(`notifications/${bRes.notifId}`).targetUid, 'all');
  console.log('PASS [05] | Cloud Functions sendFcmPushNotification strict filtering & targetUid writes verified');
  console.log('STRICT_INDIVIDUAL_FCM_ISOLATION_SUMMARY: 5/5 PASSED');
}
