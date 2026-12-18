# Deployment Guide — EGD Drafting Studio v4.2.2

## What is included

The updated source ZIP contains Android, Website, Cloudflare Worker source, Firebase configuration/rules, tests, and release notes. The requested PLUS and folder changes are frontend-side; Worker source is preserved and the existing content upsert validation is reused.

## Before deployment

1. Back up the current GitHub repository and Firebase Hosting source.
2. Keep the existing Firebase project `gen-lang-client-0312185195` and Hosting site `egd360drawing`.
3. Keep Android application ID `com.egd.app` and the original signing key.
4. Do not run any database migration for the QUESTIONS folder. It is a non-destructive Android display grouping.

## Website

1. Copy the updated `website/` files into the existing repository's Website folder.
2. Check `website/index.html` loads `egd_plus_folder_controller_v422.js` after the legacy scripts.
3. Verify the Website still displays separate Sheet Questions and Assignment Questions categories.
4. Verify one header PLUS only for the server-verified Developer and none for Student.
5. Verify custom folder cards show a Developer-only PLUS beside the three-dot menu.
6. Use Firebase Hosting preview/staging first. Deploy only after Developer and Student acceptance tests.

## Android

1. Copy the updated Android assets into the existing Android source.
2. Confirm `MainActivity` continues to load `file:///android_asset/index.html`.
3. Confirm both `egd_plus_folder_controller_v422.js` and `egd_android_questions_folder_v422.js` are in `android/app/src/main/assets/` and referenced by `index.html`.
4. Build with the original Gradle/signing setup. This uploaded source does not include Gradle Wrapper files or the original signing keystore.
5. Install on a test device and verify all seven chapter QUESTION folders, filters, search, original question solution flows, and attachments.

## Developer and Student acceptance tests

### Developer

- Sign in with the existing authorized Developer account.
- Open Chapters, Chapter Detail, Sheet/Assignment/PYQ/Theory, and a manually created custom folder.
- Confirm there is exactly one header PLUS on each allowed screen.
- Confirm each managed custom folder has a PLUS and a separate three-dot menu.
- Tap custom-folder PLUS; confirm the category picker opens without navigating to Developer Dashboard.
- Select each category and confirm the content form is pre-targeted to that exact folder and chapter.

### Student

- Sign in using a normal student account.
- Confirm no header PLUS, custom-folder PLUS, three-dot menu, or Developer Settings are present.
- Confirm Chapter Detail shows one QUESTIONS folder instead of separate Sheet and Assignment cards on Android.
- Open QUESTIONS and verify all available Sheet + Assignment questions, correct source labels, search/filter, answer/solution flows, and attachments.
- Confirm Website still shows its existing separate category folders.

## Important limitations

- Source validators and automated tests have passed, but no production deployment or live Firebase account test has been completed here.
- Do not advertise a new version manifest/APK until a build signed with the original key has been created and published.
