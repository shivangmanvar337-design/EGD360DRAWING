# EGD Drafting Studio v4.2.2 — Real Source Update Report

## What was actually changed

### Duplicate PLUS fix — Android and Website

The duplicate came from three overlapping sources:

1. The legacy `egd_production_v417.js` function directly created `.egd-v417-header-plus`.
2. The inline `egd-v422-professional-single-plus-inline-folder-admin-actions` block also created `#egdCanonicalHeaderPlus`.
3. The shared external `egd_plus_folder_controller_v422.js` created another header PLUS.

The fix removes PLUS creation from the legacy v417 production function and removes header rendering from the inline v422 folder-management block. The shared external controller is now the only header PLUS owner on both platforms. Old floating/header IDs and the old v417 header class are purged. On supported app screens it keeps the Back action and one canonical PLUS; duplicate Home/Search/action buttons are removed from those toolbars. The Developer gate requires the authenticated UID and the server-verified backend role flags.

The shared controller source is byte-identical in:

- `android/app/src/main/assets/egd_plus_folder_controller_v422.js`
- `website/egd_plus_folder_controller_v422.js`

The old direct Website entry documents (`EGD_Drafting_Studio_Web_Platform.html` and `404.html`) are synchronized to the updated canonical `index.html`, so they do not ship the old toolbar code.

### Android-only QUESTIONS folder

The Android-only `egd_android_questions_folder_v422.js` presentation layer groups the existing Sheet Questions and Assignment Questions under one `QUESTIONS` folder for Chapters 1–7. It does not rewrite or delete question documents. Existing question IDs, category values, step arrays, answer/render data and attachment references remain unchanged. The view provides All / Sheet / Assignment filters and search. The Website does not load this Android-only module; its separate Sheet Questions and Assignment Questions category folders remain unchanged.

Data check against the bundled Android study-hub JSON:

- Total Chapter 1–7 Sheet + Assignment records: **45**
- Sheet Questions: **20**
- Assignment Questions: **25**
- Unique original question IDs: **45**
- Existing records with construction-step data: **45**

The combined QUESTIONS folder is a non-destructive virtual UI grouping. It is not a Firestore data migration.

### Folder-specific PLUS

The existing managed custom-folder cards retain their three-dot administration menu. The shared controller adds one separate PLUS action to each managed folder card for verified Developers. It opens the in-place category picker and passes the exact chapter ID and custom folder ID to the existing content modal. It does not route to the Developer Dashboard. Students do not receive the PLUS or management menu.

## Source files changed

- `android/app/src/main/assets/index.html`
- `website/index.html`
- `website/EGD_Drafting_Studio_Web_Platform.html`
- `website/404.html`
- `android/app/src/main/assets/egd_production_v417.js`
- `website/egd_production_v417.js`
- `android/app/src/main/assets/egd_plus_folder_controller_v422.js`
- `website/egd_plus_folder_controller_v422.js`
- `worker/test-v422-plus-dedup-android-questions-folder.mjs`
- `worker/test-v422-professional-folder-role-auth-ui.mjs`
- `worker/test-v422-video-role-responsive-fix.mjs`
- `scripts/test-v422-android-questions-folder.mjs`

## Verification performed

- All **26/26** Worker regression test files passed.
- Android validator: **33 checks, 0 errors**.
- Website validator: **36 checks, 0 errors**.
- Version manifest validator passed for `website/version.json`.
- JavaScript syntax checks passed for the shared PLUS controllers, Android QUESTIONS module and production role modules.
- Android QUESTIONS source-data check passed: **45/45** source records remain present.
- The Android Gradle configuration still identifies `com.egd.app`, version name `4.2.2`, version code `416`.
- Website Firebase project ID and Hosting site ID remain unchanged.
- ZIP CRC/integrity checks passed for all four packaged deliverables. The complete ZIP was extracted and the targeted source/data validators were rerun successfully from the extracted copy.

## Not claimed as completed

- No Firebase Hosting or Cloudflare Worker deployment was performed.
- No physical Android device/browser acceptance test was performed in this environment.
- No signed APK was produced. The original signing key is not part of this source archive, and the Gradle wrapper is not supplied in the project.
- The QUESTIONS grouping is a UI-only grouping; the underlying Firebase records were intentionally not moved or deleted.
