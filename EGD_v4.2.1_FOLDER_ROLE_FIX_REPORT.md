# EGD Drafting Studio — Folder Visibility & Developer UI Fix

**Source patch:** v4.2.1 (internal source-fix label)  
**Existing app version preserved:** 4.2.0 (versionCode 414)  
**Report date:** 17 December 2026

## Issues shown in the supplied screenshots

1. The Chapter detail header could display two PLUS buttons because multiple historical scripts independently injected the same control.
2. Developer-only actions needed a single, consistent role gate across the Android WebView and Website.
3. A folder could be saved and its FCM event accepted, while the Chapter detail page still showed only the four built-in category cards. The custom Firebase folder list was not rendered on that screen.
4. A successful create toast did not prove student-facing Firebase mirrors had synchronized.
5. Direct Firestore reads of centralized content needed to enforce the visibility of the item's parent custom folder as well as the item's own publish/lock state.

## Changes made

### Developer-only controls

- The final role predicate requires an authenticated session, the existing authorized Developer UID, and a successful backend role verification for that same UID.
- PLUS injection is centralized and limited to the Chapter list, Chapter detail, Question list and Theory screens.
- The canonical PLUS injector removes legacy duplicate PLUS controls before retaining or creating the single header control.
- Developer Dashboard navigation is guarded at the UI boundary. Developer rows and developer diagnostics are rendered only after backend verification; the student UI cleanup removes stale developer-only controls after state changes.
- The Dashboard starts loading the real Firebase Auth user count after it opens. It shows Loading or Unavailable instead of a misleading `Users Management (0)` while the Auth API has not returned; after success it displays the count reported by Firebase Auth.
- The Worker continues to validate privileged endpoints independently. Hiding a button is not treated as backend authorization.

### Folder creation and publication

- The create dialog defaults to **Publish immediately**, but the developer can uncheck it to save a draft.
- The Worker persists the explicit `published` choice and calculates effective student visibility across the parent-folder chain.
- A folder publication notification is dispatched only after the folder is effectively visible and the Firestore/Realtime Database student mirrors report a complete sync.
- The UI reports partial synchronization as a warning, not as a successful student publication.
- Duplicate names within the same chapter/parent are rejected; operation IDs are used for retry protection.

### Student folder visibility

- Android and Website Chapter detail pages now call the protected `GET /api/folders?chapterId=...` endpoint.
- Students receive only folders approved by the backend as published, unlocked and not deleting.
- Published custom folders are rendered beneath the existing built-in category cards. Tapping a card opens that exact folder.
- Folder contents are fetched from the centralized content API using the managed custom-folder ID; published state, lock state, premium access and parent visibility remain enforced server-side.
- An open Chapter screen refreshes the custom-folder list when it returns to the foreground and every 30 seconds while visible.

### Attachment and Firestore access rules

- Storage attachment visibility checks include the parent custom-folder marker.
- Firestore `published_content` reads now also require the parent custom-folder marker to be visible whenever `customFolderId` is set. This prevents a published child record from bypassing an unpublished or locked parent folder through direct Firestore reads.

### Existing project identity

Preserved from the uploaded project:

- Android application ID: `com.egd.app`
- App version: `4.2.0`
- Version code: `414`
- Firebase project: `gen-lang-client-0312185195`
- Firebase Hosting site: `egd360drawing`
- Website: `https://egd360drawing.web.app/`
- Existing authorized Developer UID: `wndMxxj8LmOGBYkJX7gklU9J9ty1`

The package name in the submitted prompt (`com.egd360.app`) differs from the actual uploaded Gradle project (`com.egd.app`). The actual project identity was preserved to avoid breaking existing installs and signing continuity.

## Verification performed

| Check | Result |
|---|---:|
| Worker test files | 23 passed, 0 failed |
| Folder/role-specific regression assertions | 6 passed |
| Android source validator | 29 checks, 0 errors |
| Website source validator | 33 checks, 0 errors |
| Version manifest validation | Passed (`4.2.0`, code `414`) |
| Version-manifest workflow tests | 7 passed |
| Existing BE01000061 PYQ / interactive-sheet verification | Passed; 72/72 drawing-based models checked |
| Worker JavaScript syntax | Passed |

These are source and automated regression checks. They do not prove the source has been deployed to Cloudflare/Firebase or installed on a physical device.

## Not performed / still required before production release

1. Cloudflare Worker deployment was not performed.
2. Firebase Hosting, Firestore, Realtime Database and Storage rules were not deployed.
3. No live Firebase account was available here to verify the actual `IMP QUESTIONS` document and its student-side API response.
4. The Users Management count now loads from the protected Firebase Auth API; if that API still reports HTTP 403 after deployment, the Cloudflare Worker service-account identity still needs the required Firebase Authentication user-list permission/OAuth scope. The dashboard will show `Unavailable` rather than incorrectly claiming there are zero users.
4. FCM was not sent to a live group of student devices in this session. The screenshot's `1 accepted / 0 failed` means one device token was accepted by FCM; it does not prove that all students received the notification or that the folder screen rendered it.
5. A new APK was not built. The supplied project has no Gradle wrapper, Gradle executable or original signing keystore in the package. Build/sign with the existing key in the user's Android Studio environment.
6. The pre-existing legacy Realtime Database `published_content` compatibility path still has broader signed-in read rules than the centralized Firestore/Worker path. Migrate old consumers to the protected API before claiming end-to-end folder privacy for every legacy record.

## Production acceptance test

After deployment and installation of an APK built with the existing signing key:

1. Sign in as the authorized Developer and verify exactly one PLUS button appears on Chapter and category screens.
2. Open Settings and confirm Developer Dashboard / developer notification controls appear only after backend role verification.
3. Sign in with an ordinary Student account and confirm PLUS, Developer Dashboard, Developer Settings and folder-management actions are absent.
4. As Developer, create `IMP QUESTIONS` in Chapter 1 with “Publish immediately” checked. Confirm API response has `folder.effectiveStudentVisible=true`, `syncStatus="synced"`, and no partial failures.
5. On a separate Student account/device, open Chapter 1. Confirm `IMP QUESTIONS` appears under “Additional Published Folders”, open it, and verify attached content and premium restrictions behave correctly.
6. Repeat on the Website and on a second Student account. Verify a Student cannot call the admin create/publish endpoints directly (must receive 403).
7. Test a draft and a locked folder: neither should be available to ordinary students.

