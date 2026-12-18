# EGD Drafting Studio v4.2.2 — PLUS Deduplication + Android QUESTIONS Folder

## Scope

This update is based on the two supplied screenshots dated 17 Dec 2026 and the existing `EGD_Drafting_Studio_v4.2.2_VIDEO_AND_PLUS_FIX_SOURCE.zip` source archive.

The package version is intentionally kept at Android `4.2.2 (416)`. No Firebase project, package ID, signing identity, database, or existing content IDs are changed.

## Fixes

### 1. One Developer PLUS control across Android and Website

- Added a final shared `egd_plus_folder_controller_v422.js` to the Android WebView entry page and Firebase Hosting `index.html`.
- Removes legacy plus injectors/buttons from the active header and keeps one canonical `#egdCanonicalHeaderPlus`.
- Reconciles after DOM changes, screen navigation, app/browser focus, and while the page is visible so delayed legacy injectors cannot leave a duplicate behind.
- PLUS is shown only when the current Firebase session has the expected developer UID and server-verified developer flags.
- Student sessions remove the PLUS and developer-only controls.

### 2. Android-only combined QUESTIONS folder

On Android Chapter Detail pages, the separate **Sheet Questions** and **Assignment Questions** folder cards are replaced with a single **QUESTIONS** folder card. Tapping it opens all matching questions together, with optional Sheet / Assignment filters and search.

This is a non-destructive app presentation layer, not a database migration. Original question IDs, category fields, solution data, step data, and attachment references remain unchanged. It reads both the bundled question bank and published centralized content. The original Website Sheet Questions and Assignment Questions structure is unchanged.

Bundled question counts verified from the source data for Chapters 1–7:

| Chapter | Sheet | Assignment | Combined |
|---|---:|---:|---:|
| Chapter 1 – Scales | 4 | 2 | 6 |
| Chapter 2 – Curves | 3 | 4 | 7 |
| Chapter 3 – Projection of Straight Lines | 3 | 5 | 8 |
| Chapter 4 – Projection of Planes | 3 | 5 | 8 |
| Chapter 5 – Projection of Solids | 3 | 4 | 7 |
| Chapter 6 – Orthographic Projection | 2 | 3 | 5 |
| Chapter 7 – AutoCAD | 2 | 2 | 4 |
| **Total** | **20** | **25** | **45** |

The Syllabus / Basic Concepts questions are not mixed into the seven chapter folders.

### 3. PLUS on manually created custom folders

- Each custom folder card now receives a Developer-only PLUS button beside its three-dot management menu.
- The PLUS opens an in-place category picker: Sheet Question, Assignment Question, PYQ, or Theory.
- Selecting a category opens the existing content-entry modal directly; it does not navigate to the Developer Dashboard.
- The chosen `customFolderId` and chapter ID are submitted with the content record.
- The existing Worker validates that the custom folder exists in that chapter before saving.
- The existing three-dot folder management menu remains separate.
- Student sessions do not receive the folder PLUS or management menu.

## Files changed

- `android/app/src/main/assets/index.html`
- `android/app/src/main/assets/egd_plus_folder_controller_v422.js` (new)
- `android/app/src/main/assets/egd_android_questions_folder_v422.js` (new; Android only)
- `android/app/src/main/assets/egd_production_v417.js`
- `website/index.html`
- `website/egd_plus_folder_controller_v422.js` (new)
- `website/egd_production_v417.js`
- `worker/test-v422-plus-dedup-android-questions-folder.mjs` (new)

## Verification performed

- Android validator: **33 checks, 0 errors**.
- Website validator: **36 checks, 0 errors**.
- Existing Worker and source test files: **28/28 passed**.
- New targeted regression test: **27/27 assertions passed**.
- JavaScript syntax checks: passed for both new scripts and the updated production scripts.
- Android data-source audit: **45 questions** across Chapters 1–7 (20 Sheet + 25 Assignment), with the per-chapter counts shown above.

These are source/static and automated regression checks. A live Firebase/Cloudflare deployment, physical Android device test, Samsung Browser test, and signed APK build were not performed in this environment.

## Release / deployment notes

- Android application ID remains `com.egd.app`.
- Android source remains version `4.2.2`, versionCode `416`.
- Firebase project and existing website hosting site are unchanged.
- No question records were physically moved or deleted. The single QUESTIONS folder is an Android-only virtual grouping to preserve backward compatibility and prevent data loss.
- Website category folders remain separate; Website receives only the shared PLUS deduplication and per-custom-folder add-content menu.
- Android Gradle Wrapper and original signing keystore are not included in the supplied source archive, so this package is source-ready, not an installable APK.
