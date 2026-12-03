# EGD Drafting Studio 3.9.7 — Cloudflare Worker backend

This package contains the Cloudflare Worker source for secure login/OTP, Developer authorization, folder operations, AI requests, notifications, and application update checks.

## Identity and version invariants

- Firebase project: `gen-lang-client-0312185195`
- Authorized Developer email: `shivangmanvar2009@gmail.com`
- Authorized Developer UID: `wndMxxj8LmOGBYkJX7gklU9J9ty1`
- Android application ID: `com.egd360.app`
- Android version metadata supplied with this source: `versionName 3.9.7`, `versionCode 396`
- This source patch does not create, delete, promote, demote, reset, or otherwise mutate any Firebase Authentication account. It does not change passwords, UIDs, or MFA enrollment.

The Worker must verify the authenticated Firebase ID token and the exact authorized UID. Never authorize based only on an email string, a local-storage flag, a client-supplied `admin` field, or a role stored by the browser.

## 1. Install and authenticate Wrangler

Use Node.js 20 or newer:

```bash
npm install
npx wrangler login
```

Review `wrangler.toml` before deployment. It contains public project configuration and a single-UID Developer allowlist; it must not contain service-account private keys, CAPTCHA secrets, email-provider API keys, or Gemini secrets.

## 2. Configure Cloudflare Worker variables and secrets

The Gmail Apps Script webhook URL and sender contact are already populated in `wrangler.toml`:

- `GMAIL_GAS_WEBHOOK_URL`: the Apps Script `/exec` URL supplied for this project.
- `OTP_FROM_EMAIL`: `shivangmanvar2009@gmail.com` (used as the reply-to contact; Gmail Apps Script sends from the Google account that owns/runs the deployment).
- `AUTH_KV`: bound to the namespace ID supplied for EGD. Confirm this namespace is present in the same Cloudflare account and Worker before deploying.

Do **not** put secret values in `wrangler.toml`, Android resources, Website JavaScript, or a ZIP. Configure these with Wrangler's secure prompts:

Required for Gmail Apps Script OTP delivery:

```bash
npx wrangler secret put GMAIL_GAS_SECRET
```

The exact same newly generated value must be stored in Apps Script **Project Settings → Script Properties** under the property name `RELAY_SECRET`. The `Code.gs` source in this package reads that property; it no longer contains a hard-coded relay secret. Deploy the script as a new version after setting the property.

Required for secure email/password + CAPTCHA + OTP login:

```bash
npx wrangler secret put RECAPTCHA_SECRET_KEY
npx wrangler secret put OTP_HMAC_SECRET
```

`OTP_HMAC_SECRET` must be an independently generated cryptographically random value with at least 32 characters. Do not reuse `GMAIL_GAS_SECRET`, a Firebase key, or a Gemini key.

Required for Firebase custom-token issuance and Firebase REST access:

```bash
npx wrangler secret put FIREBASE_CLIENT_EMAIL
npx wrangler secret put FIREBASE_PRIVATE_KEY
```

Generate a **new** Firebase service-account private key because the previously shared JSON key has been exposed. Configure the new private key first, test the Worker, and only then revoke the exposed old key in Google Cloud IAM. Never include the JSON key in the source ZIP.

Required for AI solve endpoints:

```bash
npx wrangler secret put GEMINI_API_KEY
```

Generate a replacement Gemini key because the previously shared key has been exposed. Without `GEMINI_API_KEY`, `/health` reports `aiConfigured: false` and AI solve requests remain unavailable.

The reCAPTCHA secret previously shared in the chat should also be rotated. Create/confirm a matching Site Key + Secret Key pair, update the Site Key in Website source if it changes, allow the Website's Firebase Hosting domain in reCAPTCHA, and set the new Secret Key using the Wrangler command above.

Google Apps Script email delivery is subject to Google account authorization and Apps Script mail quotas. Deploy/execute the Web App as the Gmail account intended to send the OTP (`shivangmanvar2009@gmail.com`); `MailApp` sends from the account running the deployment. `OTP_FROM_EMAIL` is a reply-to contact and does not override Gmail's authenticated sender.

## 2A. Confirm AUTH_KV durability

The `wrangler.toml` package already includes an `AUTH_KV` binding and the namespace ID supplied for EGD. In Cloudflare Dashboard, verify that this exact namespace exists and that the Worker binding is named exactly `AUTH_KV`. If it does not exist, create a KV namespace, replace the ID in `wrangler.toml` with the newly returned ID, and redeploy. Do not leave the binding commented or use a placeholder ID.

Without this binding, `/health` reports `secureAuthEnabled: false` and production login endpoints return `503 AUTH_CONFIGURATION_INCOMPLETE`. KV provides durable storage for OTP/session/replay state; it is not a transactional database for strict simultaneous replay prevention.

## 3. Deploy the Worker

