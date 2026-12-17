# Deployment guide — EGD Drafting Studio folder/role source fix

This package updates the existing project. It does not create a new Firebase project or change the Android application ID/version.

## 1. Deploy the Cloudflare Worker

From the extracted project directory:

```bash
cd worker
npm ci
npx wrangler deploy
```

Use the already-connected Cloudflare account and existing Worker configuration. Do not replace the configured Firebase project, KV namespace, allowlist, or secrets with new values. Check Cloudflare secret bindings in the dashboard; never put service-account private keys in source files.

## 2. Deploy Website and Firebase security rules

```bash
cd ../website
firebase deploy --only hosting,firestore:rules,database,storage
```

Confirm the Firebase CLI is logged into the existing project `gen-lang-client-0312185195` and that `.firebaserc` selects the existing `egd360drawing` Hosting site. Review the rules diff before accepting deployment.

After deployment, open Developer Dashboard. The user count should load from Firebase Authentication. If the user API still returns HTTP 403, grant the Cloudflare Worker service-account identity the required Firebase Authentication user-list permission and ensure the Identity Toolkit request uses the required OAuth scope. Do not replace the service-account key or expose it in frontend files.

## 3. Build Android with the original signing identity

Open the existing `android` folder in Android Studio. The APK is not included in this source package.

- Keep application ID `com.egd.app`.
- Keep version `4.2.0` / version code `414` unless a deliberate release-version change is approved.
- Configure the original `keystore.properties` and original signing key outside the source ZIP.
- Sync Gradle, build, install, then test the APK on both Developer and Student accounts.

This extracted source package does not contain the Gradle wrapper or original signing keystore; a release APK cannot be safely produced from this package alone.

## 4. Verify folder visibility

Create a new test folder under Chapter 1 with publish checked. The Worker response must confirm:

- `folder.effectiveStudentVisible` is `true`;
- `syncStatus` is `synced`;
- `partialFailure` is `false`.

Then sign in as a separate Student, open Chapter 1, and confirm the custom folder appears under **Additional Published Folders**. Open it and validate the exact content list. Repeat on the Website and a second Student account.

## 5. Important FCM interpretation

An `fcm_accepted` result is an acknowledgement that FCM accepted the send request for the reported device token(s). It is not a receipt from every student device and is not proof that app navigation succeeded. Verify delivery and tap-to-open behavior on real devices.

## 6. Rollback

Keep a backup of the existing Worker deployment and Firebase rules before deploying. If rollback is required, restore the previous Worker version and the saved versions of Hosting/Firestore/RTDB/Storage rules. Do not delete Firestore collections or student records as part of rollback.
