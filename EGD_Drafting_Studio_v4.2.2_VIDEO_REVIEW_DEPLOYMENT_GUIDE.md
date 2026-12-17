# v4.2.2 Video Review Fix — Deployment Guide

1. Back up the current Firebase Hosting source and Worker deployment.
2. Deploy `worker/` first with the existing Cloudflare Worker name `egd-pro-fcm-backend`; retain its current secrets and KV binding.
3. Verify `/health` reports worker build 4.2.2 and the current Admin UID allowlist remains unchanged.
4. Deploy Firebase Hosting from `website/` to the existing site `egd360drawing` (project `gen-lang-client-0312185195`).
5. Clear Samsung Browser site cache or open the Website in a fresh tab. Check phone viewport, chapter routing, role check and single PLUS.
6. Verify with the authorized Developer account and a separate Student account. Student must see no PLUS in Chapters, Chapter Detail, category list or custom folder.
7. Build Android using the original release signing keystore. Gradle target is `versionName 4.2.2`, `versionCode 416`, application ID `com.egd.app`.
8. After the signed APK has been uploaded to the existing GitHub Release, update both root and Hosting `version.json` Android fields (`latestVersionName`, `latestVersionCode`, `android.*`, APK URLs, SHA-256 and file size) to 4.2.2 / 416. Until then they intentionally point to the real published 4.2.0 / 414 APK.

Do not rotate Firebase keys, change application ID, change the Firebase project or replace the original signing key.

## Release checklist and build limitation

- The provided source is the v4.2.2 target (`versionName 4.2.2`, `versionCode 416`, `applicationId com.egd.app`).
- The supplied archive does not contain the Gradle wrapper or `android/keystore.properties` / original signing keystore. Add the existing trusted wrapper and original signing properties from your secure build environment before release. Do not generate a replacement signing key.
- Do not advertise Android 4.2.2 in the update manifest or replace the APK URL until the signed `4.2.2 (416)` APK is built and uploaded to the existing GitHub Release.
- The full source regression run completed with 25/25 Worker test files passing. Android and Website static validators passed, but these are not substitutes for deployment and real-device validation.
