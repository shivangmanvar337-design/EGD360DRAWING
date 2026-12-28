import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) globalThis.crypto = webcrypto;
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

import { validateNotificationPayload } from './src/validation.js';
import { dispatchNotifications } from './src/notification-service.js';
import { writeNotificationLog, listPermanentNotifications, markNotificationReadForUser } from './src/firestore.js';
import { setNotificationReadStatus, listAdminNotificationsWithLogs } from './src/notification-center-v416.js';
import { resetGoogleOAuthTokenCacheForTests } from './src/firebase-token.js';

const repoRoot = path.resolve(import.meta.dirname, '..');

const { generateKeyPairSync } = await import('node:crypto');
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

// 1. Validation checks
assert.equal(validateNotificationPayload({ title: 'Hi', message: 'Test', audience: 'individual' }), 'targetUid is required for individual audience');
assert.equal(validateNotificationPayload({ title: 'Hi', message: 'Test', audience: 'individual', targetUid: '   ' }), 'targetUid is required for individual audience');
assert.equal(validateNotificationPayload({ title: 'Hi', message: 'Test', audience: 'individual', targetUid: 'uid_student_1', category: 'Important Student Notices' }), null);
assert.equal(validateNotificationPayload({ title: 'Hi', message: 'Test', audience: 'selected_users' }), 'targetUid or targetUids is required for selected audience');
assert.equal(validateNotificationPayload({ title: 'Hi', message: 'Test', audience: 'selected_users', targetUids: ['u1'] }), null);
console.log('PASS [01] | Validation enforces UID presence for individual & selected audiences');

// 2. Dispatch isolation
{
  const requested = [];
  const sent = [];
  const report = await dispatchNotifications(env, {
    title: 'Personal',
    message: 'Check sheet 3',
    audience: 'individual',
    targetUid: '  uid_rahul  ',
    platform: 'both'
  }, {
    listActiveDevices: async (_env, opts) => {
      requested.push(opts.targetUids);
      return [
        { uid: 'uid_rahul', deviceId: 'd1', fcmToken: 'tok_r1', platform: 'android' },
        { uid: 'uid_rahul', deviceId: 'd2', fcmToken: 'tok_r2', platform: 'web' }
      ];
    },
    sendFcmV1Message: async (_env, msg) => {
      assert.equal(msg.topic, undefined);
      sent.push(msg.token);
      return { ok: true, messageId: 'm_' + msg.token };
    },
    markTokenInvalid: async () => {}
  });
  assert.deepEqual(requested, [['uid_rahul']]);
  assert.deepEqual(sent.sort(), ['tok_r1', 'tok_r2']);
  assert.equal(report.successCount, 2);

  const emptySelected = await dispatchNotifications(env, {
    title: 'Empty',
    message: 'Must not broadcast',
    audience: 'selected_users',
    targetUids: []
  }, {
    listActiveDevices: async () => { throw new Error('must not query devices'); },
    sendFcmV1Message: async () => { throw new Error('must not send'); }
  });
  assert.equal(emptySelected.errorCode, 'MISSING_TARGET_UIDS');
  assert.equal(emptySelected.totalRecipients, 0);
  console.log('PASS [02] | dispatchNotifications targets only selected student(s) and never broadcasts on empty UID list');
}

