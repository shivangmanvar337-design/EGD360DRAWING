# EGD Drafting Studio v4.2.0 update — deployment notes

This package contains source changes only. No cloud deployment or APK release was performed in this environment.

## Deploy Cloudflare Worker

1. Ensure the existing Worker secrets `FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY` are configured in the existing Cloudflare Worker. Never put the service-account private key in source code.
2. Confirm the service account has `firebaseauth.users.get` and the existing Firestore / FCM permissions on project `gen-lang-client-0312185195`.
3. Deploy:

```bash
cd worker
npx wrangler deploy
```

## Deploy Firebase Website and rules

Use the existing Firebase project selected by `website/.firebaserc`:

```bash
cd website
firebase deploy --only hosting,database,firestore:rules,storage
```

## Verify in production

- Developer Users tab: refresh and confirm total Auth users, including users after the first 1,000.
- Test the endpoint with both the authorized Developer UID and an ordinary Student UID; the latter must receive 403.
- Publish a draft test item in Sheet Questions, Assignment Questions, PYQ and Theory, with and without an attachment.
- Check a student account without premium and another with premium for PYQ/premium-only behavior.
- Confirm the FCM service accepted a real message and check the corresponding devices; do not infer delivery from HTTP success alone.
- Tap notification while app is foregrounded, backgrounded, closed and logged out.
- Check existing content, profiles, payments, premium, AI Tutor, interactive drawing, and website/app login before releasing.

## Android build limitation

The existing Gradle build uses `applicationId com.egd.app`, `versionName 4.2.0`, `versionCode 414`, and refuses a release build without `android/keystore.properties`. This source update deliberately preserves those values. The supplied files did not include the original signing properties/key or a Gradle wrapper, so an updated signed APK is not included.
