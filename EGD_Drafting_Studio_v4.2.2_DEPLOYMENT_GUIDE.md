# EGD Drafting Studio v4.2.2 — Deployment Guide

This is a source patch for the existing production project. It does not create a new Firebase project, change the Developer UID, change the Android application ID, or change the app version manifest.

## 1. Deploy the Cloudflare Worker first

From the extracted project root:

```bash
cd worker
npm ci
npx wrangler deploy
```

Use the existing Cloudflare account and Worker configuration. Keep the existing Worker name, KV namespace, Firebase project ID, allowlist and secrets. Do not paste service-account private keys into source code, JavaScript, HTML, Android resources, or this guide.

After deployment, check the existing Worker health URL:

```text
https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/health
```

Confirm the JSON includes:

```json
{
  "workerBuild": "4.2.2-professional-role-folder-auth",
  "authUsersScopesStrategy": ["identitytoolkit", "firebase", "cloud-platform"]
}
```

The health response is a deployment marker, not proof of successful Auth API access.

## 2. Fix the Firebase Auth Users 403 IAM requirement

The Auth `projects.accounts:batchGet` method accepts one of these OAuth scopes: Identity Toolkit, Firebase, or Cloud Platform. It separately requires the IAM permission `firebaseauth.users.get`. The Firebase Authentication Viewer role (`roles/firebaseauth.viewer`) contains that permission.

In Google Cloud IAM, grant the role to the exact service account configured as the Cloudflare Worker `FIREBASE_CLIENT_EMAIL` secret. Do not grant it to a student account. Replace the placeholder below with that service-account email:

```bash
gcloud projects add-iam-policy-binding gen-lang-client-0312185195 \
  --member="serviceAccount:<FIREBASE_CLIENT_EMAIL>" \
  --role="roles/firebaseauth.viewer"
```

Then tap **Refresh Auth Users** in the Developer Dashboard. If it still fails, verify that `FIREBASE_CLIENT_EMAIL` identifies the intended service account, the Worker was redeployed, and the IAM binding was applied to project `gen-lang-client-0312185195`.

## 3. Deploy Website and Firebase rules

Review the rules diff before deploying. Confirm the Firebase CLI is logged into the existing project and `website/.firebaserc` points to `gen-lang-client-0312185195`.

```bash
cd ../website
firebase deploy --project gen-lang-client-0312185195 --only hosting,firestore:rules,database,storage
```

The Website hosting entry page is `website/index.html`. The Android WebView entry page is `android/app/src/main/assets/index.html`.

## 4. Verify folder creation and student visibility

1. Sign in as the authorized Developer.
2. Open Chapters and tap the single header PLUS. Create a uniquely named folder under Chapter 1 with **Publish immediately** checked.
3. Confirm the Worker response reports `folder.effectiveStudentVisible: true`, `syncStatus: "synced"`, and `partialFailure: false`.
4. Return to Chapter 1. The Developer should see the folder card and its three-dot menu beside that card.
5. Sign in using a different Student account. Open Chapter 1 and verify the folder appears under Additional Study Folders.
6. Open the folder and confirm the contents list. Repeat with a second Student account and the Website.
7. Test Unpublish and Lock: the folder must disappear/become blocked for students. Test Unlock and Publish: it should return when effective visibility is restored.

A folder-create toast or FCM `accepted` count by itself is not proof that the folder is visible to every student.

## 5. Verify UI role isolation

- Developer: exactly one contextual PLUS on Chapters/Chapter Detail and category screens; three-dot menus beside managed custom folder cards; Developer Dashboard, Users Management and notification administration available.
- Student: no PLUS, no three-dot folder menus, no Developer Dashboard or Developer Settings, no user management or notification composer. Student can see only folders returned by the Worker as public and can open only content that passes the backend visibility/premium checks.

## 6. Android build and signing

The app identity remains:

- `applicationId`: `com.egd.app`
- `versionName`: `4.2.0`
- `versionCode`: `414`

The provided source archive does not contain `android/gradlew`, `android/keystore.properties`, or the original signing keystore. Open the existing Android project in Android Studio, restore the original Gradle wrapper and original signing properties from your secure backup, sync, and build with the original key. Do not create a new signing key for an update to the installed production app.

## 7. Rollback

Back up the currently deployed Worker and Firebase rules before deploying. If rollback is required, restore those exact backups. Do not delete student accounts, Firestore collections, folders, or uploaded attachments as part of rollback.
