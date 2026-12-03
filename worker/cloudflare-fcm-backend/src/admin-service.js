/**
 * Server-side Developer role allowlist.
 * The authenticated Firebase UID is the only identity used for authorization.
 * Email addresses and client-provided custom flags are never trusted here.
 * Keep this UID in sync with the reviewed production Developer account.
 */
const PRIMARY_DEVELOPER_UID = 'wndMxxj8LmOGBYkJX7gklU9J9ty1';

function parseCsvList(value) {
  return String(value || '').split(',').map(x => x.trim()).filter(Boolean);
}

export function isAuthorizedAdmin(user, env = {}) {
  if (!user || typeof user.uid !== 'string' || !user.uid.trim()) return false;
  const configured = parseCsvList(env?.ADMIN_UID_ALLOWLIST);
  const allowlist = new Set([PRIMARY_DEVELOPER_UID, ...configured]);
  return allowlist.has(user.uid.trim());
}

export function getAuthorizedDeveloperUids(env = {}) {
  return [...new Set([PRIMARY_DEVELOPER_UID, ...parseCsvList(env?.ADMIN_UID_ALLOWLIST)])];
}
