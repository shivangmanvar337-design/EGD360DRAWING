# EGD Drafting Studio — Professional UI / Folder / Auth Fix

## Scope

This is an update to the existing EGD Drafting Studio source. The existing Firebase project, Hosting site, Android application ID, Developer UID, signing configuration logic, and app version manifest are preserved.

- Firebase project: `gen-lang-client-0312185195`
- Website: `https://egd360drawing.web.app/`
- Android application ID: `com.egd.app`
- Existing app version: `4.2.0` (version code `414`)
- Authorized Developer UID: `wndMxxj8LmOGBYkJX7gklU9J9ty1`

## Changes made

### 1. One contextual PLUS button

- Replaced the legacy header injection behavior with one final role-aware controller in the Android WebView page and Website entry page.
- On Chapters and Chapter Detail screens, the one PLUS opens the folder creation form; the chapter is preselected on Chapter Detail.
- On Sheet Questions, Assignment Questions, PYQ and Theory screens, the one PLUS opens the existing Developer Dashboard content form with chapter/category preselected.
- The old Home and Search header actions are removed on the relevant Chapters/Chapter Detail/category screens to prevent the duplicate header action layout.
- Student screens do not render a PLUS control. The server-verified Developer check is required before the handler runs.

### 2. Folder management located beside its folder

- Removed the legacy standalone Folder Management panel from the Developer Dashboard.
- Custom Firebase-managed folder cards now render under the Chapter's four existing category cards.
- Each managed custom folder card has its own developer-only three-dot menu: Publish/Unpublish, Lock/Unlock, Copy, Preview and Delete.
- Students receive the Worker-filtered public folder projection and never receive a three-dot menu.
- The student view treats the reduced public projection as already approved by the Worker; it does not incorrectly look for `published`, `locked` or `effectiveStudentVisible` fields that are intentionally omitted from that safe projection.
- Folder rows refresh on screen return and every 30 seconds while a Chapter Detail screen is open. A developer-only Refresh action is also available beside the managed-folder heading.

### 3. Firebase Auth Users HTTP 403

- The OAuth token helper now accepts a dedicated requested-scope set and caches tokens by scope set.
- The Auth user-list endpoint tries the accepted Identity Toolkit OAuth scopes one at a time: `identitytoolkit`, `firebase`, and `cloud-platform`.
- OAuth scope denial and IAM permission denial are now returned as different actionable error codes.
- The successful response records `oauthScopeUsed` for deployment diagnostics.
- Worker `/health` adds `workerBuild: 4.2.2-professional-role-folder-auth` so the deployed backend can be distinguished from an older deployment.
- The Developer Dashboard no longer shows `Users (0)` or zero-valued statistics while the API is loading or failing. It displays Loading/Unavailable and an actionable error instead. A zero count is shown only after a successful Auth API response.

## Validation performed

| Validation | Result |
|---|---:|
| Worker test files | 24/24 passed |
| Android source validator | 30 scripts checked, 0 errors |
| Website source validator | 34 scripts checked, 0 errors |
| Version manifest validator | Passed; `4.2.0` / `414` preserved |
| Version-manifest workflow tests | 7/7 passed |
| BE01000061 PYQ / Interactive Sheet checks | All passed; 72/72 drawing-based models validated |
| New v4.2.2 role/folder/Auth regression suite | 6/6 passed |

The tests are source-level / mocked regression tests. They do not constitute a live Firebase or FCM delivery test.

## Remaining production steps (not performed in this environment)

1. Deploy the updated Cloudflare Worker.
2. Grant the Worker service account configured in `FIREBASE_CLIENT_EMAIL` the Firebase Authentication Viewer role (`roles/firebaseauth.viewer`) on the existing Firebase project. This provides the `firebaseauth.users.get` permission required by the Auth account-list API.
3. Deploy the updated Website and Firebase rules after reviewing the rules diff.
4. Test folder create/publish and visibility using one Developer account and at least two separate Student accounts.
5. Test real FCM delivery and tap-to-open behavior on physical Android devices.
6. Build/sign the APK using the original signing keystore.

No APK is included. The uploaded project does not contain `android/gradlew`, `android/keystore.properties`, or the original signing keystore. A release APK must not be signed with a substitute key.
