# EGD Drafting Studio — Advanced DRM & Content Protection Architecture & Runbook (v4.3.0)

## 1. Preserved Existing Project Identities
This update modifies the existing EGD Drafting Studio project **in place** without altering any project IDs, package names, signing keys, Firebase collections, or user UIDs:
- **Student Android App:** `com.egd.app`
- **Developer Android App:** `com.egd360.app`
- **Website:** `https://egd360drawing.web.app/`
- **Cloudflare Worker Backend:** `https://egd-pro-fcm-backend.shivangmanvar337.workers.dev`
- **Firebase Project ID:** `gen-lang-client-0312185195`
- **Authorized Developer UID:** `wndMxxj8LmOGBYkJX7gklU9J9ty1`

---

## 2. Implemented DRM Layers

### A. Android Screen Protection (`DrmSecurityManager.kt`)
- Applies `WindowManager.LayoutParams.FLAG_SECURE` in `MainActivity.onCreate` **before** WebView/content renders and re-asserts it in `onResume` and via `AndroidDrmBridge.enforceScreenProtection()`.
- Calls `setRecentsScreenshotEnabled(false)` on Android 13+ (API 33+) to hide Recent Apps thumbnails.
- Provides `DrmSecurityManager.protectDialog(dialog)` for popup/fullscreen dialogs.
- Sets `View.IMPORTANT_FOR_CONTENT_CAPTURE_NO` on API 30+ to reduce screen-scraping exposure without disabling TalkBack accessibility.

### B. Private Encrypted Offline Storage (`DrmEncryptedVault.kt`)
- Stores offline assets strictly inside app-private `filesDir/egd_drm_vault/` (never in `Downloads`, `Documents`, `Pictures`, or external storage, and never exposed through `FileProvider`).
- Encrypts payloads with **AES-256-GCM** using a non-exportable Android Keystore master key (`egd_drm_vault_aes256_v1`) with unique random IVs per write.
- Decrypts strictly in memory after verifying offline license expiry and clock-rollback high-water mark; zeros plaintext byte buffers immediately after use and overwrites expired files with random bytes before deletion.
- Student `AndroidFileBridge.saveAndOpenFile` routes saves into `DrmEncryptedVault` rather than public `MediaStore.Downloads` or external PDF viewers.

### C. Hardware-Backed Device Binding (`DrmDeviceIdentityManager.kt` + `worker/src/drm-service.js`)
- Generates a non-exportable Android Keystore **ECDSA P-256** key pair (`egd_drm_device_ec_v1`) bound to each installation alongside a persistent `installationId`.
- Registers device via `POST /api/drm/device/register`.
- Enforces configurable `DRM_MAX_DEVICES_PER_USER` (default `1` for Student accounts); blocks unregistered 2nd devices with `DEVICE_LIMIT_REACHED`.
- Authorized Developer can revoke any device via `POST /api/admin/drm/devices/revoke`, immediately blocking subsequent license issuance (`DEVICE_REVOKED`).

### D. Server-Signed Licenses, Premium Expiry & Clock Tampering (`worker/src/drm-service.js`)
- `POST /api/drm/license/issue` integrates with the existing `verifyPremiumContentAccess` entitlement system.
- Issues **HMAC-SHA256** server-signed licenses containing `licenseId`, `uid`, `installationId`, `packageName`, `contentId`, `issuedAt`, `expiresAt`, `offlineValidUntil` (capped at 72 hours), `serverNowMs`, `licenseStatus`, and `signature`, plus a short-lived content access token.
- Rejects requests with clock drift beyond tolerance (`CLOCK_TAMPER_DETECTED`) and expired subscriptions (`SUBSCRIPTION_EXPIRED`).

### E. Layered Device Integrity (`DrmIntegrityHelper.kt` + Server Policy)
- Collects root binary, `test-keys`, emulator, debuggable build, Frida artifact, and installer signals and evaluates them **server-side** (never trusting client-only booleans).
- Returns `"Security verification failed. Protected EGD content is unavailable on this device."` when integrity checks fail.
- Supports Google Play Integrity API token verification hook when configured in Worker environment secrets.

### F. Website & WebView Protection + Dynamic Watermark (`egd_drm_protection_v430.js`)
- Renders a repeating diagonal semi-transparent watermark (`EGD Drafting Studio`, display name, partially masked email `st***@domain`, short UID, live timestamp) that shifts position every 25 seconds and self-restores via `MutationObserver`.
- Scopes copy/cut/contextmenu/print (`@media print`) deterrence strictly to protected views so login forms, search bars, AI Tutor inputs, and Interactive CAD Drawing zoom/pan/step controls remain unaffected.

### G. Hardened Firebase Security Rules & Developer-Only Audit Logs
- Merged least-privilege rules for `drm_devices` and `drm_security_events` into `website/database.rules.json` and `website/firestore.rules` (all existing collections preserved).
- `GET /api/admin/drm/security-events` returns audit events strictly to the authorized Developer UID (`wndMxxj8LmOGBYkJX7gklU9J9ty1`) and never logs secrets, passwords, or private keys.

---

## 3. Honest Technical Security Limitations
- **Web Browsers:** No standard web browser can prevent OS-level screenshots, hardware capture cards, OS screen recording, or external cameras. Browser DRM relies on server-side authorization, short-lived tokens, dynamic user watermarks, and UI deterrence.
- **Android `FLAG_SECURE`:** Blocks standard Android screenshots, built-in screen recording, non-secure casting, and Recent Apps previews, but cannot physically block an external camera photographing the screen or a kernel-level compromised OS.
- **Offline Grace Window:** Encrypted offline assets remain accessible until `offlineValidUntil` (default 72h) or clock-rollback detection triggers; immediate revocation takes effect on the next online license check.

---

## 4. Backup & Rollback Procedure
A full pre-DRM snapshot was created before editing. To roll back any layer independently:
1. **Cloudflare Worker:** `npx wrangler rollback` inside `worker/`.
2. **Firebase Rules:** Re-deploy the previous `website/database.rules.json` and `website/firestore.rules` from git history (`git checkout HEAD~1 -- website/database.rules.json website/firestore.rules && firebase deploy --only database,firestore:rules`).
3. **Website / Android:** Revert the commit on `main` (`git revert <commit_sha>`) and re-run Firebase Hosting deploy / GitHub Actions APK build.
