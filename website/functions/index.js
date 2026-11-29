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
  const { title, body, imageUrl, notifType, targetChapterId, targetAudience, targetUid } = data;
  if (!title || !body) {
    throw new functions.https.HttpsError('invalid-argument', 'Title and message body are required.');
  }

  const notifRecord = {
    title: String(title),
    body: String(body),
    imageUrl: imageUrl ? String(imageUrl) : '',
    notifType: notifType || 'General Announcement',
    targetChapterId: targetChapterId ? String(targetChapterId) : '1',
    targetAudience: targetAudience || 'ALL',
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
    sentBy: context.auth.token.email || context.auth.uid
  };

  const docRef = await admin.firestore().collection('notifications').add(notifRecord);

  const messagePayload = {
    notification: {
      title: notifRecord.title,
      body: notifRecord.body,
      ...(notifRecord.imageUrl ? { imageUrl: notifRecord.imageUrl } : {})
    },
    data: {
      notifId: docRef.id,
      notifType: notifRecord.notifType,
      targetChapterId: notifRecord.targetChapterId
    }
  };

  let response;
  if (targetAudience === 'USER' && targetUid) {
    const tokSnap = await admin.firestore().collection('fcm_tokens').doc(targetUid).get();
    const token = tokSnap.exists ? tokSnap.data().token : null;
    if (token) {
      response = await admin.messaging().send({ ...messagePayload, token });
    }
  } else {
    const topic = targetAudience && targetAudience.startsWith('topic_') ? targetAudience.replace('topic_', '') : 'all_students';
    response = await admin.messaging().send({ ...messagePayload, topic });
  }

  return { success: true, notifId: docRef.id, fcmResult: response || 'queued' };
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
