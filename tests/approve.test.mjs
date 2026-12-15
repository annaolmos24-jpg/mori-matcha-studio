import { test, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createHandler, commitMessage } from '../netlify/functions/approve.mjs';
import { findAgent } from '../netlify/functions/_lib/agents.mjs';
import { resetRateLimits } from '../netlify/functions/_lib/rate-limit.mjs';
import { guard, req, fakeFetch, FAKE_GITHUB_TOKEN } from './helpers.mjs';

const ENV = { GITHUB_TOKEN: FAKE_GITHUB_TOKEN };
const SHA = 'b'.repeat(40);
const okPut = (url, init) => ({ status: 200, body: { content: { path: 'x' }, commit: { sha: 'c'.repeat(40), html_url: `https://github.com/annaolmos24-jpg/mori-matcha-studio/commit/${'c'.repeat(40)}` } } });
const body = (files, extra = {}) => ({ agent: 'content-coordinator', summary: 'Add Jan 24 market', files, ...extra });

beforeEach(() => resetRateLimits());

function handler({ env = ENV, route = okPut } = {}) {
  const f = fakeFetch(route);
  return { h: createHandler({ env, fetch: f, guard: guard() }), f };
}

test('GET -> 405', async () => {
  const { h } = handler();
  assert.equal((await h(req('/api/approve', { method: 'GET' }))).status, 405);
});

test('no token -> 401, user role -> 403, GitHub never called', async () => {
  const { h, f } = handler();
  assert.equal((await h(req('/api/approve', { body: body([{ path: 'docs/a.md', content: 'x', baseSha: null }]) }))).status, 401);
  assert.equal((await h(req('/api/approve', { token: 'user', body: body([{ path: 'docs/a.md', content: 'x', baseSha: null }]) }))).status, 403);
  assert.equal(f.calls.length, 0);
});

test('missing GITHUB_TOKEN -> 503 with a clear message', async () => {
  const { h, f } = handler({ env: {} });
  const res = await h(req('/api/approve', { token: 'admin', body: body([{ path: 'docs/a.md', content: 'x', baseSha: null }]) }));
  assert.equal(res.status, 503);
  assert.match((await res.json()).error, /GITHUB_TOKEN/);
  assert.equal(f.calls.length, 0);
});

test('tampered requests are rejected on the server before any GitHub call', async () => {
  const { h, f } = handler();
  const bad = [
    body([{ path: '.github/workflows/deploy.yml', content: 'x', baseSha: null }]),
    body([{ path: 'netlify/functions/_lib/require-super-admin.mjs', content: 'x', baseSha: SHA }]),
    body([{ path: 'public/_headers', content: 'x', baseSha: SHA }]),
    body([{ path: 'supabase/migrations/002.sql', content: 'x', baseSha: null }]),
    body([{ path: '.env', content: 'x', baseSha: null }]),
    body([{ path: '.env.production', content: 'x', baseSha: null }]),
    body([{ path: 'netlify.toml', content: 'x', baseSha: SHA }]),
    body([{ path: 'docs/../netlify.toml', content: 'x', baseSha: SHA }]),
    body([{ path: 'public/js/agents.js', content: 'x', baseSha: SHA }]),
    body([{ path: 'docs/sales.csv', content: 'x', baseSha: null }]),
    body([{ path: 'docs/a.md', content: 'x', baseSha: 'not-a-sha' }]),
    body([{ path: 'docs/a.md', content: 'token sk-ant-api03-abcdefghijklmnop', baseSha: null }]),
    body([{ path: 'public/content/events.json', content: '[{oops', baseSha: SHA }]),
    body([{ path: 'docs/a.md', content: 'x'.repeat(100_001), baseSha: null }]),
    body(Array.from({ length: 6 }, (_, i) => ({ path: `docs/f${i}.md`, content: 'x', baseSha: null }))),
    body([{ path: 'docs/a.md', content: 'x', baseSha: null }, { path: 'docs/a.md', content: 'y', baseSha: null }]),
    body([]),
    body([{ path: 'docs/a.md', content: 'x', baseSha: null }], { agent: 'not-an-agent' }),
    'not json',
  ];
  for (const b of bad) {
    const res = await h(req('/api/approve', { token: 'admin', body: b }));
    assert.equal(res.status, 400, JSON.stringify(b).slice(0, 100));
  }
  const big = await h(req('/api/approve', { token: 'admin', body: 'x'.repeat(400_001) }));
  assert.equal(big.status, 413);
  assert.equal(f.calls.length, 0);
});

