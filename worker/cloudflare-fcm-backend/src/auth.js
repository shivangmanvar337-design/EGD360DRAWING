import { verifyFirebaseIdToken } from './firebase-auth.js';
export async function requireAuthenticatedUser(req, env) {
  const ah = req.headers.get('Authorization') || '';
  if (!ah.startsWith('Bearer ')) throw new Error('Missing Bearer token');
  return verifyFirebaseIdToken(ah.slice(7).trim(), env.FIREBASE_PROJECT_ID || 'gen-lang-client-0312185195');
}
