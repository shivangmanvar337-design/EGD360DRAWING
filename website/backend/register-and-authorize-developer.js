/**
 * EGD Drafting Studio v3.9.7 — Read-Only Developer Identity Verification Script
 * Replaces the unsafe legacy script that had hardcoded fallback passwords and automatic account/claims mutations.
 *
 * Strictly READ-ONLY:
 *  - Looks up UID wndMxxj8LmOGBYkJX7gklU9J9ty1
 *  - Looks up email shivangmanvar2009@gmail.com
 *  - Verifies both belong to the exact same existing Firebase account in gen-lang-client-0312185195
 *  - Never creates accounts, never modifies passwords, never writes custom claims.
 */
const admin = require('firebase-admin');

const EXPECTED_UID = 'wndMxxj8LmOGBYkJX7gklU9J9ty1';
const EXPECTED_EMAIL = 'shivangmanvar2009@gmail.com';
const PROJECT_ID = process.env.GCLOUD_PROJECT || 'gen-lang-client-0312185195';

admin.initializeApp({ projectId: PROJECT_ID });

async function runReadOnlyCheck() {
  const byUid = await admin.auth().getUser(EXPECTED_UID);
  const byEmail = await admin.auth().getUserByEmail(EXPECTED_EMAIL);
  const matched =
    byUid.uid === EXPECTED_UID &&
    byEmail.uid === EXPECTED_UID &&
    String(byUid.email || '').trim().toLowerCase() === EXPECTED_EMAIL;

  console.log(JSON.stringify({
    project: PROJECT_ID,
    byUid: { uid: byUid.uid, email: byUid.email, disabled: byUid.disabled, photoPresent: Boolean(byUid.photoURL) },
    byEmail: { uid: byEmail.uid, email: byEmail.email, disabled: byEmail.disabled },
    identityMatched: matched
  }, null, 2));

  if (!matched) {
    process.exitCode = 1;
  }
}

runReadOnlyCheck().catch((err) => {
  console.error('Read-only identity verification failed:', err.message);
  process.exit(1);
});
