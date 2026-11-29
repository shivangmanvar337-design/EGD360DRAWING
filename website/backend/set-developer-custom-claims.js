/**
 * EGD Drafting Studio v2.4.0 – Backend Custom Claims Provisioning Script
 * Project ID: gen-lang-client-0312185195
 * Developer Email: shivangmanvar337@gmail.com
 *
 * SECURITY POLICY:
 * - Never hardcode Admin privileges in frontend code.
 * - Never commit or expose serviceAccountKey.json in client bundles.
 * - Run this script on a trusted admin workstation or Google Cloud Shell where
 *   Application Default Credentials (ADC) or GOOGLE_APPLICATION_CREDENTIALS is set.
 *
 * Usage in Google Cloud Shell:
 *   gcloud config set project gen-lang-client-0312185195
 *   npm init -y && npm install firebase-admin
 *   node backend/set-developer-custom-claims.js shivangmanvar337@gmail.com
 */

const admin = require('firebase-admin');

admin.initializeApp({
  projectId: process.env.GCLOUD_PROJECT || 'gen-lang-client-0312185195',
});

const developerEmail = process.argv[2] || 'shivangmanvar337@gmail.com';

async function grantDeveloperCustomClaims(email) {
  const userRecord = await admin.auth().getUserByEmail(email);
  await admin.auth().setCustomUserClaims(userRecord.uid, {
    admin: true,
    role: 'developer',
    authorizedBy: 'firebase-admin-sdk',
  });
  console.log(`Granted custom claims { admin: true, role: 'developer' } to ${email} (UID: ${userRecord.uid})`);
  console.log('Ask the user to sign out and sign back in (or call user.getIdToken(true)) to refresh their ID token.');
}

grantDeveloperCustomClaims(developerEmail).catch((err) => {
  console.error('Failed to set custom claims:', err.message);
  process.exit(1);
});
