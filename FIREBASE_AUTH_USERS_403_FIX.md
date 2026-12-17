# Firebase Authentication Users — HTTP 403 remediation (v4.2.0)

## What changed in this source update

- The Cloudflare Worker service-account OAuth assertion now explicitly requests the `cloud-platform`, `identitytoolkit`, and `firebase` scopes, alongside the existing Firestore, FCM, Realtime Database, and `userinfo.email` scopes.
- The Developer Dashboard Users tab now calls the authenticated Worker endpoint `/api/admin/auth-users`; it no longer treats the Realtime Database `users` profile mirror as the source of truth for registered accounts.
- The Auth-user endpoint follows Identity Toolkit `nextPageToken` values and returns actual server pagination, provider information, creation/last-sign-in dates, email-verification state, disabled status, and the server-derived Developer/Student role.
- The endpoint reports a specific `FIREBASE_AUTH_OAUTH_SCOPE_INSUFFICIENT` or `FIREBASE_AUTH_IAM_PERMISSION_DENIED` diagnostic instead of hiding the upstream cause behind an empty list.
- Student accounts are denied by the Worker before the privileged Auth-user listing runs. The UI renderer also has a direct Developer-role guard.
- The Developer Dashboard no longer displays the `1. Content` and `2. Push FCM` shortcut tabs. The content editor remains the initial Dashboard view, Users remains accessible, and the common notification bell opens the Developer Notification Center for the authorized developer. Students continue to receive the student inbox.

## Required one-time Google Cloud IAM verification

The code change adds OAuth scopes. The service account also needs permission on Firebase project `gen-lang-client-0312185195`.

1. Open Google Cloud Console → IAM & Admin → IAM for project `gen-lang-client-0312185195`.
2. Find the service account whose email is configured as Cloudflare Worker secret `FIREBASE_CLIENT_EMAIL`.
3. Grant **Identity Platform Admin** (`roles/identityplatform.admin`) or a least-privilege custom role containing `firebaseauth.users.get`.
4. Confirm the Identity Toolkit API is enabled for the same project.
5. Deploy the updated Worker from the `worker/` directory (`npx wrangler deploy`) using the existing Cloudflare account and secrets.
6. Sign in to EGD as the authorized developer and select Developer Dashboard → Users → Refresh Auth Users.

Do not put a service-account JSON, private key, access token, or refresh token in the website, APK, Git repository, or screenshots. Keep `FIREBASE_PRIVATE_KEY` and `FIREBASE_CLIENT_EMAIL` as Cloudflare Worker secrets.

## Local verification

From the repository root:

```bash
node worker/test-v420-auth-users-403-fix.mjs
node scripts/validate-android.mjs .
node scripts/validate-website.mjs .
node scripts/validate-version-manifest.mjs website/version.json
```

A local mock test cannot confirm the deployed service account's actual IAM binding. The final live check must be performed after Worker deployment against the existing Firebase project.
