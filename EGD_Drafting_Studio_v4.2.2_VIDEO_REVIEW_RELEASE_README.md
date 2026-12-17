# EGD Drafting Studio v4.2.2 — Video Review Update

**Source target:** Android `4.2.2` / `versionCode 416`  
**Application ID:** `com.egd.app`  
**Firebase project:** `gen-lang-client-0312185195`  
**Firebase Hosting site:** `egd360drawing`

## Video findings addressed

1. Samsung Browser mobile view was rendering like a desktop page with most of the viewport left blank. Android WebView and Website HTML now use the touch/mobile viewport mode and responsive chapter/card layout.
2. Chapter-wise navigation routed into a legacy desktop chapter shell. Chapter navigation now opens the native mobile Chapters list rather than the older sidebar/grid view.
3. Role verification returned HTTP 429 during navigation. The client coalesces concurrent role checks and briefly caches successful server verification; the Worker has a separate role-verification rate-limit bucket and structured retry response. A real Student/403 result still removes Developer privileges.
4. PLUS buttons from older/overlapping implementations could appear twice. Both Android and Website now use the single `#egdCanonicalHeaderPlus` controller. The controller removes legacy PLUS injectors and inserts one button only on allowed Developer screens. Student screens receive no PLUS.
5. On the custom-folder content screen, the old Home header control is removed; Developer PLUS opens Add Content with the current chapter and folder preselected. Chapter detail duplicate/Home/Search controls are normalized.

## Validation

- Worker test files: **25/25 passed**.
- Dedicated v4.2.2 role / PLUS / folder / Auth UI suite: **6/6 passed**.
- Video responsive / role throttling suite: **all 3 suites passed**.
- Existing folder/student regression suite: **6/6 passed**.
- Folder sync end-to-end suite: **7/7 passed**.
- Android static validator: **31 checks, 0 errors**.
- Website static validator: **35 checks, 0 errors**.
- Version workflow checks: **7/7 passed**.
- Worker JavaScript syntax: **passed**.

## Release safety

The source Gradle target is v4.2.2 (416), but the published Android update manifest still points to the actually released v4.2.0 (414) APK. Do not change the Android download manifest until a v4.2.2 APK is built with the original signing key and published at the existing release URL.

No APK was built in this environment because the provided source lacks `android/gradlew`, Gradle wrapper files, `android/keystore.properties`, and the original release keystore. No live Firebase Hosting / Cloudflare deployment or physical-device test was performed. Source-level tests and static validators do not substitute for these production checks.

See `EGD_Drafting_Studio_v4.2.2_VIDEO_REVIEW_DEPLOYMENT_GUIDE.md` before deploying.
