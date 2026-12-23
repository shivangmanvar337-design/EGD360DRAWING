# EGD Drafting Studio — v4.6.0 Complete Master Production Upgrade & QA Report

- **Release:** `v4.6.0` — Student App `com.egd.app` (`versionCode 432`, `forceUpdate: true`) | Developer App `com.egd360.app` (`versionCode 436`, `forceUpdate: true`)
- **Fixed Infrastructure Preserved (Non-Destructive):**
  - Firebase Project: `gen-lang-client-0312185195`
  - Named Firestore DB: `ai-studio-android-egd360st-3c2027a5-3bd1-4a49-b5fa-4321c759f4f9`
  - Realtime Database: `https://gen-lang-client-0312185195-default-rtdb.firebaseio.com`
  - Public Website: `https://egd360drawing.web.app/` (Free educational content only; zero Pro HTML modules published)
  - Cloudflare Worker: `https://egd-pro-fcm-backend.shivangmanvar337.workers.dev` (`AUTH_KV`)
  - Authorized Developer UID: `wndMxxj8LmOGBYkJX7gklU9J9ty1`
  - GitHub Repository: `shivangmanvar337-design/EGD360DRAWING`

---

## 1. Completed Integrations & Changes

1. **Interactive Orthographic Projection Module (PRO ONLY — Chapter 6):**
   - Exact supplied `EGD_Exam_Practice_Verified_Combined.html` installed as `egd_orthographic_exam_module.html` in Student & Developer Android assets ONLY (excluded from public website).
   - Placed strictly inside **Orthographic Projection Chapter (Chapter 6)** via `egd-ch6-ortho-pro-card` in `egd_master_upgrade_v460.js` (removed from Studio & Tools; never placed in AutoCAD).
   - Enforces trusted backend Pro verification (`/api/pro/authorize-interactive`); non-Pro students see `"Please buy Pro version to see"` with action to open Student Pro Code Entry.
2. **AutoCAD Studio Pro Module (PRO ONLY — Chapter 7):**
   - Exact supplied `AutoCAD Studio Pro — Repaired 2D_3D Engineering CAD & EGD Suite (9).html` installed as `egd_autocad_studio_pro.html` in Student & Developer Android assets ONLY (excluded from public website), preserving its dark theme, 2D/3D engine, ATTDEF, COMPARE, DATAEXTRACTION, BLEND, BOUNDARY/REGION, CSG Booleans, SLICE, VIEWBASE, FLATSHOT, DXF, and 1:1 Vector PDF.
   - Placed strictly inside **AutoCAD Chapter (Chapter 7)** via `egd-ch7-autocad-pro-card`.
3. **Three Individual Student Home-Screen Banners (`banners/`):**
   - Cropped from supplied artwork into 3 separate high-resolution PNG files (`egd_banner_1_pro_20.png` 1672×327, `egd_banner_2_what_you_get.png` 1670×308, `egd_banner_3_free_content.png` 1671×306).
   - Mounted inside `.mob-hero-banner` replacing `"Explore the World of Engineering Drawing"` with 4.5s auto-rotation, manual touch swipe, pagination dots, visibility pause/resume, and exact individual click actions (`"You're Pro version already activated"`, `"Please buy Pro version to see"`, and Free Content).
4. **Home Screen & Navigation Reorganization:**
   - **Studio & Tools:** Relocated below all 7 Chapters + SYLLABUS in `Chapter-wise Drawing` (authenticated only); duplicate left-side FAB removed.
   - **Offline + AI Solver:** Relocated side-by-side on Home Screen near `My Profile` (authenticated only); duplicate left-side Offline FAB removed.
   - **Bottom AI Assistant (`#egdAiFab`):** Hidden when logged out, visible immediately on login, hidden on logout.
   - **Developer Dashboard (`com.egd360.app` only):** Pro Code Generator inside Developer Dashboard; `Manage Premium` shortcut hidden without deleting any backend records.
5. **Pro Purchase & Refund Policy + Automatic Payment Receipt System:**
   - Exact non-refundable policy text displayed before payment/code entry with acceptance timestamp & version (`v4.6.0-2026-12`).
   - Authoritative server-side receipt service (`worker/src/receipt-service-v460.js`) implementing `PAYMENT_VERIFIED → PRO_ACTIVATED → RECEIPT_CREATED → PDF_STORED → EMAIL_QUEUED → EMAIL_DELIVERED → DEVICE_DOWNLOAD_CONFIRMED`.
   - Generates unique receipt number (`EGD-REC-YYYYMMDD-XXXXXXXX`), idempotent per verified transaction, branded A4 Portrait PDF (zero invented GSTIN/address, masked customer reference), automatic registered-email delivery via existing `GMAIL_GAS_WEBHOOK_URL` / `RESEND_API_KEY` with exponential backoff retry, and strict rejection of pending/failed/unverified/complimentary activations.
   - Native Android scoped-storage downloader (`ReceiptDownloadManager.kt` + `EgdReceiptBridge`) saves to `Download/EGD Drafting Studio/Receipts/EGD_Pro_Payment_Receipt_<ReceiptNumber>.pdf`, confirms download to server, posts completion notification, and recovers pending downloads across restarts.
   - Student **My Profile → Payment Receipts** UI with View PDF, Download, Share, and Resend Email actions.

---

## 2. Honest Verification & QA Matrix

| Verification Check | Result | Details |
|---|---|---|
| `scripts/validate-android.mjs` | **PASS** | `com.egd.app`, `4.6.0` (`432`), 44 scripts checked, 0 errors |
| `scripts/validate-android-developer.mjs` | **PASS** | `com.egd360.app`, `4.6.0` (`436`), 44 scripts checked, 0 errors |
| `scripts/validate-website.mjs` | **PASS** | `egd360drawing`, `4.6.0`, 45 scripts checked, 0 errors |
| `scripts/validate-version-manifest.mjs` | **PASS** | Tag `v4.6.0` aligned |
| `worker/test-v460-master-production-qa.mjs` | **PASS** | **7/7 passed** (receipts, PDF, email, idempotency, 403 isolation, negative paid guards, banners, modules, navigation) |
| All `worker/test-*.mjs` (35 suites) | **PASS** | **35/35 passed**, 0 failed |
| `scripts/build-works-zip.py` dry-run | **PASS** | Worker bundle verified |
| Signed Android APK Compilation (`assembleRelease`) | **NOT TESTED** | No Android SDK or release keystore in sandbox — runs via GitHub Actions on `git tag v4.6.0` |
| Physical Android Device E2E (Touch, MediaStore Downloads, Live Email Relay) | **NOT TESTED** | Verify on physical phone after installing signed `v4.6.0` Student (`432`) & Developer (`436`) APKs |

---

## 3. Rollback & Backup Safety
- Pre-upgrade backup retained separately from production data; zero Firestore collections, Auth UIDs, Storage content, or KV Pro entitlements are deleted or overwritten.
- To roll back code at any time: `git checkout v4.5.0`, redeploy Worker (`npx wrangler deploy`) and Hosting (`firebase deploy --only hosting,firestore:rules,database`).
