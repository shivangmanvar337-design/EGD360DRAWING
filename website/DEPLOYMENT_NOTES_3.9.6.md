# EGD Drafting Studio 3.9.7 — Website deployment notes

## Project configuration
- Firebase project: `gen-lang-client-0312185195`
- Hosting site: `egd360drawing.web.app`
- Worker API: `https://egd-pro-fcm-backend.shivangmanvar337.workers.dev`
- Authorized Developer identity: `shivangmanvar2009@gmail.com` / `wndMxxj8LmOGBYkJX7gklU9J9ty1`

## Email OTP configuration
- The Gmail Apps Script `/exec` URL is configured in the Cloudflare Worker `wrangler.toml` as `GMAIL_GAS_WEBHOOK_URL`.
- `OTP_FROM_EMAIL` is configured as `shivangmanvar2009@gmail.com`. For Apps Script, the actual sender is the Google account that owns/runs the Web App; `OTP_FROM_EMAIL` is the reply-to contact.
- Set `RELAY_SECRET` in Apps Script Project Settings → Script Properties, and set the identical newly generated value as the Cloudflare Worker secret `GMAIL_GAS_SECRET`.
- Deploy the Apps Script Web App as a new version, executing as the intended Gmail account. Check the `/exec` URL with a browser; the JSON response must show `ok: true` and `secretConfigured: true` (it does not expose the secret).

## Deploy order
1. Rotate any exposed credentials first, configure all Worker secrets and verify the `AUTH_KV` binding. See the backend `README.md` for the exact secret names and commands.
2. Deploy the Cloudflare Worker. Confirm `/health` has `secureAuthEnabled: true`, `folderManagementEnabled: true`, `aiConfigured: true`, and `authPersistenceConfigured: true` before treating all features as production-ready.
3. Review Firebase rules and deploy them to the intended Firebase project:
   ```bash
   firebase use gen-lang-client-0312185195
   firebase deploy --only database,firestore,storage
   ```
4. Deploy Website Hosting:
   ```bash
   firebase deploy --only hosting
   ```

## Important configuration
- Do not put service-account private keys, API provider secrets, OTP HMAC secrets, or reCAPTCHA secret keys in website JavaScript.
- The public Firebase Web API key is project configuration, not a private service-account credential; protect Firebase using Auth, rules, App Check/reCAPTCHA, and backend authorization.
- Confirm the website domain is listed in Firebase Authentication authorized domains and in the reCAPTCHA key's allowed domains.
- Confirm the reCAPTCHA site key in the page and the rotated `RECAPTCHA_SECRET_KEY` Worker secret are a matching key pair. If the site key changes, update the Website source before Hosting deployment.
- If the current `/health` endpoint reports missing secrets, the login form must show a clear server configuration error rather than claim it is ready.

## Important identity rule
Only the configured Developer UID is allowed to enter Developer mode after Worker verification. An old local-storage role, email-only match, custom `admin` flag from the browser, or a registered-user list entry is not proof of Developer authorization.

## Live tests required before public release
- Run OTP delivery from the deployed app and verify the message arrives at the exact account; test wrong, expired, replayed, and rate-limited OTPs.
- Test AI with both a typed question and an uploaded image after `aiConfigured: true`.
- Test folder create/copy/rename/preview/publish/unpublish/lock/unlock/delete from Developer account, then verify Student accounts cannot read unpublished or locked folders.
- Test both Website and Android clients against the same folder update and confirm real-time refresh.
- Keep a rollback copy of the previous Hosting and Worker deployment.
