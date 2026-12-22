# EGD Drafting Studio — v4.5.0 Master Production Upgrade Audit & Rollback Report

- **Target Release:** `v4.5.0` (Student `com.egd.app` `versionCode 431` `forceUpdate: true` | Developer `com.egd360.app` `versionCode 435` `forceUpdate: true`)
- **Fixed Infrastructure Preserved:**
  - Firebase Project: `gen-lang-client-0312185195`
  - Named Firestore DB: `ai-studio-android-egd360st-3c2027a5-3bd1-4a49-b5fa-4321c759f4f9`
  - Realtime Database: `https://gen-lang-client-0312185195-default-rtdb.firebaseio.com`
  - Firebase Hosting Site: `egd360drawing` (`https://egd360drawing.web.app/`)
  - Cloudflare Worker: `https://egd-pro-fcm-backend.shivangmanvar337.workers.dev` (KV: `AUTH_KV`)
  - Authorized Developer UID: `wndMxxj8LmOGBYkJX7gklU9J9ty1`
  - GitHub Repository: `shivangmanvar337-design/EGD360DRAWING`

---

## 1. Summary of v4.5.0 Modules Added (Non-Destructive)

1. **Module 1 — Orthographic Projection Super-Studio (`website/egd_orthographic_studio_v450.js` + Android mirrors):**
   - First-Angle / Third-Angle projection toggle with standard ISO projection symbol.
   - Interactive 0%–100% 3D Glass-Box unfold slider, color-coded 3D-to-2D face sync (`#2563EB` Front, `#059669` Top, `#D97706` Side, `#7C3AED` Inclined), Arrow X observer direction switch, X-Ray hidden edge mode, 45° miter line laser, Pencil Grade (`2H`/`H`/`HB`) layer isolator, Light/Dark mode, Bilingual English + Gujarati Step Coach (`ગુજરાતીમાં સમજો`), Common Exam Mistakes, and GTU A4 Auto-Scale Advisor (`L + W + 30 mm <= 180 mm` -> `1:1` vs `1:2` + 7-mark study rubric).
2. **Module 2 — A2 Sheet & Sketchbook Builder (`website/egd_sheet_builder_v450.js` + `SheetFileSaverBridge.kt`):**
   - A2 (`594×420 mm` Landscape, `1188×840 px` @ `2 px/mm`, margins `40/10/10/10 mm`, Title Block `185×65 mm` flush bottom-right at `X=399, Y=345`) & Sketchbook (`275×347 mm` Portrait, margins `15/10/10/10 mm`, `25 mm` header).
   - Auto-uppercase student details (`GEC RAJKOT`, `B.E. SEM-1 (EGD)` defaults).
   - Native Android `EgdSheetBridge` (`SheetFileSaverBridge.kt`) writes encrypted PDFs via `DrmEncryptedVault` (`filesDir/egd_drm_vault/`) and opens them directly in `ProtectedPdfViewerDialog` (zero unencrypted external Downloads write).
3. **Module 3 — Exam Night Passing Package & Module 4 — 4-in-1 Tools + Free Practice Zone (`website/egd_exam_tools_v450.js` + Android mirrors):**
   - Exam Night Revision (Last 3 Days), GTU BE01000061 70-Marks Blueprint + Top 4 Chapters First study strategy, 3/4/7-Mark breakdown, Offline Starred Vault (Free items only), 1 Explicit Free Demo Interactive Sheet.
   - 4-in-1 Calculators (Scale & RF, Isometric `0.8165 × TL`, Cone Sector Angle `θ = (R/L)×360°`, Projection of Lines Verifier), Top 50 GTU Viva Flashcards, Missing View Quiz, Top 20 AutoCAD Commands.
4. **Module 5 — Smart Cloudflare Worker AI Tutor (`worker/src/ai-egd-tutor-v450.js`, `POST /api/ai/egd-tutor`):**
   - `gemini-2.5-flash` with deduplicated `GEMINI_API_KEYS` multi-key failover (`429`/`503` retry) + `GEMINI_API_KEY` fallback.
   - Smart SHA-256 30-day KV cache (`ai_ans_cache:<hash>`) for normalized text-only questions (never caches private photos).
   - Server-verified Daily AI Quota (10/day Free, 40/day Active Pro; ignores client `isPro` spoofing; refunds quota if upstream Gemini fails; Durable Object `AI_QUOTA_DO` atomic path with `AUTH_KV` free-tier fallback).
   - Photo Sheet Checker: compressed JPEG only (<= 1.5 MB), English + Gujarati feedback, zero photo persistence.

