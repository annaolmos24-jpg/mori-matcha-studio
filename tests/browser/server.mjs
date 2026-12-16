// Local test server for the browser suite. Serves public/ with the headers
// from public/_headers (so the real CSP applies) and runs the real Netlify
// function handlers with mocked Supabase, Claude and GitHub. No network.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { createHash } from 'node:crypto';
import { createHandler as chat } from '../../netlify/functions/agent-chat.mjs';
import { createHandler as approve } from '../../netlify/functions/approve.mjs';
import { createHandler as agents } from '../../netlify/functions/agents.mjs';
import { createHandler as agentsPublic } from '../../netlify/functions/agents-public.mjs';

const PUBLIC = new URL('../../public/', import.meta.url).pathname;
export const ADMIN_TOKEN = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJhZG1pbiJ9.admin-sig';
export const USER_TOKEN = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyIn0.user-sig';
export const ADMIN = { id: '00000000-0000-4000-8000-0000000000aa', email: 'admin@example.com' };
export const USER = { id: '00000000-0000-4000-8000-0000000000bb', email: 'user@example.com' };

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' };

function parseHeaders(text) {
  const rules = [];
  let cur = null;
  for (const line of text.split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) { cur = { pattern: line.trim(), headers: {} }; rules.push(cur); continue; }
    const i = line.indexOf(':');
    cur.headers[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return rules;
}
function headersFor(rules, path) {
  const out = {};
  for (const r of rules) {
    const re = new RegExp('^' + r.pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
    if (re.test(path)) Object.assign(out, r.headers);
  }
  return out;
}

// In-memory GitHub repo and fake Claude.
const sha = (s) => createHash('sha1').update(s).digest('hex');
export const state = {
  files: new Map(),
  commits: [],
  claudeCalls: [],
  nextReply: null,
  putDelayMs: 300,
};
async function resetRepo() {
  state.files.clear();
  state.commits.length = 0;
  state.claudeCalls.length = 0;
  for (const p of ['public/content/events.json', 'public/content/calendar.json']) {
    const content = await readFile(new URL(`../../${p}`, import.meta.url), 'utf8');
    state.files.set(p, { content, sha: sha(content) });
  }
}

async function fakeUpstream(url, init = {}) {
  const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  if (url === 'https://api.anthropic.com/v1/messages') {
    const body = JSON.parse(init.body);
    state.claudeCalls.push({ model: body.model, max_tokens: body.max_tokens, last: body.messages.at(-1).content, key: init.headers['x-api-key'] });
    const reply = state.nextReply || { message: 'Happy to help!', summary: '', files: [] };
    return json(200, { content: [{ type: 'text', text: JSON.stringify(reply) }], stop_reason: 'end_turn' });
  }
  const m = /^https:\/\/api\.github\.com\/repos\/annaolmos24-jpg\/mori-matcha-studio\/contents\/(.+?)(\?ref=main)?$/.exec(url);
  if (m) {
    if (init.headers?.Authorization !== 'Bearer test-github-token') return json(401, { message: 'Bad credentials' });
    const path = decodeURIComponent(m[1]);
    const f = state.files.get(path);
    if (!init.method || init.method === 'GET') {
      return f ? json(200, { type: 'file', encoding: 'base64', content: Buffer.from(f.content).toString('base64'), sha: f.sha }) : json(404, { message: 'Not Found' });
    }
    const body = JSON.parse(init.body);
    await new Promise((r) => setTimeout(r, state.putDelayMs));
    if (f && body.sha !== f.sha) return json(409, { message: 'does not match' });
    if (!f && body.sha) return json(404, { message: 'Not Found' });
    if (f && !body.sha) return json(422, { message: 'sha wasn\'t supplied' });
    const content = Buffer.from(body.content, 'base64').toString('utf8');
    state.files.set(path, { content, sha: sha(content) });
    const commitSha = sha(path + content + state.commits.length);
    state.commits.push({ path, content, message: body.message, branch: body.branch, baseSha: body.sha || null });
    return json(200, { content: { path }, commit: { sha: commitSha, html_url: `https://github.com/annaolmos24-jpg/mori-matcha-studio/commit/${commitSha}` } });
  }
  return json(599, { message: 'unexpected upstream ' + url });
}

const guard = {
  env: { SUPABASE_URL: 'https://example-ref.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test' },
  createClient: () => {
    let id;
    const users = { [ADMIN_TOKEN]: ADMIN, [USER_TOKEN]: USER };
    const roles = { [ADMIN.id]: 'super_admin', [USER.id]: 'user' };
    return {
      auth: { async getUser(t) { return users[t] ? { data: { user: users[t] }, error: null } : { data: { user: null }, error: { message: 'bad' } }; } },
      from() { return { select() { return this; }, eq(_c, v) { id = v; return this; }, async maybeSingle() { return { data: roles[id] ? { role: roles[id] } : null, error: null }; } }; },
    };
  },
};
const env = { ANTHROPIC_API_KEY: 'test-anthropic-key', GITHUB_TOKEN: 'test-github-token' };
const routes = {
  '/api/agent-chat': chat({ env, fetch: fakeUpstream, guard }),
  '/api/approve': approve({ env, fetch: fakeUpstream, guard }),
  '/api/agents': agents({ guard }),
  '/api/agents-public': agentsPublic(),
};

export async function start(port = 0) {
  const rules = parseHeaders(await readFile(join(PUBLIC, '_headers'), 'utf8'));
  await resetRepo();
  const apiHits = [];
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const path = decodeURIComponent(url.pathname);
    const base = headersFor(rules, path);
    if (routes[path]) {
      apiHits.push(path);
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const request = new Request(url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) });
      const r = await routes[path](request);
      res.writeHead(r.status, { ...base, ...Object.fromEntries(r.headers) });
      res.end(Buffer.from(await r.arrayBuffer()));
      return;
    }
    if (path === '/__test/state') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ commits: state.commits, claudeCalls: state.claudeCalls, apiHits })); return; }
    let file = normalize(join(PUBLIC, path === '/' ? 'index.html' : path));
    if (!file.startsWith(PUBLIC) || path.includes('_headers')) { res.writeHead(404); res.end(); return; }
    try {
      if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
      const data = await readFile(file);
      res.writeHead(200, { ...base, 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' });
      res.end(data);
    } catch {
      res.writeHead(404, { ...base, 'Content-Type': 'text/html' });
      res.end('<!doctype html><title>Not found</title><h1>Not found</h1>');
    }
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  return { server, port: server.address().port, apiHits, resetRepo };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const { port } = await start(Number(process.env.PORT || 8899));
  console.log(`test server on http://127.0.0.1:${port}`);
}
