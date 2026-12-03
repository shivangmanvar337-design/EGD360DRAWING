let tok = null, exp = 0;
function b64u(x) {
  const b = typeof x === 'string' ? new TextEncoder().encode(x) : new Uint8Array(x);
  return btoa(String.fromCharCode(...b)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
function pemBuf(pem) {
  const clean = pem.replace(/\\n/g,'\n').replace(/-----[^-]+-----/g,'').replace(/\s+/g,'');
  return Uint8Array.from(atob(clean), c => c.charCodeAt(0)).buffer;
}
export async function getGoogleOAuthToken(env) {
  if (tok && Date.now() < exp - 60000) return tok;
  const now = Math.floor(Date.now()/1000);
  const inp = `${b64u(JSON.stringify({alg:'RS256',typ:'JWT'}))}.${b64u(JSON.stringify({iss:env.FIREBASE_CLIENT_EMAIL,scope:'https://www.googleapis.com/auth/firebase.messaging https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/devstorage.read_write https://www.googleapis.com/auth/firebase.database',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600}))}`;
  const key = await crypto.subtle.importKey('pkcs8', pemBuf(env.FIREBASE_PRIVATE_KEY), {name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'}, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(inp));
  const res = await fetch('https://oauth2.googleapis.com/token', { method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded'}, body: new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion:`${inp}.${b64u(sig)}`}) });
  const d = await res.json();
  if (!d.access_token) throw new Error('OAuth failed');
  tok = d.access_token; exp = Date.now() + (d.expires_in || 3600)*1000;
  return tok;
}
