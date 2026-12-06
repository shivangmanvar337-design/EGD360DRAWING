# EGD Drafting Studio — GitHub CI/CD Automation Guide

## Repository Structure (Single Source of Truth)
- `android/` — Native Android app (`com.egd360.app`, Gradle 8.2.1, JDK 17)
- `website/` — Firebase Hosting web app (`gen-lang-client-0312185195`, site `egd360drawing`, `https://egd360drawing.web.app/`)
- `worker/` — Cloudflare Worker / WORKS backend (`egd-pro-fcm-backend`)
- `scripts/` — CI validation & `WORKS.zip` packaging scripts
- `.github/workflows/` — 4 GitHub Actions pipelines:
  - `ci-validation.yml` (PR & push validation)
  - `website-deploy.yml` (Automatic Firebase Hosting deployment)
  - `android-build.yml` (Automatic Android APK & AAB build)
  - `works-zip.yml` (Automatic `WORKS.zip` build, validation & Release publishing)

## Required GitHub Repository Secrets
Configure under **GitHub Repo → Settings → Secrets and variables → Actions**:
1. `FIREBASE_SERVICE_ACCOUNT_GEN_LANG` — Firebase Service Account JSON for project `gen-lang-client-0312185195` (required for `website-deploy.yml`).
2. `EGD_KEYSTORE_BASE64` — Base64-encoded original release keystore (`egd360-release.jks`).
3. `EGD_KEYSTORE_PASSWORD` — Original keystore password.
4. `EGD_KEY_ALIAS` — Original release key alias.
5. `EGD_KEY_PASSWORD` — Original release key password.
6. `EXPECTED_SIGNER_SHA256` *(optional, recommended)* — Expected signing certificate SHA-256 fingerprint for extra tamper protection.

## Safety Rules Enforced
- Never commit `keystore.properties`, `*.jks`, `*.keystore`, `.env*`, or service account JSON files.
- `android-build.yml` never publishes an unsigned or debug APK as a signed production release.
- `website-deploy.yml` only deploys after `validate-website.mjs` and `validate-version-manifest.mjs` pass.
- `works-zip.yml` never overwrites the `worker/` source directory and excludes all caches, secrets, and `node_modules/`.
