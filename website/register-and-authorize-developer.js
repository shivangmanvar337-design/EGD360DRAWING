/**
 * EGD Drafting Studio — read-only Developer identity verification utility.
 *
 * This script DOES NOT create accounts, set passwords, verify email addresses,
 * promote roles, or write Firestore/RTDB records. Developer access is granted
 * only by the Cloudflare backend allowlist after Firebase ID-token verification.
 *
 * Usage (Google Cloud Shell with Application Default Credentials):
 *   gcloud config set project gen-lang-client-0312185195
 *   npm install firebase-admin
 *   node register-and-authorize-developer.js
 *
 * Expected identity is intentionally fixed so an accidental old email/UID
 * cannot be promoted by passing command-line arguments.
 */
const admin = require('firebase-admin');

const PROJECT_ID = 'gen-lang-client-0312185195';
const EXPECTED_EMAIL = 'shivangmanvar2009@gmail.com';
const EXPECTED_UID = 'wndMxxj8LmOGBYkJX7gklU9J9ty1';

async function main() {
  if (!admin.apps.length) {
    admin.initializeApp({
      credential: admin.credential.applicationDefault(),
      projectId: PROJECT_ID
    });
  }
  const user = await admin.auth().getUser(EXPECTED_UID);
  if (String(user.email || '').toLowerCase() !== EXPECTED_EMAIL) {
    throw new Error(`UID/email mismatch. Expected ${EXPECTED_EMAIL} at ${EXPECTED_UID}; no changes made.`);
  }
  const claims = user.customClaims || {};
  console.log(JSON.stringify({
    projectId: PROJECT_ID,
    uid: user.uid,
    email: user.email,
    emailVerified: Boolean(user.emailVerified),
    existingClaims: claims,
    backendAllowlistMustContainUid: EXPECTED_UID,
    accountChanged: false,
    note: 'Read-only check only. Configure the Cloudflare backend allowlist separately; do not promote a different account.'
  }, null, 2));
}

main().catch((err) => {
  console.error('Developer identity verification failed:', err.message);
  process.exitCode = 1;
});