// 3. Private per-student Firestore inbox + updateMask preservation
const origFetch = globalThis.fetch;
try {
  resetGoogleOAuthTokenCacheForTests();
  const dbDocs = new Map();
  const patchUrls = [];
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u === 'https://oauth2.googleapis.com/token') {
      return new Response(JSON.stringify({ access_token: 'mock-tok', expires_in: 3600 }), { status: 200 });
    }
    const method = (init.method || 'GET').toUpperCase();
    const docPath = u.split('/documents/')[1]?.split('?')[0] || '';
    if (method === 'PATCH') {
      patchUrls.push(u);
      const body = JSON.parse(init.body || '{}');
      const prev = dbDocs.get(docPath) || { name: `projects/p/databases/test-db/documents/${docPath}`, fields: {} };
      const hasMask = u.includes('updateMask.fieldPaths=');
      const nextFields = hasMask ? { ...prev.fields, ...(body.fields || {}) } : { ...(body.fields || {}) };
      dbDocs.set(docPath, { name: prev.name, fields: nextFields });
      return new Response(JSON.stringify(dbDocs.get(docPath)), { status: 200 });
    }
    if (method === 'GET') {
      const docs = [];
      for (const [k, v] of dbDocs.entries()) {
        if (k.startsWith(docPath + '/') && k.slice(docPath.length + 1).indexOf('/') === -1) docs.push(v);
      }
      return new Response(JSON.stringify({ documents: docs }), { status: 200 });
    }
    return new Response('{}', { status: 404 });
  };

  const indId = await writeNotificationLog(env, {
    title: 'Private Result',
    message: 'Rahul viva scheduled',
    targetPlatform: 'both',
    recipientType: 'individual',
    targetUid: 'uid_rahul',
    createdBy: 'wndMxxj8LmOGBYkJX7gklU9J9ty1',
    status: 'fcm_accepted',
    successCount: 1,
    failureCount: 0
  });
  assert.equal(dbDocs.has(`notifications/${indId}`), false);
  assert.equal(dbDocs.has(`notificationLogs/${indId}`), true);
  assert.equal(dbDocs.has(`userNotifications/uid_rahul/items/${indId}`), true);

  const rahulItems = await listPermanentNotifications(env, 'uid_rahul', 50);
  const otherItems = await listPermanentNotifications(env, 'uid_other', 50);
  assert.equal(rahulItems.some((x) => x.notificationId === indId), true);
  assert.equal(otherItems.some((x) => x.notificationId === indId), false);

  await setNotificationReadStatus(env, 'uid_rahul', indId, true);
  assert.equal(patchUrls.some((u) => u.includes(`userNotifications/uid_rahul/items/${indId}?updateMask.fieldPaths=`)), true);
  assert.equal((await listPermanentNotifications(env, 'uid_rahul', 50)).find((x) => x.notificationId === indId).title, 'Private Result');

  await markNotificationReadForUser(env, 'uid_rahul', indId);
  assert.equal(dbDocs.get(`userNotifications/uid_rahul/items/${indId}`).fields.title.stringValue, 'Private Result');

  const logs = await listAdminNotificationsWithLogs(env, 50);
  assert.equal(logs.find((x) => x.notificationId === indId).targetUid, 'uid_rahul');
  console.log('PASS [03] | Private per-user inbox, updateMask preservation, and targetUid audit logs verified');

  // 4. Verify all 3 copies of egd_master_upgrade_v460.js have valid payload + exact format + no legacy bugs
  for (const rel of [
    'website/egd_master_upgrade_v460.js',
    'android/app/src/main/assets/egd_master_upgrade_v460.js',
    'android-developer/app/src/main/assets/egd_master_upgrade_v460.js'
  ]) {
    const code = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
    assert.ok(code.includes('🔔 Send Individual Notification (By UID)'), `${rel} missing exact modal title`);
    assert.ok(code.includes('Name — Email — UID'), `${rel} missing Name — Email — UID format`);
    assert.ok(code.includes("audience: 'individual', recipientType: 'individual', targetUid: uid"), `${rel} must send audience: 'individual'`);
    assert.ok(code.includes("category: 'Important Student Notices'"), `${rel} must use valid category`);
    assert.ok(!code.includes("audience: 'selected_users'"), `${rel} must not send legacy selected_users`);
    assert.ok(!code.includes("category: 'Account'"), `${rel} must not send invalid category 'Account'`);
    assert.ok(!code.includes("id.slice(0, 10) + '...'"), `${rel} must display full UID`);
  }
  console.log('PASS [04] | All 3 copies of egd_master_upgrade_v460.js updated cleanly');

  // 5. Verify Student APK isolation & Developer App PDF/IMAGE preserved
  assert.equal(
    fs.readFileSync(path.join(repoRoot, 'android/app/src/main/assets/index.html'), 'utf8').includes('src="egd_production_v417.js"'),
    false
  );
  const devProd = fs.readFileSync(path.join(repoRoot, 'android-developer/app/src/main/assets/egd_production_v417.js'), 'utf8');
  assert.ok(devProd.includes('Add PDF Document') && devProd.includes('Add Image / Diagram'), 'Developer egd_production_v417.js must preserve PDF/IMAGE features');
  assert.ok(devProd.includes('openSendIndividualNotificationModal'), 'Developer egd_production_v417.js must export openSendIndividualNotificationModal');

  // Quick VM check on Developer egd_production_v417.js dropdown auto-fill
  const elements = new Map();
  const makeEl = (id = '') => {
    const listeners = new Map();
    return {
      id, value: '', innerHTML: '', textContent: '', disabled: false, style: {}, dataset: {},
      classList: { contains: () => false },
      addEventListener: (ev, fn) => listeners.set(ev, fn),
      dispatch: (ev) => listeners.get(ev)?.(),
      getAttribute: () => '', querySelectorAll: () => [], remove: () => {},
      appendChild: (w) => {
        elements.set(w.id, w);
        for (const m of String(w.innerHTML).matchAll(/id="([^"]+)"/g)) {
          if (!elements.has(m[1])) elements.set(m[1], makeEl(m[1]));
        }
      }
    };
  };
  const sb = {
    console, setTimeout, clearTimeout, URLSearchParams, encodeURIComponent, Date, Math, Array, Object, String, Number, Boolean, Map, Set, JSON, Promise,
    localStorage: { getItem: () => 'tok', setItem: () => {} },
    alert: (m) => { throw new Error('alert: ' + m); },
    showToast: () => {},
    STATE: { isAuthenticated: true, user: { uid: 'wndMxxj8LmOGBYkJX7gklU9J9ty1', idToken: 'tok', backendAdminVerified: true, backendAdminUid: 'wndMxxj8LmOGBYkJX7gklU9J9ty1' } },
    document: { readyState: 'complete', body: makeEl('body'), getElementById: (id) => elements.get(id) || null, createElement: () => makeEl(), querySelectorAll: () => [], addEventListener: () => {} },
    fetch: async (url) => {
      const u = String(url);
      if (u.includes('/api/admin/auth-users')) {
        return new Response(JSON.stringify({ ok: true, totalPages: 1, users: [{ uid: 'stu_123', displayName: 'Diya Shah', email: 'diya@gtu.ac.in', role: 'STUDENT' }] }), { status: 200 });
      }
      return new Response(JSON.stringify({ ok: true, folders: [] }), { status: 200 });
    }
  };
  sb.window = sb;
  vm.runInNewContext(devProd, sb);
  sb.openSendIndividualNotificationModal();
  await new Promise((r) => setTimeout(r, 25));
  const sel = elements.get('v417IndStudentSelect');
  assert.ok(sel.innerHTML.includes('Diya Shah — diya@gtu.ac.in — stu_123'));
  sel.value = 'stu_123';
  sel.dispatch('change');
  assert.equal(elements.get('v417IndUidInp').value, 'stu_123');
  console.log('PASS [05] | Developer App dropdown auto-load, Name — Email — UID format, UID auto-fill & Student isolation verified');
  console.log('INDIVIDUAL_NOTIFICATION_UID_DROPDOWN_SUMMARY: 5/5 PASSED');
} finally {
  globalThis.fetch = origFetch;
}
