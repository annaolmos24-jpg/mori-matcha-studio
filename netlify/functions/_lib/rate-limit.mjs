// Best-effort per-user rate limit. In memory, so it resets when Netlify
// starts a new function instance; the hard spend cap is the Anthropic
// workspace limit (secure-by-design rule 3). Good enough for one admin.
const buckets = new Map();

export function rateLimit(key, { limit, windowMs, now = Date.now() }) {
  const hits = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) {
    buckets.set(key, hits);
    return { ok: false, retryAfter: Math.ceil((windowMs - (now - hits[0])) / 1000) };
  }
  hits.push(now);
  buckets.set(key, hits);
  return { ok: true };
}

export function resetRateLimits() {
  buckets.clear();
}
