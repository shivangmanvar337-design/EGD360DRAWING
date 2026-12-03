# EGD Drafting Studio Android source — 3.9.7

## Preserved app metadata
- `applicationId`: `com.egd360.app`
- `versionName`: `3.9.7`
- `versionCode`: `397`
- Firebase project: `gen-lang-client-0312185195`

The existing WebView UI and feature structure are retained. The WebView asset includes the authenticated same-UID Firebase realtime folder bridge and the Developer folder manager UI. The JavaScript bridge refreshes the native Firebase ID token and exchanges it for a Firebase custom token for the same UID; it does not create a different Firebase account.

## Release signing
The original `keystore.properties.txt` was supplied separately, but the actual `.jks` keystore file was not supplied in the project package. The properties file contains passwords and is intentionally **not** copied into this ZIP. Keep it private; rename/copy it locally to `android/keystore.properties` (the file beside `android/build.gradle`) and make sure its `storeFile` points to the original `egd360-release.jks` file. Do not paste the passwords into chat, source code, or Git.

The release Gradle task fails closed when the original signing configuration or keystore is absent; it will not quietly create a debug-signed artifact that cannot update the currently installed release. On the original release machine, place the local `keystore.properties` and original keystore at the expected path, then build:

In Android Studio, open the project and run the `assembleRelease` and `bundleRelease` Gradle tasks after syncing. If the original release machine has Gradle installed, the equivalent command is:

```bash
gradle clean assembleRelease bundleRelease
```

The package intentionally contains no private keystore, passwords, or service-account credentials. Preserve the original signing identity. Do not create a replacement key for an update build. Verify the output certificate fingerprint matches the currently installed release before distributing it.

## Local validation limitation
This source package does not include the Gradle wrapper and Gradle was not installed in the supplied build environment. A signed APK/AAB therefore could not be built or verified here. JavaScript syntax, Worker tests, JSON configuration, and version metadata were checked separately.

## Pre-release checks
- Keep `applicationId` `com.egd360.app` and the current source metadata `versionName 3.9.7` / `versionCode 397` unchanged in this package.
- Important: Android requires a higher `versionCode` to install an APK as an in-place update over an already installed build with the same or higher code. This package preserves 396 as requested; if the currently installed build is already 396, a proper update build must receive a higher versionCode before release.
- Build a signed release APK/AAB using the original JKS, install on a test device, and verify Google sign-in, email OTP, notifications, AI, folder visibility and update checks. A debug APK is not a substitute for the signed production update.
