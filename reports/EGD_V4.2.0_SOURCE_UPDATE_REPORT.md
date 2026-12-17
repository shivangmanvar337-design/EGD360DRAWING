# EGD Drafting Studio — v4.2.0 source update report

**Result:** Updated source package prepared. This is not a live deployment or a newly signed APK release.

## Preserved project identity

- Firebase project: `gen-lang-client-0312185195`
- Firebase Hosting site: `egd360drawing`
- Website: `https://egd360drawing.web.app/`
- Authorized Developer UID: `wndMxxj8LmOGBYkJX7gklU9J9ty1`
- Authorized Developer email: `shivangmanvar2009@gmail.com`
- Android application ID / namespace from the existing Gradle build: `com.egd.app`
- Existing Android version retained: `4.2.0` / `versionCode 414`

**Important identity discrepancy:** the supplied master prompt says `com.egd360.app`, but the uploaded project's actual Gradle `applicationId` and namespace are `com.egd.app`. The update preserves the build-file identity so it does not accidentally become a different Android app. The embedded `EGD_DATA.metadata.packageName` string is legacy metadata and is not the Gradle application ID.

## Source changes in this update

### Firebase Authentication Users / HTTP 403

- Worker OAuth assertions now request the Identity Toolkit, Firebase and Cloud Platform scopes, in addition to the scopes used by other Firebase services.
- The protected `/api/admin/auth-users` route retrieves Firebase Authentication accounts through Identity Toolkit and follows page tokens beyond the first 1,000 records.
- The dashboard's Users view calls that protected endpoint and displays server-returned user information, statistics, filters and client-side page controls.
- Upstream insufficient-scope and missing-IAM-permission errors are distinguished. This source change cannot grant Google Cloud IAM permissions to the deployed service account; that must be checked in the project console.

### Developer-only controls and folder management

- The existing server-side single-UID authorization remains the source of truth.
- The two requested Content and Push FCM shortcut buttons are removed from the dashboard; Users and notification management remain accessible through the intended routes.
- Folder actions are presented in a developer-only three-dot menu, including publish/unpublish, lock/unlock, copy, preview, rename and delete.
- Folder delete now sends the explicit confirmation field required by the Worker endpoint.
- The old floating developer plus button is removed and the developer add action is placed in the relevant header for the chapter/category screens. Student views do not receive those developer controls when the server-verified role check is false.
- The existing notification bell opens the developer notification center for the verified developer and the student inbox for ordinary users.

### Centralized content publishing and student reading

- The existing Add Content form now posts to `/api/admin/content/upsert` instead of treating only the local state / Realtime Database mirror as the primary save.
- Category labels are mapped to `SHEET_QUESTION`, `ASSIGNMENT_QUESTION`, `PYQ` and `THEORY`; the form saves question/assignment identifiers, GTU year/session/marks, PYQ verification, theory English/Gujarati text, formulas/examples, solutions, steps and premium flags where provided.
- Optional PDFs/images are uploaded to the existing Firebase Storage bucket using the signed-in Firebase ID token. The Worker writes a per-content `public_folder_access` marker so a draft or locked item does not make its attachment visible. The same content ID is then mirrored to the existing Realtime Database feed for older app views.
- The student question list requests eligible records from `/api/content/list` and merges them into the existing category renderer. Theory records are merged into the existing chapter theory view.
- The Worker list endpoint filters unpublished/locked records and applies existing premium entitlement checks for PYQ and premium-only records.
- Firestore and Storage rules were updated so direct Firestore/Storage reads also respect publication, lock and premium state.

### Notifications and navigation

- FCM data payloads now carry stable notification, type, chapter, folder, category and content identifiers, plus destination/deep-link URLs.
- Folder/content publication notifications pass stable identifiers through the existing Worker notification service.
- Android notification extras and `MainActivity` deep-link dispatch pass those identifiers to the WebView using JSON-quoted arguments.
- The common deep-link handler resolves question, assignment, PYQ and theory categories, opens centralized content where available, marks the notification read through the existing endpoint, and preserves a notification destination if sign-in is required so it can be replayed after the login flow returns Home.

