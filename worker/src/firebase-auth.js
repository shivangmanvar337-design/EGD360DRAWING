let jwksCache = null, jwksExp = 0;
function b64u(s) {
  const bin = atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, c => c.charCodeAt(0));
}
async function getJwks() {
  if (jwksCache && Date.now() < jwksExp) return jwksCache;
  const r = await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com');
  jwksCache = (await r.json()).keys || []; jwksExp = Date.now() + 3600000;
  return jwksCache;
}
export async function verifyFirebaseIdToken(tok, projectId) {
  const p = String(tok || '').split('.'); if (p.length !== 3) throw new Error('Invalid JWT format');
  const h = JSON.parse(new TextDecoder().decode(b64u(p[0])));
  const pl = JSON.parse(new TextDecoder().decode(b64u(p[1])));
  if (pl.aud !== projectId) throw new Error('Token project mismatch');
  if (pl.iss !== `https://securetoken.google.com/${projectId}`) throw new Error('Token issuer mismatch');
  if (pl.exp <= Date.now() / 1000) throw new Error('Token expired');
  const jwk = (await getJwks()).find(k => k.kid === h.kid);
  if (!jwk) throw new Error('Unknown signing key');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64u(p[2]), new TextEncoder().encode(`${p[0]}.${p[1]}`));
  if (!ok) throw new Error('Invalid token signature');
  return {
    uid: pl.sub,
    email: String(pl.email || '').trim().toLowerCase(),
    emailVerified: pl.email_verified === true,
    admin: pl.admin === true || pl.role === 'developer'
  };
}
