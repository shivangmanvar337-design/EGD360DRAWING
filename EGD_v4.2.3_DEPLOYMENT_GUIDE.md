# Deployment Guide — EGD v4.2.3 PLUS Header Fix

## 1. Backup
- Back up the existing GitHub repository and current Firebase Hosting build.
- Do not reset Firebase or replace the Android signing key.
- Keep the existing application ID `com.egd.app` and version `4.2.0 (414)`.

## 2. Android App
1. Copy the updated `android/app/src/main/assets/index.html` into the existing Android project.
2. Open the project in the original Android Studio setup.
3. Restore/use the original Gradle wrapper and `keystore.properties` from the trusted local project; do not invent signing values.
4. Build a debug APK first and test with two accounts:
   - Authorized developer: exactly one PLUS on Chapters, Chapter Detail and custom-folder content screens.
   - Student: no PLUS or Developer controls; custom-folder screen has no Home shortcut in the header.
5. Build the release APK only with the original signing identity.

## 3. Website
1. Use the updated `website/index.html`.
2. From the `website/` folder, run the project's existing Firebase Hosting deployment workflow after preview/staging validation.
3. Preserve `.firebaserc`, Firebase configuration, Firestore/Realtime Database rules and Storage rules.
4. Verify the deployed URL `https://egd360drawing.web.app/` on a mobile browser and desktop browser.

## 4. Expected behavior
- Chapters list: one PLUS for the verified developer only.
- Chapter Detail: one PLUS for the verified developer only; no duplicate PLUS/Home/Search controls.
- Custom folder content page: Home button removed; one PLUS appears at the same right-side location only for the verified developer.
- Student screens: Back + title only in the folder header; no PLUS.
- Tapping the folder-page PLUS opens the existing content publishing form and selects the currently opened folder as the destination.

## 5. Live release test
Create a harmless test draft in a test folder, verify the target folder field, then publish only after confirming chapter/category/folder IDs. Verify student visibility with a separate student account. Remove test content only after confirming it is not production data.