## Automated verification completed

| Check | Result |
|---|---:|
| Worker source JavaScript syntax | PASS |
| Worker regression scripts | **22 / 22 PASS** |
| Android source validator | PASS — 28 checks, 0 errors |
| Website source validator | PASS — 32 checks, 0 errors |
| Version manifest validator | PASS — Android 4.2.0 (414), Website 4.2.0 |
| Firebase Auth 403 focused regression | PASS — accepted scopes, diagnostic mapping, pagination beyond 1,000 |
| Central content upsert focused regression | PASS — developer-only write, category/premium metadata, marker publication/draft state |
| FCM deep-link payload focused regression | PASS — stable identifiers and Android channel payload |

The regression scripts use mocks/test fixtures for remote services. Their success does not prove live Google Cloud IAM, deployed Worker secrets, live FCM delivery, Firebase Storage CORS/Rules behavior on a real device, or live multi-account synchronization.

## Not completed / production verification still required

1. **No live deploy was performed.** This environment has no authenticated Cloudflare or Firebase CLI session, and no production secrets were read or changed.
2. **Firebase Auth 403 requires IAM verification.** The Cloudflare Worker service account must have `firebaseauth.users.get` on project `gen-lang-client-0312185195`; the Identity Toolkit API must be enabled. If the IAM permission is missing, adding OAuth scopes alone will not remove the 403.
3. **Real FCM delivery was not tested on student devices.** The payload construction and regression tests pass, but delivery acceptance, foreground/background behavior, app-closed behavior and device navigation require a deployed Worker and physical Android devices.
4. **Android APK was not rebuilt or installed.** The supplied tree has no Gradle wrapper, Gradle executable or `android/keystore.properties`. The Gradle build intentionally fails closed for a release build when the existing signing properties are absent. No replacement signing key was generated. The old `EGD-PRO-v3.4.0-RELEASE.apk` in the uploaded archive is an original pre-existing artifact, not an updated APK.
5. **Browser/device end-to-end UI testing was not available.** HTML validators and Worker tests passed; a live Website browser session and Android device were not available to verify every interaction.
6. **Legacy Realtime Database content remains a compatibility area.** The existing `/published_content` Realtime Database rule still permits authenticated reads at that collection root. New category screens use the protected centralized Worker list endpoint and Firestore/Storage rules were tightened, but old RTDB records have not been fully migrated or given per-record lock/premium rules. Do not treat the entire legacy RTDB collection as fully protected for locked/unpublished legacy records until it is migrated and its read path/rules are redesigned.
7. **Existing historical content was not bulk-migrated.** Existing records and IDs were preserved. Newly published content goes through the centralized Firestore path and the compatibility mirror; a complete historical RTDB-to-Firestore migration needs a separate audited run against the live project.
8. **Custom-folder notification routing is not device-verified.** Category question/theory content notifications carry stable content IDs and navigate to the relevant category/content flow. A notification for an arbitrary custom folder needs a live app check against the exact student folder route before it can be called fully verified.

## Deployment checklist

Before deploying, confirm that the existing service-account secrets are set in the Cloudflare Worker (do not commit or paste them into source):

- `FIREBASE_CLIENT_EMAIL`
- `FIREBASE_PRIVATE_KEY`

Confirm that the same service account has the required Identity Toolkit user-list permission, Firestore access and FCM send permission for the existing project.

Then, from the existing repository:

```bash
cd worker
npx wrangler deploy
```

Deploy the Firebase Hosting site and rules from the `website/` directory using the already-authenticated Firebase CLI and the existing `.firebaserc` project selection:

```bash
cd website
firebase deploy --only hosting,database,firestore:rules,storage
```

After deployment, test with the authorized Developer account and at least two ordinary student accounts. Verify the Users list against Firebase Authentication, upload/publish one test item in each category, check its attachment permissions, confirm a student with/without the required premium entitlement, send a real FCM notification, and test taps with the app foregrounded, backgrounded, closed and logged out.

Do not publish a release APK until the original `android/keystore.properties` and referenced signing key are available and an installed APK is verified to retain the existing signing identity.
