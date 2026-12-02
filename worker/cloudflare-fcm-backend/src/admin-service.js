const AUTHORIZED_DEV_UIDS = [
  'wndMxxj8LmOGBYkJX7gklU9J9ty1',
  '0EoG5jitg4RF0kv0uPlYU0yFCCl1'
];
const AUTHORIZED_DEV_EMAILS = [
  'shivangmanvar2009@gmail.com',
  'shivangmanvar337@gmail.com'
];

function parseCsvList(val, toLower = false) {
  return String(val || '')
    .split(',')
    .map(s => (toLower ? s.trim().toLowerCase() : s.trim()))
    .filter(Boolean);
}

/**
 * Shared Server-Side Developer Authorization for BOTH Android APK and Website.
 * Authorizes shivangmanvar337@gmail.com (0EoG5jitg4RF0kv0uPlYU0yFCCl1) and preserves
 * previously authorized developer account without silently revoking permissions.
 * All normal student accounts are strictly rejected with HTTP 403.
 */
export function isAuthorizedAdmin(user, env = {}) {
  if (!user || !user.uid) return false;
  if (user.admin === true) return true;

  const allowedUids = new Set([...AUTHORIZED_DEV_UIDS, ...parseCsvList(env?.ADMIN_UID_ALLOWLIST, false)]);
  if (allowedUids.has(String(user.uid).trim())) return true;

  const email = String(user.email || '').trim().toLowerCase();
  if (email) {
    const allowedEmails = new Set([...AUTHORIZED_DEV_EMAILS, ...parseCsvList(env?.ADMIN_EMAIL_ALLOWLIST, true)]);
    if (allowedEmails.has(email)) return true;
  }

  return false;
}