---

## 2. Five-Point Security Audit

| # | Audit Area | Verification Result | Notes |
|---|---|---|---|
| 1 | **Identity & Privilege Isolation** | **PASS (Static + Unit)** | `com.egd.app` (Student), `com.egd360.app` (Developer), `egd360drawing` (Public Website) preserved; Developer UID `wndMxxj8LmOGBYkJX7gklU9J9ty1` enforced server-side; Website contains zero `pro_payloads` queries. |
| 2 | **AI Quota & Key Failover Security** | **PASS (Unit Tests)** | Client `isPro` ignored; server checks `pro_user:<uid>` / Admin UID; 10 Free / 40 Pro enforced; failed Gemini calls refund quota; API keys remain in Cloudflare Worker Secrets only (never in client code). |
| 3 | **DRM & Android 12+ Backup Hardening** | **PASS (Static)** | `FLAG_SECURE`, `DrmEncryptedVault`, `ProtectedPdfViewerDialog`, `DrawingSafeWatermarkOverlay`, `AppSecurityShield`, `TrustedClockManager`, and `EgdApplication` App Check preserved; `android:allowBackup="false"`, `android:fullBackupContent="false"`, `data_extraction_rules.xml`, and `backup_rules.xml` added to both Student & Developer apps; `SheetFileSaverBridge` kept in `proguard-rules.pro`. |
| 4 | **Photo Privacy & Input Validation** | **PASS (Unit Tests)** | Photo Sheet Checker enforces JPEG MIME & <= 1.5 MB limit, sends inline to Gemini, never stores in KV/Firestore/Storage, and never populates `ai_ans_cache:*`. |
| 5 | **Pro Activation & Non-Destructive Preservation** | **PASS (Static + Unit)** | `/api/pro/redeem-code` + `/api/pro/redeem` alias active; `AUTH_KV` atomic code redemption preserved; all existing Chapters 1–7, GTU papers, PYQs, and v4.4.3 modules verified intact. |

---

## 3. Honest Verification Matrix

| Check | Status | Details |
|---|---|---|
| `scripts/validate-android.mjs` | **PASS** | `com.egd.app`, `4.5.0` (`431`), 43 scripts checked, 0 errors |
| `scripts/validate-android-developer.mjs` | **PASS** | `com.egd360.app`, `4.5.0` (`435`), 43 scripts checked, 0 errors |
| `scripts/validate-website.mjs` | **PASS** | `egd360drawing`, `4.5.0`, 44 scripts checked, 0 errors |
| `scripts/validate-version-manifest.mjs` | **PASS** | Tag `v4.5.0` aligned |
| All `worker/test-*.mjs` (34 suites) | **PASS** | 34/34 passed, 0 failed (includes 9/9 `test-v450-master-upgrade-suite.mjs`) |
| `scripts/build-works-zip.py` dry-run | **PASS** | 90 files packaged, 0 excluded |
| Android Gradle Release Build (`assembleRelease`) | **NOT TESTED** | No Android SDK / release keystore in sandbox — runs via GitHub Actions on `git tag v4.5.0` |
| Physical Android Device E2E & Play Integrity | **NOT TESTED** | No physical Android device in sandbox — verify after installing signed release APKs |
| Live Firebase & Cloudflare Production Deploy | **NOT TESTED** | Execute via Cloud Shell using the 100% FREE deploy commands |

---

## 4. Rollback Plan

If any issue appears after deploying `v4.5.0`:
1. **GitHub / Website / Worker Rollback:**
   ```bash
   git checkout v4.4.3
   cd worker && npx wrangler deploy
   cd ../website && firebase deploy --only hosting,firestore:rules,database
   ```
2. **Force-Update Rollback:** Restore `website/version.json` (`4.4.3` / `430`) and `website/developer-version.json` (`4.4.3` / `434`) and redeploy hosting (`firebase deploy --only hosting`).
3. **User Data Safety:** Zero Firestore collections, Auth UIDs, or KV Pro licenses are modified or deleted by `v4.5.0`, so rolling back code is 100% non-destructive.
