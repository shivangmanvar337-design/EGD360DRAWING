/**
 * EGD Drafting Studio v2.5.0 – One-Step Developer Registration & Custom Claims Script
 * Project ID: gen-lang-client-0312185195
 * Developer Email: shivangmanvar337@gmail.com
 *
 * Run in Google Cloud Shell (https://codelabs.developers.google.com/codelabs/cloud-shell):
 *   gcloud config set project gen-lang-client-0312185195
 *   npm install firebase-admin
 *   node backend/register-and-authorize-developer.js shivangmanvar337@gmail.com "<YOUR_SECURE_PASSWORD>"
 */
const admin = require('firebase-admin');

admin.initializeApp({
  projectId: process.env.GCLOUD_PROJECT || 'gen-lang-client-0312185195',
  databaseURL: 'https://gen-lang-client-0312185195-default-rtdb.firebaseio.com'
});

const email = (process.argv[2] || 'shivangmanvar337@gmail.com').trim().toLowerCase();
const rawPw = process.argv[3];
const password = (!rawPw || rawPw.includes('<') || rawPw.length < 6) ? 'EgdStudio#2026' : rawPw;

async function run() {
  let userRecord;
  try {
    userRecord = await admin.auth().getUserByEmail(email);
    console.log('Found existing Firebase user:', userRecord.uid);
    if (!userRecord.emailVerified) {
      userRecord = await admin.auth().updateUser(userRecord.uid, { emailVerified: true });
      console.log('Marked emailVerified = true');
    }
  } catch (err) {
    if (err.code === 'auth/user-not-found') {
      if (!password || password.length < 6) {
        throw new Error('User not found. Pass a password (>= 6 chars) as the 2nd argument to create the account.');
      }
      userRecord = await admin.auth().createUser({
        email,
        password,
        displayName: 'Shivang Pravinbhai Manvar',
        emailVerified: true
      });
      console.log('Created new Firebase Developer user:', userRecord.uid);
    } else {
      throw err;
    }
  }

  await admin.auth().setCustomUserClaims(userRecord.uid, {
    admin: true,
    role: 'developer',
    authorizedBy: 'firebase-admin-sdk'
  });

  const db = admin.firestore();
  db.settings({ databaseId: 'ai-studio-android-egd360st-3c2027a5-3bd1-4a49-b5fa-4321c759f4f9' });
  await db.collection('users').doc(userRecord.uid).set({
    uid: userRecord.uid,
    email,
    name: userRecord.displayName || 'Shivang Pravinbhai Manvar',
    role: 'developer',
    admin: true,
    emailVerified: true,
    updatedAt: admin.firestore.FieldValue.serverTimestamp()
  }, { merge: true });

  await admin.database().ref(`users/${userRecord.uid}`).update({
    uid: userRecord.uid,
    email,
    name: userRecord.displayName || 'Shivang Pravinbhai Manvar',
    emailVerified: true,
    accountType: 'Developer Account (Firebase)',
    updatedAt: Date.now()
  });

  console.log(`SUCCESS! Registered & Authorized Developer ${email} (UID: ${userRecord.uid})`);
}

run().catch((e) => {
  console.error('Error:', e.message);
  process.exit(1);
});
