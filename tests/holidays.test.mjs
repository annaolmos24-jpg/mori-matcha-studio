// Holiday loader (public/js/holidays.js): cache, v4 -> v3 -> stale -> built-in. Network is faked.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const core = require('../public/js/studio-core.js');
const H = require('../public/js/holidays.js');
const v4 = JSON.parse(readFileSync(new URL('./fixtures/nager-v4-us-2027.json', import.meta.url)));
const v3 = JSON.parse(readFileSync(new URL('./fixtures/nager-v3-us-2026.json', import.meta.url)));

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m };
}
function fakeFetch(routes) {
  const calls = [];
  const fn = async (url, opts) => {
    calls.push(url);
    assert.equal(opts.credentials, 'omit', 'no cookies to third parties');
    const r = routes(url);
    if (r instanceof Error) throw r;
    return { ok: r.status === 200, status: r.status, json: async () => r.body };
  };
  fn.calls = calls;
  return fn;
}
const NOW = new Date('2026-12-15T15:00:00Z');

test('v4 first, then cached for 7 days', async () => {
  const storage = memoryStorage();
  const f = fakeFetch((url) => (url.includes('nagerholidays.com/api/v4/Holidays/US/2027') ? { status: 200, body: v4 } : { status: 500 }));
  const r = await H.load([2027], { core, fetch: f, storage, now: NOW });
  assert.equal(r.holidays.length, 7);
  assert.deepEqual(r.sources, ['Nager.Date v4']);
  assert.equal(f.calls.length, 1);
  const again = await H.load([2027], { core, fetch: f, storage, now: new Date(NOW.getTime() + 6 * 86400000) });
  assert.equal(f.calls.length, 1, 'served from cache');
  assert.deepEqual(again.sources, ['Nager.Date v4 (saved)']);
  await H.load([2027], { core, fetch: f, storage, now: new Date(NOW.getTime() + 8 * 86400000) });
  assert.equal(f.calls.length, 2, 'refetched after 7 days');
});

test('v4 down -> v3 fallback (before its end of life)', async () => {
  const f = fakeFetch((url) => (url.includes('date.nager.at/api/v3/PublicHolidays/2026/US') ? { status: 200, body: v3 } : { status: 503 }));
  const r = await H.load([2026], { core, fetch: f, storage: memoryStorage(), now: NOW });
  assert.deepEqual(r.sources, ['Nager.Date v3']);
  assert.equal(r.holidays.length, 2);
  assert.equal(f.calls.length, 2);
});

test('v3 is not called after 2027-01-31', async () => {
  const f = fakeFetch(() => ({ status: 503 }));
  const r = await H.load([2027], { core, fetch: f, storage: memoryStorage(), now: new Date('2027-02-02T15:00:00Z') });
  assert.equal(f.calls.length, 1);
  assert.ok(f.calls[0].includes('nagerholidays.com'));
  assert.deepEqual(r.sources, ['built-in federal list']);
  assert.equal(r.degraded, true);
});

test('offline with an old cache uses the stale copy', async () => {
  const storage = memoryStorage();
  storage.setItem(H.KEY + '2027', JSON.stringify({ savedAt: NOW.getTime() - 30 * 86400000, source: 'Nager.Date v4', rows: core.filterHolidays(v4) }));
  const f = fakeFetch(() => new TypeError('Failed to fetch'));
  const r = await H.load([2027], { core, fetch: f, storage, now: NOW });
  assert.equal(r.holidays.length, 7);
  assert.equal(r.degraded, true);
});

test('everything down and no cache -> built-in federal list', async () => {
  const f = fakeFetch(() => new TypeError('Failed to fetch'));
  const r = await H.load([2026, 2027], { core, fetch: f, storage: memoryStorage(), now: NOW });
  assert.equal(r.holidays.length, 22);
  assert.equal(r.holidays[0].date, '2026-01-01');
});

test('a non-array or empty response is not trusted', async () => {
  const f = fakeFetch((url) => (url.includes('v4') ? { status: 200, body: { message: 'hi' } } : { status: 200, body: [] }));
  const r = await H.load([2027], { core, fetch: f, storage: memoryStorage(), now: NOW });
  assert.deepEqual(r.sources, ['built-in federal list']);
});
