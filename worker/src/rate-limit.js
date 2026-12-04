const buckets = new Map();
const dedup = new Map();
export function checkRateLimit(key, max = 30, winMs = 60000) {
  const now = Date.now(), e = buckets.get(key) || { c: 0, r: now + winMs };
  if (now > e.r) { e.c = 0; e.r = now + winMs; }
  e.c += 1; buckets.set(key, e);
  return { allowed: e.c <= max };
}
export function isDuplicateBroadcast(k, ttl = 20000) {
  const now = Date.now();
  if (dedup.has(k) && now - dedup.get(k) < ttl) return true;
  dedup.set(k, now); return false;
}
