# EGD Drafting Studio — v4.2.3 PLUS Header / Folder Screen Fix

## Scope
This is a focused source update to the existing EGD Drafting Studio project. It updates the existing Android WebView UI and Firebase Hosting Website UI; it does not create a new application or Firebase project.

## Screenshot-driven corrections
1. **Chapters screen:** keep one developer-only PLUS button in the header.
2. **Chapter Detail screen:** normalize the header to one developer-only PLUS button; remove legacy/duplicate PLUS, Home and Search controls from this chapter header.
3. **Custom Folder content screen:** remove the static Home button from the top-right. For a server-verified developer, the canonical header controller inserts one PLUS in that exact right-side position. For students, it inserts no PLUS and leaves only Back + title.
4. **PLUS action inside a custom folder:** opens the existing Developer content form, selects the current chapter/category, refreshes the custom-folder destination list and preselects the current folder ID.
5. **Authorization:** the PLUS remains gated by the existing backend-confirmed developer UID/session predicate. Hiding the control is not used as a replacement for existing API authorization.

## Files changed
- `android/app/src/main/assets/index.html`
- `website/index.html`
- `scripts/test-v423-folder-plus-placement.mjs` (new regression test)

## Validation performed
- New v4.2.3 header/folder placement test: PASS for Android and Website.
- Existing v4.2.2 professional role/UI regression test: 6/6 PASS.
- Existing v4.2.1 folder/student UI regression test: 6/6 PASS.
- Existing folder synchronization E2E service test: 7/7 PASS.
- Android source validator: 30 checks, 0 errors.
- Website source validator: 34 checks, 0 errors.
- Version parser/manifest workflow tests: 7/7 PASS.

## Preserved
- Android application ID: `com.egd.app`
- Android version: `4.2.0` / versionCode `414` (not changed)
- Firebase project: `gen-lang-client-0312185195`
- Firebase Hosting site: `egd360drawing`
- Existing Worker URL and API integration
- Existing app data, Firebase collections, content and authentication source

## Not performed / release gates
- No APK build was produced: the supplied source package does not contain `gradlew`, Gradle wrapper files or the original release keystore properties. Do not use a new signing key.
- No Firebase Hosting / Cloudflare deployment was executed.
- No live-device UI test was performed. The tests above are source validators and Node regression tests, not screenshots captured from a running installed APK or live Website.

Deploy the Worker only if its source is changed separately (it is not changed by this UI patch). Deploy Website Hosting from the `website/` directory after a staging preview. Build/sign Android in the original Android Studio environment with the original signing key.
