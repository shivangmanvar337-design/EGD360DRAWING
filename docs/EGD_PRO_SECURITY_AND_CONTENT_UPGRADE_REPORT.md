# EGD Drafting Studio — Complete Production Security & Content Access Upgrade Report (v4.4.0)

## 1. Preserved Existing Identities
- **Developer Android App:** `com.egd360.app` (signing config preserved)
- **Student Android App:** `com.egd.app` (signing config preserved)
- **Website:** `https://egd360drawing.web.app/`
- **Firebase Project ID:** `gen-lang-client-0312185195`
- **Firestore Database ID:** `ai-studio-android-egd360st-3c2027a5-3bd1-4a49-b5fa-4321c759f4f9`
- **Authorized Admin UID:** `wndMxxj8LmOGBYkJX7gklU9J9ty1`
- **Official Pro Plan:** `EGD PRO — ₹20 / 6 Months (180 Days)` — ONE subscription unlocks ALL Interactive Sheet categories.

## 2. Content Classification & Access Matrix
| Content Category | Question | Text Solution | Interactive Sheet |
| :--- | :--- | :--- | :--- |
| GTU Papers | FREE | FREE | PRO (`₹20 / 180 Days`) |
| All Chapters | FREE | FREE | PRO (`₹20 / 180 Days`) |
| PYQ | FREE | FREE | PRO (`₹20 / 180 Days`) |
| Chapter-wise Theory | FREE | FREE | N/A |
| AI Assistant | FREE | FREE | PRO (`₹20 / 180 Days`, text stays FREE) |

- **Critical Fix Applied:** Removed the legacy category-wide PYQ folder Pro gate from `worker/src/index.js` and `website/storage.rules` so PYQ questions & text solutions remain 100% FREE. Only `INTERACTIVE_SHEET` payloads (`pro_payloads`) require Pro.

## 3. New & Modified Files
### New Files
- `functions/package.json`, `functions/index.js` — Firebase Cloud Functions v2 (`getAdminWhatsAppLink` bound to Secret Manager `ADMIN_WHATSAPP_NUMBER`, `generatePromoCode`, `getRecentPromoCodes`, `searchStudent`, `resetStudentDevice`, `revokeStudentPro`, `scanLegacyProUsers`, `resetLegacyProUsers`, `redeemActivationCode`, `requestProDeviceChallenge`, `registerProDevice`, `verifyProDeviceChallenge`, `verifyProDeviceAccess`, `authorizeInteractiveSheet`)
- `worker/src/pro-access-service.js` — Cloudflare Worker unified Free/Pro policy & promo code engine
- `worker/test-v440-pro-access-security-suite.mjs` — Automated Free/Pro, promo code, device lock, WhatsApp, Admin, Website & Rules test suite
- `android/app/src/main/kotlin/com/egd/app/DeviceIdHelper.kt`
- `android/app/src/main/kotlin/com/egd/app/ProAccessManager.kt`
- `android/app/src/main/kotlin/com/egd/app/ProActivationActivity.kt`
- `android/app/src/main/res/layout/activity_pro_activation.xml`
- `android-developer/app/src/main/kotlin/com/egd/app/DeveloperAdminDashboardActivity.kt`
- `android-developer/app/src/main/res/layout/activity_developer_admin_dashboard.xml`
- `website/egd_pro_policy_v440.js` (+ mirrored to Student & Developer Android assets)

### Modified Files
- `worker/src/index.js` — Wired `/api/pro/*` & `/api/admin/pro/*` routes; unlocked `/api/folders/content` for Free PYQ questions & text solutions
- `website/firestore.rules` — Added immutable Pro fields on `users/{uid}`, Free `study_items`, backend-only `pro_payloads`, locked `promo_codes`/`device_challenges`, Admin-only `admin_audit_logs`/`admin_migrations`
- `website/storage.rules` — Unlocked PYQ Free files; locked `pro_payloads/**` to server-mediated delivery
- `website/firebase.json` — Added `functions` source configuration
- `android/app/src/main/AndroidManifest.xml`, `android/app/src/main/kotlin/com/egd/app/MainActivity.kt`, `android/app/src/main/kotlin/com/egd/app/AppLockLifecycleManager.kt`
- `android-developer/app/src/main/AndroidManifest.xml`, `android-developer/app/src/main/kotlin/com/egd/app/MainActivity.kt`, `android-developer/app/src/main/kotlin/com/egd/app/AppLockLifecycleManager.kt`
- `website/index.html`, `website/404.html`, `android/app/src/main/assets/index.html`, `android-developer/app/src/main/assets/index.html`

## 4. Honest Test & Verification Matrix
- **Automated Pro Access & Security Suite (`test-v440-pro-access-security-suite.mjs`):** **PASS (7/7 suites)**
- **Automated DRM Security Suite (`test-v430-drm-security-suite.mjs`):** **PASS (10/10 tests)**
- **Student Android, Developer Android & Website Validators:** **PASS (0 errors)**
- **Gradle Release APK Builds (`com.egd.app`, `com.egd360.app`):** **NOT TESTED** (sandbox has no Android SDK/Gradle/keystore; build via GitHub Actions)
- **Live Firebase Cloud Functions / Secret Manager / Physical Phone Device Tests:** **NOT TESTED** (requires Cloud Shell deployment & physical Android devices)

## 5. Rollback Instructions
1. **Firestore & Storage Rules:** `git checkout HEAD~1 -- website/firestore.rules website/storage.rules && firebase deploy --only firestore:rules,storage`
2. **Cloudflare Worker:** `cd worker && npx wrangler rollback`
3. **Firebase Cloud Functions:** Re-deploy previous git commit via `firebase deploy --only functions`
4. **Android Apps:** Revert git commit on `main` and re-tag to publish prior release via GitHub Actions.
