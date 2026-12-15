// POST /api/approve
// Body: { agent, summary, files: [{ path, content, baseSha }] }
// Commits approved files to annaolmos24-jpg/mori-matcha-studio main through
// the GitHub Contents API, one file at a time (GitHub says no parallel writes).
// The super_admin guard runs first. Paths, sizes and content are re-checked
// here; the browser's checks are never trusted. GITHUB_TOKEN from Netlify env
// only, never logged or returned.
import { requireSuperAdmin, json } from './_lib/require-super-admin.mjs';
import { findAgent } from './_lib/agents.mjs';
import { putFile, GitHubError } from './_lib/github.mjs';
import { checkPath, checkContent, LIMITS } from './_lib/path-policy.mjs';
import { rateLimit } from './_lib/rate-limit.mjs';

const MAX_BODY_BYTES = 400_000;
const SHA_RE = /^[0-9a-f]{40}$/;

export function commitMessage(agent, summary) {
  const clean = String(summary || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\x20-\x7E]/g, '')
    .trim()
    .slice(0, 72);
  const title = `Agent Console: ${clean || 'update from ' + agent.displayName}`;
  return `${title}\n\nProposed by ${agent.displayName} (${agent.name}) in the Studio Agent Console.\nReviewed as a diff and approved by the Studio admin.`;
}

export function validateFiles(files) {
  if (!Array.isArray(files) || !files.length) return { error: 'No files to commit' };
  if (files.length > LIMITS.maxFiles) return { error: `At most ${LIMITS.maxFiles} files per approval` };
  const seen = new Set();
  let total = 0;
  const out = [];
  for (const f of files) {
    const path = f?.path;
    const why = checkPath(path) || checkContent(path, f?.content);
    if (why) return { error: `${typeof path === 'string' ? path.slice(0, 200) : 'file'}: ${why}` };
    if (seen.has(path)) return { error: `${path}: listed twice` };
    seen.add(path);
    if (f.baseSha != null && !SHA_RE.test(f.baseSha)) return { error: `${path}: bad base version` };
    total += Buffer.byteLength(f.content, 'utf8');
    out.push({ path, content: f.content, baseSha: f.baseSha || null });
  }
  if (total > LIMITS.maxTotalBytes) return { error: 'Change is too big to approve in one go' };
  return { files: out };
}

export function createHandler(deps = {}) {
  const env = deps.env ?? process.env;
  const fetchImpl = deps.fetch ?? fetch;
  return async (req) => {
    if (req.method !== 'POST') return json(405, { error: 'Method not allowed' }, { Allow: 'POST' });

    const access = await requireSuperAdmin(req, deps.guard);
    if (!access.ok) return access.response;

    const limited = rateLimit(`approve:${access.user.id}`, { limit: 20, windowMs: 3_600_000 });
    if (!limited.ok) return json(429, { error: 'Too many approvals this hour. Try again later.' }, { 'Retry-After': String(limited.retryAfter) });

    const text = await req.text();
    if (Buffer.byteLength(text, 'utf8') > MAX_BODY_BYTES) return json(413, { error: 'Change is too big to approve in one go' });
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      return json(400, { error: 'Request must be JSON' });
    }

    const agent = findAgent(body?.agent, deps.manifest);
    if (!agent) return json(400, { error: 'Unknown agent' });
    const checked = validateFiles(body?.files);
    if (checked.error) return json(400, { error: checked.error });

    const token = env.GITHUB_TOKEN;
    if (!token) {
      return json(503, { error: 'Approve is not set up yet. Add GITHUB_TOKEN in Netlify (Site configuration > Environment variables, marked "Contains secret values"), then trigger a new deploy.' });
    }

    const message = commitMessage(agent, body?.summary);
    const commits = [];
    for (const f of checked.files) {
      try {
        commits.push(await putFile({ path: f.path, content: f.content, sha: f.baseSha, message }, { token, fetchImpl }));
      } catch (err) {
        const status = err instanceof GitHubError ? err.status : 502;
        const error = err instanceof GitHubError ? err.message : 'Could not reach GitHub. Try again.';
        if (!(err instanceof GitHubError)) console.error('approve: unexpected error committing a file');
        return json(status, { error, commits, failedPath: f.path });
      }
    }
    return json(200, { commits });
  };
}

export default createHandler();

export const config = { path: '/api/approve', method: 'POST' };
