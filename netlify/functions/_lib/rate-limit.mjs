// Per-user limit on agent chat, so a stuck tab or a stolen session can't run up the
// Anthropic bill. Stored in Netlify Blobs (no extra setup on Netlify).
// If the store can't be reached we refuse the request: spend safety comes first.

import { getStore } from '@netlify/blobs';

export const LIMITS = { perHour: 30, perDay: 150 };
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** Pure part, easy to test: returns { allowed, hits, retryAfterSec }. */
export function decide(previousHits, now, limits = LIMITS) {
  const hits = (Array.isArray(previousHits) ? previousHits : []).filter(
    (t) => typeof t === 'number' && t > now - DAY && t <= now,
  );
  const lastHour = hits.filter((t) => t > now - HOUR);
  if (lastHour.length >= limits.perHour) {
    return { allowed: false, hits, retryAfterSec: Math.ceil((lastHour[0] + HOUR - now) / 1000) };
  }
  if (hits.length >= limits.perDay) {
    return { allowed: false, hits, retryAfterSec: Math.ceil((hits[0] + DAY - now) / 1000) };
  }
  return { allowed: true, hits: [...hits, now], retryAfterSec: 0 };
}

/** @returns {Promise<{allowed: boolean, retryAfterSec: number}>} */
export async function takeChatSlot(userId, { store, now = Date.now() } = {}) {
  const s = store ?? getStore({ name: 'agent-usage', consistency: 'strong' });
  const key = `chat/${userId}`;
  const saved = (await s.get(key, { type: 'json' })) || {};
  const result = decide(saved.hits, now);
  if (result.allowed) await s.setJSON(key, { hits: result.hits });
  return { allowed: result.allowed, retryAfterSec: result.retryAfterSec };
}
