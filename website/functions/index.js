/**
 * EGD Drafting Studio v2.5.0 – Firebase Cloud Functions Backend
 * Project ID: gen-lang-client-0312185195
 * Authorized Developer: shivangmanvar337@gmail.com (verified via Custom Claims)
 *
 * Zero private keys or passwords are hardcoded. Uses Application Default Credentials.
 */
const functions = require('firebase-functions');
const admin = require('firebase-admin');

admin.initializeApp();

function assertDeveloper(context) {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Authentication required.');
  }
  const token = context.auth.token || {};
  if (token.admin !== true && token.role !== 'developer') {
    throw new functions.https.HttpsError('permission-denied', 'Developer authorization required.');
  }
}

exports.sendFcmPushNotification = functions.https.onCall(async (data, context) => {
  assertDeveloper(context);
  const {
    title,
    body,
    imageUrl,
    notifType,
    targetChapterId,
    targetAudience,
    audience,
    recipientType,
    targetUid,
    selectedUid,
    uid,
    studentUid
  } = data || {};
  if (!title || !body) {
    throw new functions.https.HttpsError('invalid-argument', 'Title and message body are required.');
  }

  const rawAudienceStr = String(targetAudience || audience || recipientType || 'ALL').trim();
  const rawAudience = rawAudienceStr.toUpperCase();
  const rawUid = String(targetUid || selectedUid || uid || studentUid || '').trim();
  const isIndividual = ['USER', 'INDIVIDUAL', 'SINGLE', 'SELECTED', 'SELECTED_USERS'].includes(rawAudience) ||
    (Boolean(rawUid) && rawUid.toLowerCase() !== 'all');

  if (isIndividual && (!rawUid || rawUid.toLowerCase() === 'all')) {
    throw new functions.https.HttpsError('invalid-argument', 'A valid selected student UID is required for individual notifications.');
  }

  const db = admin.firestore();
  const effectiveTargetUid = isIndividual ? rawUid : 'all';
  const notifRecord = {
    title: String(title),
    body: String(body),
    imageUrl: imageUrl ? String(imageUrl) : '',
    notifType: notifType || 'General Announcement',
    targetChapterId: targetChapterId ? String(targetChapterId) : '1',
    targetAudience: isIndividual ? 'individual' : (rawAudience || 'ALL'),
    recipientType: isIndividual ? 'individual' : 'all_users',
    targetUid: effectiveTargetUid,
    isDirectMessage: isIndividual,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
    sentBy: context.auth.token.email || context.auth.uid
  };

  let docRef;
  if (isIndividual) {
    docRef = await db.collection('userNotifications').doc(rawUid).collection('items').add({
      ...notifRecord,
      read: false
    });
  } else {
    docRef = await db.collection('notifications').add(notifRecord);
  }
  await db.collection('notificationLogs').doc(docRef.id).set({
    ...notifRecord,
    notificationId: docRef.id
  });

  const messagePayload = {
    notification: {
      title: notifRecord.title,
      body: notifRecord.body,
      ...(notifRecord.imageUrl ? { imageUrl: notifRecord.imageUrl } : {})
    },
    data: {
      notifId: docRef.id,
      notificationId: docRef.id,
      notifType: notifRecord.notifType,
      targetChapterId: notifRecord.targetChapterId,
      targetUid: effectiveTargetUid,
      recipientType: notifRecord.recipientType
    }
  };

  if (isIndividual) {
    const extractToken = (d) => {
      if (!d || typeof d !== 'object') return '';
      if (d.isActive === false || d.notificationEnabled === false) return '';
      const status = String(d.tokenStatus || '').trim().toLowerCase();
      if (status === 'invalid' || status === 'logged_out') return '';
      return String(d.fcmToken || d.fcmRegistrationToken || d.token || '').trim();
    };
    const [userSnap, studentSnap, devicesSnap, legacyTokSnap] = await Promise.all([
      db.collection('users').doc(rawUid).get(),
      db.collection('students').doc(rawUid).get(),
      db.collection('users').doc(rawUid).collection('devices').get(),
      db.collection('fcm_tokens').doc(rawUid).get()
    ]);
    const tokenSet = new Set();
    if (userSnap.exists) {
      const tok = extractToken(userSnap.data());
      if (tok) tokenSet.add(tok);
    }
    if (studentSnap.exists) {
      const tok = extractToken(studentSnap.data());
      if (tok) tokenSet.add(tok);
    }
    devicesSnap.forEach((doc) => {
      const tok = extractToken(doc.data());
      if (tok) tokenSet.add(tok);
    });
    if (legacyTokSnap.exists) {
      const tok = extractToken(legacyTokSnap.data());
      if (tok) tokenSet.add(tok);
    }
    const tokens = Array.from(tokenSet);
    if (tokens.length === 0) {
      return { success: true, notifId: docRef.id, targetUid: rawUid, sentCount: 0, fcmResult: 'no_active_token' };
    }
    const results = await Promise.allSettled(
      tokens.map((token) => admin.messaging().send({ ...messagePayload, token }))
    );
    const successCount = results.filter((r) => r.status === 'fulfilled').length;
    const failureCount = results.length - successCount;
    return {
      success: true,
      notifId: docRef.id,
      targetUid: rawUid,
      sentCount: successCount,
      failureCount,
      fcmResult: results.length === 1 && results[0].status === 'fulfilled' ? results[0].value : { successCount, failureCount }
    };
  }

  // Only reached when intentionally broadcasting to everyone (never for a selected UID)
  const topic = /^topic_/i.test(rawAudienceStr)
    ? rawAudienceStr.replace(/^topic_/i, '').trim() || 'all_students'
    : 'all_students';
  const response = await admin.messaging().send({ ...messagePayload, topic });
  return { success: true, notifId: docRef.id, targetUid: 'all', topic, fcmResult: response || 'queued' };
});

exports.listRegisteredUsers = functions.https.onCall(async (data, context) => {
  assertDeveloper(context);
  const maxResults = Math.min(Number(data?.limit) || 100, 500);
  const listUsersResult = await admin.auth().listUsers(maxResults);
  const users = listUsersResult.users.map(u => ({
    uid: u.uid,
    email: u.email || '',
    name: u.displayName || (u.email ? u.email.split('@')[0] : 'Student'),
    emailVerified: !!u.emailVerified,
    disabled: !!u.disabled,
    createdAt: u.metadata.creationTime || '',
    lastSignInAt: u.metadata.lastSignInTime || '',
    provider: (u.providerData && u.providerData[0]) ? u.providerData[0].providerId : 'password'
  }));
  return { users };
});
