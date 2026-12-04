/**
 * EGD Drafting Studio v3.9.7 — Strict Single-UID Developer Authorization
 * Primary verified Developer UID: wndMxxj8LmOGBYkJX7gklU9J9ty1 (shivangmanvar2009@gmail.com)
 * Older account 0EoG5jitg4RF0kv0uPlYU0yFCCl1 (shivangmanvar337@gmail.com) remains Student.
 * Never trusts email-only matches, client-provided isAdmin/role fields, or localStorage flags.
 */
export const PRIMARY_DEVELOPER_UID = 'wndMxxj8LmOGBYkJX7gklU9J9ty1';

function parseUidAllowlist(val) {
  return String(val || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function isAuthorizedAdmin(user, env = {}) {
  if (!user || typeof user !== 'object') return false;
  const uid = String(user.uid || '').trim();
  if (!uid) return false;

  // Reject any attempt to authorize via email or untrusted client flags alone.
  const configured = parseUidAllowlist(env?.ADMIN_UID_ALLOWLIST);
  const allowedUids = configured.length > 0 ? new Set(configured) : new Set([PRIMARY_DEVELOPER_UID]);
  return allowedUids.has(uid);
}