test('approve commits each file to main, one at a time, with the server-set message', async () => {
  let inFlight = 0;
  let maxInFlight = 0;
  const { h, f } = handler({
    route: async (url, init) => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((r) => setTimeout(r, 5));
      inFlight--;
      return okPut(url, init);
    },
  });
  const files = [
    { path: 'public/content/events.json', content: '[]\n', baseSha: SHA },
    { path: 'docs/market-plan.md', content: '# Plan\n', baseSha: null },
  ];
  const res = await h(req('/api/approve', { token: 'admin', body: body(files, { summary: 'Add Jan 24 market\n\nSigned-off-by: someone else' }) }));
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.commits.length, 2);
  assert.match(data.commits[0].commitUrl, /^https:\/\/github\.com\//);
  assert.equal(maxInFlight, 1, 'serial writes');
  assert.equal(f.calls.length, 2);
  const [first, second] = f.calls;
  assert.equal(first.url, 'https://api.github.com/repos/annaolmos24-jpg/mori-matcha-studio/contents/public/content/events.json');
  assert.equal(first.init.method, 'PUT');
  assert.equal(first.init.headers.Authorization, `Bearer ${FAKE_GITHUB_TOKEN}`);
  assert.equal(first.init.headers['X-GitHub-Api-Version'], '2022-11-28');
  const put = JSON.parse(first.init.body);
  assert.equal(put.branch, 'main');
  assert.equal(put.sha, SHA);
  assert.equal(Buffer.from(put.content, 'base64').toString(), '[]\n');
  assert.equal(put.message.split('\n')[0], 'Agent Console: Add Jan 24 market Signed-off-by: someone else');
  assert.match(put.message, /Proposed by Cami \(content-coordinator\)/);
  assert.ok(!('sha' in JSON.parse(second.init.body)), 'new file has no sha');
  assert.ok(!JSON.stringify(data).includes(FAKE_GITHUB_TOKEN));
});

test('stale sha -> 409 "changed since", stops, reports what was committed', async () => {
  let n = 0;
  const { h, f } = handler({ route: (url, init) => (++n === 2 ? { status: 409, body: { message: 'sha mismatch' } } : okPut(url, init)) });
  const files = [
    { path: 'docs/a.md', content: 'a', baseSha: SHA },
    { path: 'docs/b.md', content: 'b', baseSha: SHA },
    { path: 'docs/c.md', content: 'c', baseSha: SHA },
  ];
  const res = await h(req('/api/approve', { token: 'admin', body: body(files) }));
  assert.equal(res.status, 409);
  const data = await res.json();
  assert.match(data.error, /changed since/);
  assert.equal(data.failedPath, 'docs/b.md');
  assert.equal(data.commits.length, 1);
  assert.equal(f.calls.length, 2, 'stops after the conflict');
});

test('new file that already exists (422 without sha) is a conflict too', async () => {
  const { h } = handler({ route: () => ({ status: 422, body: { message: '"sha" wasn\'t supplied' } }) });
  const res = await h(req('/api/approve', { token: 'admin', body: body([{ path: 'docs/a.md', content: 'a', baseSha: null }]) }));
  assert.equal(res.status, 409);
});

test('GitHub rejects the token -> 502 with a fix, token never echoed or logged', async () => {
  const logs = [];
  const spy = mock.method(console, 'error', (...a) => logs.push(a.join(' ')));
  const { h } = handler({ route: () => ({ status: 401, body: { message: `Bad credentials ${FAKE_GITHUB_TOKEN}` } }) });
  const res = await h(req('/api/approve', { token: 'admin', body: body([{ path: 'docs/a.md', content: 'a', baseSha: SHA }]) }));
  spy.mock.restore();
  assert.equal(res.status, 502);
  const text = await res.text();
  assert.match(text, /GITHUB_TOKEN/);
  assert.ok(!text.includes(FAKE_GITHUB_TOKEN));
  assert.ok(!logs.join('\n').includes(FAKE_GITHUB_TOKEN));
});

test('commit message is single-line ASCII title plus a fixed body', () => {
  const msg = commitMessage(findAgent('copywriter'), 'Hi\r\n‮evil\u0007 ' + 'x'.repeat(200));
  const [title] = msg.split('\n');
  assert.ok(title.length <= 'Agent Console: '.length + 72);
  assert.ok(/^[\x20-\x7E]+$/.test(title));
  assert.equal(commitMessage(findAgent('copywriter'), '').split('\n')[0], 'Agent Console: update from Juno');
});
