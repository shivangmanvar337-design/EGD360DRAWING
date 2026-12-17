# EGD Drafting Studio v4.2.2 — Video Review & PLUS / Mobile Navigation Fixes

## Video findings (XRecorder_20261217_01.mp4)

Reviewed the full 26.8-second recording frame-by-frame. Confirmed: (1) Samsung Browser was rendering the Website at a desktop-like scale with the app shell occupying only the upper portion of the phone viewport; (2) tapping Chapter-wise / All Chapters routed into the legacy `EGDWeb` sidebar + grid view, unlike the Android app chapter list; (3) Developer role verification surfaced HTTP 429 during normal navigation/resume; (4) the existing PLUS implementations were layered across legacy wrappers and the v4.2.2 canonical header controller.

## Changes in this source update

- Android WebView entry page and Firebase Hosting `website/index.html` now use a touch-device viewport/layout mode, including Samsung Browser Desktop-site viewport handling.
- The mobile view fills the available screen height and constrains cards/grids to a touch-friendly layout; sidebar is drawer-only on touch devices.
- Chapter-wise / All Chapters navigation is routed to the same native mobile chapter list instead of the legacy EGDWeb sidebar/chapter grid.
- PLUS is controlled by one canonical header controller, identified by `#egdCanonicalHeaderPlus`; legacy FAB/header PLUS IDs and data attributes are removed before the canonical button is inserted.
- `CUSTOM_FOLDER` is an eligible Developer screen. On that screen PLUS opens the content form with the current chapter and folder preselected. Static Home control is removed from the folder header.
- Student accounts receive no PLUS button; the same Developer role check is enforced on click and backend requests.
- Role checks are coalesced in-flight, cache a successful server verification briefly, and back off after transient failures. A recent successful server verification is preserved only for a short in-memory grace window on 429/5xx/network failures; 403 or a server Student decision clears Developer state.
- Worker role verification uses a dedicated rate-limit bucket and does not consume the general API bucket. It returns a structured 429 with `Retry-After` if the dedicated threshold is exceeded.
- Website current version marker is aligned to 4.2.2. Android Gradle source target is 4.2.2 / versionCode 416.

## Version and release safety

The downloadable Android APK manifest intentionally continues to advertise the actually published v4.2.0 (414) APK. The new v4.2.2 (416) build target must not be advertised until it is built with the original release signing key and uploaded to the existing GitHub Release. This prevents users receiving an old APK under a new version label. Website version is 4.2.2.

## Validation limits

Source/static tests and worker test suites are run during packaging. No Firebase Hosting or Cloudflare deployment was performed. No physical Samsung Browser test or real-device APK installation was performed. The original signing keystore and release APK publishing credentials are not included in the uploaded source.

## Final verification run — 17 December 2026

- Worker test files: **25/25 passed** (each `worker/test-*.mjs` executed independently).
- Dedicated v4.2.2 PLUS / role / auth UI suite: **6/6 passed**.
- Video responsive / role-rate-limit suite: **all 3 suites passed**.
- Existing folder/student UI regression: **6/6 passed**.
- Folder synchronization end-to-end suite: **7/7 passed**.
- Android static validator: **31 scripts checked, 0 errors**; application ID `com.egd.app`, source target `4.2.2 (416)`.
- Website static validator: **35 scripts checked, 0 errors**; existing Firebase project `gen-lang-client-0312185195` and Hosting site `egd360drawing` preserved.
- Version-manifest validation: passed. Website version is `4.2.2`; downloadable Android manifest remains `4.2.0 (414)` until the new signed APK is actually released.
- Version workflow tests: **7/7 passed**.
- `node --check worker/src/index.js`: passed.

The two legacy test files that had hard-coded the old Gradle version expectations were updated to validate the new `4.2.2 (416)` source target while separately checking that the public APK manifest remains pinned to the actually released `4.2.0 (414)` until the new signed artifact exists. No production feature was weakened to make those tests pass.

## Build and live-test limitations

The source archive does not include `android/gradlew`, `android/gradle/wrapper/gradle-wrapper.properties`, or `android/keystore.properties` / the original signing keystore. Therefore an APK could not be built or signed in this run. No Firebase Hosting or Cloudflare deployment was performed, and no physical Samsung Browser device test was performed after the source changes. The responsive and role-check changes were validated by source tests and static validators only.
