// Agent Console tests. No network: Claude, GitHub, Supabase and Blobs are all faked.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { checkWrite, checkWritePath, canRead, cleanPath } from '../netlify/functions/_lib/repo-policy.mjs';
import { decide } from '../netlify/functions/_lib/rate-limit.mjs';
import { createAgentChat, trimHistory } from '../netlify/functions/agent-chat.mjs';
import { createApprove, validateApproval } from '../netlify/functions/approve.mjs';

const USER = { id: '00000000-0000-4000-8000-000000000001' };
const ENV = { ANTHROPIC_API_KEY: 'test', GITHUB_TOKEN: 'test' };
const SHA_A = 'a'.repeat(40);
const SHA_B = 'b'.repeat(40);
const okGuard = async () => ({ ok: true, user: USER });
const post = (body) => new Request('http://localhost/api/x', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});

// ---------- repo policy ----------

test('policy: allowed folders and types', () => {
  for (const p of ['content/events.json', 'docs/plan.md', 'knowledge/copywriter/notes.md', '.claude/agents/copywriter.md']) {
    assert.equal(checkWritePath(p).ok, true, p);
  }
});

test('policy: blocks code, settings, secrets and tricks', () => {
  for (const p of [
    'netlify/functions/approve.mjs', 'netlify.toml', 'public/_headers', 'public/index.html', 'package.json',
    '.claude/skills/x/SKILL.md', '.claude/settings.json', '.github/workflows/x.md', '.env', 'docs/.env',
    'docs/../netlify.toml', '/docs/a.md', 'docs//a.md', 'docs\\a.md', 'docs/a.js', 'docs/a.html',
    'knowledge/.hidden/a.md', '.claude/agents/../settings.json', 'CLAUDE.md', 'README.md',
  ]) {
    assert.equal(checkWritePath(p).ok, false, p);
  }
});

test('policy: content checks', () => {
  assert.equal(checkWrite('content/a.json', '{"ok":true}').ok, true);
  assert.equal(checkWrite('content/a.json', '{broken').ok, false);
  assert.equal(checkWrite('docs/a.md', 'x'.repeat(201 * 1024)).ok, false);
  assert.equal(checkWrite('docs/a.md', 'bad\u0000').ok, false);
  assert.equal(checkWrite('docs/a.md', 42).ok, false);
});

test('policy: reading', () => {
  assert.equal(canRead(''), true);
  assert.equal(canRead('knowledge/copywriter'), true);
  assert.equal(canRead('.env'), false);
  assert.equal(canRead('config/.env.local'), false);
  assert.equal(canRead('../etc/passwd'), false);
  assert.equal(cleanPath(' docs/a.md '), 'docs/a.md');
});

// ---------- rate limit ----------

test('rate limit: 30 per hour, then a wait', () => {
  const now = 10_000_000_000;
  let hits = [];
  for (let i = 0; i < 30; i++) {
    const r = decide(hits, now + i);
    assert.equal(r.allowed, true);
    hits = r.hits;
  }
  const blocked = decide(hits, now + 31);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec > 3500);
  assert.equal(decide(hits, now + 60 * 60 * 1000 + 1).allowed, true);
});

test('rate limit: 150 per day', () => {
  const now = 10_000_000_000;
  const hits = Array.from({ length: 150 }, (_, i) => now - 2 * 60 * 60 * 1000 - i * 1000);
  assert.equal(decide(hits, now).allowed, false);
});

// ---------- fakes ----------

function fakeGitHub(files = {}) {
  const calls = { commits: [], reads: [] };
  return {
    calls,
    branch: 'main',
    repo: 'o/r',
    async headSha() { return 'c'.repeat(40); },
    async getFile(path) {
      calls.reads.push(path);
      return files[path] ? { content: files[path].content, sha: files[path].sha, size: files[path].content.length } : null;
    },
    async listDir(path) { return [{ name: 'events.json', path: `${path}/events.json`, type: 'file' }]; },
    async commitFiles(parent, list, message) {
      calls.commits.push({ parent, list, message });
      return { sha: 'd'.repeat(40), url: 'https://github.com/o/r/commit/ddd' };
    },
  };
}