```bash
npm run deploy
```

The `/health` endpoint returns HTTP 200 and `status: "ok"` only when Authentication, folder backend, and AI configuration are all ready. A degraded status means one or more features are still unavailable; do not publish as production-ready until required flags are true. Otherwise it returns HTTP 503 and `status: "degraded"`, while showing each independent boolean so you can identify what is missing.

Then open:

`https://egd-pro-fcm-backend.shivangmanvar337.workers.dev/health`

Expected health indicators after configuration:

- `secureAuthEnabled: true` only when Firebase Web API key/project, reCAPTCHA secret, a 32+ character OTP HMAC secret, an email provider, and the `AUTH_KV` binding are configured.
- `aiConfigured: true` only when `GEMINI_API_KEY` is configured.
- `folderManagementEnabled: true` only when Firebase project/service-account configuration required by folder operations is present.
- `authPersistenceConfigured: true` only when a durable `AUTH_KV` namespace is bound.

The endpoint reports booleans and missing configuration names only. It must never return secret values. A `degraded` health response is not a deployment success for the corresponding feature.

## 4. Deploy Firebase rules and Website

From the Website source directory, after reviewing the project alias and rules:

```bash
npm install -g firebase-tools
firebase login
firebase use gen-lang-client-0312185195
firebase deploy --only database,firestore,storage
firebase deploy --only hosting
```

`firebase.json` configures the default Firestore database and the named EGD database using the Firebase CLI multi-database form. Confirm the deployment output lists both databases. Firebase Storage Rules use the default Firestore database for the `public_folder_access` sidecar, so the backend writes the effective visibility marker to the default database as well as the named EGD database.

The website Hosting URL in the supplied project is `https://egd360drawing.web.app`. Deploy only after reviewing the Firebase project selected by `firebase use`.

## 5. Developer authorization / existing account

The configured Developer is the existing Firebase account `shivangmanvar2009@gmail.com` with UID `wndMxxj8LmOGBYkJX7gklU9J9ty1`. This package does not change its password, create another user, change the UID, or change SMS MFA enrollment. The browser and Android WebView must authenticate through Firebase Authentication and ask this Worker to verify the ID token before showing Developer controls.

The old `shivangmanvar337@gmail.com` address is not in the Developer allowlist. This source package does not change the role of that Firebase account; role migration requires a separately authorized, audited Firebase Admin operation after verifying its actual UID.

The optional `register-and-authorize-developer.js` file in the Website package is now read-only. It checks the exact UID/email pairing and does not set custom claims or modify Firebase data.

## 6. Folder behavior

Folder mutations are performed by the Worker against the configured Firestore database and mirrored to Realtime Database for live clients. The student mirror contains only a folder whose own state and every ancestor's state are both `published=true` and `locked=false`.

- Publish/unpublish and lock/unlock are independent.
- Copy creates new IDs for the folder subtree and copies referenced Storage objects where supported; the copy starts unpublished and unlocked.
- Delete requires an explicit confirmation flag and recursively removes nested folder/content references and Storage objects.
- Preview is read-only and Developer-only.
- Student content retrieval checks effective ancestor visibility on the backend.

Large cascading deletions are not atomic across Firestore and Storage. If an external Firebase/Storage request fails during a cascade, the Worker returns an error rather than a false success; inspect the reported counts and reconcile remaining references before retrying.

## 7. Tests

Run the included local tests:

```bash
for f in test-*.mjs; do node "$f" || exit 1; done
```

These tests use mocked services and test hooks. They do not prove that your production Firebase project, Cloudflare secrets, email provider, reCAPTCHA key/site-key pair, deployed rules, or real devices are configured correctly. Complete the deployment verification checklist below as well.

## 8. Production verification checklist

1. Confirm `/health` returns the expected feature flags.
2. Test login with the existing authorized Developer account; verify the returned Firebase UID matches the configured UID.
3. Verify a Student account cannot reach Developer endpoints or access unpublished/locked folders directly.
4. Create, copy, rename, preview, publish, unpublish, lock, unlock, and delete a test folder with non-production content.
5. Confirm the APK and Website both receive the RTDB folder mirror update without relogin or manual refresh.
6. Confirm Storage download rules block unpublished or locked content and allow published/unlocked content.
7. Test email delivery, CAPTCHA failure, OTP expiry, OTP replay, and rate limits.
8. Test AI only after `aiConfigured: true`.
9. Keep backups and retain a rollback copy of current Hosting and Worker deployments.

## 9. Build limitations

The supplied Android source archive does not include a Gradle wrapper, a local Gradle executable was not available in the build environment, and no release keystore/signing configuration was included. Therefore this source update cannot honestly be represented as a newly built/signed APK or AAB. Preserve the existing `versionName 3.9.7` and `versionCode 396`; build/sign on the release machine with the original signing identity.