function fakeClaude(script) {
  const calls = [];
  return {
    calls,
    messages: {
      async create(params) {
        calls.push(JSON.parse(JSON.stringify(params)));
        const next = script.shift();
        if (next instanceof Error) throw next;
        return { usage: { input_tokens: 10, output_tokens: 5 }, ...next };
      },
    },
  };
}

const REPO = {
  'CLAUDE.md': { content: '# Team', sha: SHA_A },
  '.claude/agents/content-coordinator.md': { content: 'You are Cami.', sha: SHA_A },
  'content/events.json': { content: '{"events":[]}', sha: SHA_B },
};

// ---------- agent chat ----------

test('chat: reads a file, proposes a change, blocks a bad path', async () => {
  const claude = fakeClaude([
    { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 't1', name: 'read_file', input: { path: 'content/events.json' } }] },
    { stop_reason: 'tool_use', content: [
      { type: 'text', text: 'Adding the market.' },
      { type: 'tool_use', id: 't2', name: 'propose_changes', input: { summary: 'Add Sunday market', files: [
        { path: 'content/events.json', content: '{"events":["market"]}', reason: 'New event' },
        { path: 'netlify.toml', content: 'x', reason: 'sneaky' },
      ] } },
    ] },
    { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Done, take a look.' }] },
  ]);
  const github = fakeGitHub(REPO);
  const chat = createAgentChat({ requireSuperAdmin: okGuard, takeChatSlot: async () => ({ allowed: true }), env: ENV, anthropic: claude, github });
  const res = await chat(post({ agent: 'content-coordinator', messages: [{ role: 'user', content: 'Add the market' }] }));
  const out = await res.json();
  assert.equal(res.status, 200);
  assert.equal(out.reply, 'Adding the market.\n\nDone, take a look.');
  assert.equal(out.proposal.files.length, 1);
  assert.equal(out.proposal.files[0].path, 'content/events.json');
  assert.equal(out.proposal.files[0].baseSha, SHA_B);
  assert.equal(out.proposal.files[0].oldContent, '{"events":[]}');
  assert.equal(out.proposal.rejected[0].path, 'netlify.toml');
  assert.equal(claude.calls[0].model, 'claude-sonnet-5-5');
  assert.match(claude.calls[0].system, /You are Cami/);
  const toolResult = claude.calls[1].messages.at(-1).content[0];
  assert.equal(toolResult.content, '{"events":[]}');
  assert.equal(github.calls.commits.length, 0, 'chat never commits');
});

test('chat: rejects unknown agent before any Claude call', async () => {
  const claude = fakeClaude([]);
  const chat = createAgentChat({ requireSuperAdmin: okGuard, takeChatSlot: async () => ({ allowed: true }), env: ENV, anthropic: claude, github: fakeGitHub() });
  const res = await chat(post({ agent: 'hacker', messages: [{ role: 'user', content: 'hi' }] }));
  assert.equal(res.status, 400);
  assert.equal(claude.calls.length, 0);
});

test('chat: rate limited -> 429 with Retry-After, no Claude call', async () => {
  const claude = fakeClaude([]);
  const chat = createAgentChat({ requireSuperAdmin: okGuard, takeChatSlot: async () => ({ allowed: false, retryAfterSec: 120 }), env: ENV, anthropic: claude, github: fakeGitHub(REPO) });
  const res = await chat(post({ agent: 'copywriter', messages: [{ role: 'user', content: 'hi' }] }));
  assert.equal(res.status, 429);
  assert.equal(res.headers.get('Retry-After'), '120');
  assert.equal(claude.calls.length, 0);
});

test('chat: missing keys -> 503, no Claude call', async () => {
  const claude = fakeClaude([]);
  const chat = createAgentChat({ requireSuperAdmin: okGuard, takeChatSlot: async () => ({ allowed: true }), env: {}, anthropic: claude, github: fakeGitHub(REPO) });
  const res = await chat(post({ agent: 'copywriter', messages: [{ role: 'user', content: 'hi' }] }));
  assert.equal(res.status, 503);
});

test('chat: not super_admin -> guard response, nothing else runs', async () => {
  let slotTaken = false;
  const guard = async () => ({ ok: false, response: new Response(null, { status: 403 }) });
  const chat = createAgentChat({ requireSuperAdmin: guard, takeChatSlot: async () => { slotTaken = true; return { allowed: true }; }, env: ENV });
  const res = await chat(post({ agent: 'copywriter', messages: [{ role: 'user', content: 'hi' }] }));
  assert.equal(res.status, 403);
  assert.equal(slotTaken, false);
});

test('chat: Claude spend limit -> friendly 429', async () => {
  const err = Object.assign(new Error('limit'), { status: 429 });
  const chat = createAgentChat({ requireSuperAdmin: okGuard, takeChatSlot: async () => ({ allowed: true }), env: ENV, anthropic: fakeClaude([err]), github: fakeGitHub(REPO) });
  const res = await chat(post({ agent: 'content-coordinator', messages: [{ role: 'user', content: 'hi' }] }));
  assert.equal(res.status, 429);
});

test('chat: history is trimmed and starts with the user', () => {
  const msgs = Array.from({ length: 30 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: String(i) }));
  const t = trimHistory(msgs);
  assert.ok(t.length <= 20);
  assert.equal(t[0].role, 'user');
});

// ---------- approve ----------

test('approve: validates paths again on the server', () => {
  assert.match(validateApproval({ files: [{ path: 'netlify.toml', newContent: 'x', baseSha: null }] }).error, /only change/);
  assert.match(validateApproval({ files: [{ path: 'docs/a.md', newContent: 'x', baseSha: 'nope' }] }).error, /version/);
  assert.match(validateApproval({ files: [] }).error, /no files/);
  const many = Array.from({ length: 11 }, (_, i) => ({ path: `docs/${i}.md`, newContent: 'x', baseSha: null }));
  assert.match(validateApproval({ files: many }).error, /At most/);
});

test('approve: commits once when every file is unchanged since the proposal', async () => {
  const github = fakeGitHub(REPO);
  const approve = createApprove({ requireSuperAdmin: okGuard, env: ENV, github });
  const res = await approve(post({ agent: 'content-coordinator', summary: 'Add Sunday market', files: [
    { path: 'content/events.json', newContent: '{"events":["market"]}', baseSha: SHA_B },
    { path: 'docs/new-note.md', newContent: '# hi', baseSha: null },
  ] }));
  const out = await res.json();
  assert.equal(res.status, 200);
  assert.equal(github.calls.commits.length, 1);
  assert.equal(github.calls.commits[0].list.length, 2);
  assert.match(github.calls.commits[0].message, /^content-coordinator: Add Sunday market/);
  assert.doesNotMatch(github.calls.commits[0].message, /0000-4000/);
  assert.equal(out.url, 'https://github.com/o/r/commit/ddd');
});

test('approve: stale file -> 409 and no commit', async () => {
  const github = fakeGitHub(REPO);
  const approve = createApprove({ requireSuperAdmin: okGuard, env: ENV, github });
  const res = await approve(post({ files: [{ path: 'content/events.json', newContent: '{}', baseSha: SHA_A }] }));
  assert.equal(res.status, 409);
  assert.equal(github.calls.commits.length, 0);
});

test('approve: "new" file that now exists -> 409', async () => {
  const github = fakeGitHub(REPO);
  const approve = createApprove({ requireSuperAdmin: okGuard, env: ENV, github });
  const res = await approve(post({ files: [{ path: 'content/events.json', newContent: '{}', baseSha: null }] }));
  assert.equal(res.status, 409);
});

test('approve: missing token -> 503', async () => {
  const approve = createApprove({ requireSuperAdmin: okGuard, env: {} });
  const res = await approve(post({ files: [{ path: 'docs/a.md', newContent: 'x', baseSha: null }] }));
  assert.equal(res.status, 503);
});
