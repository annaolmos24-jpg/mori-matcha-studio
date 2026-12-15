// POST /api/approve
// Commits a reviewed proposal to main as ONE commit, then Netlify redeploys.
// The browser sends what Oriana saw; everything is checked again here:
// super_admin, path allowlist, size, JSON validity, file count, and that each
// file is still exactly the version the diff was built from (baseSha).
//
// Env: GITHUB_TOKEN (secret, Netlify UI only), optional GITHUB_REPO, GITHUB_BRANCH.

import { requireSuperAdmin as realGuard, json } from './_lib/require-super-admin.mjs';
import { createGitHub, githubConfig, GitHubError } from './_lib/github.mjs';
import { checkWrite, MAX_FILES_PER_APPROVAL } from './_lib/repo-policy.mjs';
import { AGENTS } from './_lib/agents.mjs';

const SHA_RE = /^[0-9a-f]{40}$/;

export function validateApproval(body) {
  if (!body || typeof body !== 'object') return { error: 'Send the proposal to approve.' };
  const files = body.files;
  if (!Array.isArray(files) || files.length === 0) return { error: 'There are no files to commit.' };
  if (files.length > MAX_FILES_PER_APPROVAL) return { error: `At most ${MAX_FILES_PER_APPROVAL} files per approval.` };
  const clean = [];
  const seen = new Set();
  for (const f of files) {
    const check = checkWrite(f?.path, f?.newContent);
    if (!check.ok) return { error: `${String(f?.path ?? 'A file')}: ${check.reason}` };
    if (seen.has(check.path)) return { error: `${check.path} is listed twice.` };
    seen.add(check.path);
    if (f.baseSha !== null && !(typeof f.baseSha === 'string' && SHA_RE.test(f.baseSha))) {
      return { error: `${check.path}: missing file version.` };
    }
    clean.push({ path: check.path, content: f.newContent, baseSha: f.baseSha });
  }
  const agent = AGENTS.includes(body.agent) ? body.agent : 'agent';
  const summary = typeof body.summary === 'string'
    ? body.summary.replace(/[\r\n]+/g, ' ').replace(/[^\p{L}\p{N}\p{P}\p{Zs}]/gu, '').trim().slice(0, 120)
    : '';
  return { files: clean, agent, summary: summary || 'Update from the Agent Console' };
}

export function createApprove(deps = {}) {
  const guard = deps.requireSuperAdmin ?? realGuard;
  const env = deps.env ?? process.env;

  return async (req) => {
    if (req.method !== 'POST') return json(405, { error: 'Method not allowed' }, { Allow: 'POST' });

    const access = await guard(req);
    if (!access.ok) return access.response;

    let body;
    try { body = await req.json(); } catch { return json(400, { error: 'Send the proposal to approve.' }); }
    const v = validateApproval(body);
    if (v.error) return json(400, { error: v.error });

    if (!env.GITHUB_TOKEN) {
      console.error('approve: GITHUB_TOKEN is not set');
      return json(503, { error: "Approve isn't connected yet. Add the GitHub token in Netlify." });
    }

    let github;
    try { github = deps.github ?? createGitHub(githubConfig(env)); } catch {
      return json(503, { error: "Approve isn't connected yet. Add the GitHub token in Netlify." });
    }

    try {
      const head = await github.headSha();
      for (const f of v.files) {
        const current = await github.getFile(f.path, head);
        const currentSha = current ? current.sha : null;
        if (currentSha !== f.baseSha) {
          return json(409, { error: `${f.path} changed since the agent proposed this. Ask the agent again.` });
        }
      }
      const message = `${v.agent}: ${v.summary}\n\nApproved in the Mori Matcha Studio Agent Console.`;
      const commit = await github.commitFiles(head, v.files.map(({ path, content }) => ({ path, content })), message);
      return json(200, { ok: true, commit: commit.sha, url: commit.url, files: v.files.map((f) => f.path) });
    } catch (err) {
      if (err instanceof GitHubError && err.status === 409) {
        return json(409, { error: 'Something else changed on GitHub at the same time. Ask the agent again.' });
      }
      console.error('approve: GitHub failed', err?.status, err?.message);
      if (err instanceof GitHubError && (err.status === 401 || err.status === 403)) {
        return json(503, { error: 'GitHub refused the token. Check that it has Contents read and write for this repo.' });
      }
      return json(502, { error: "Couldn't commit to GitHub. Nothing was changed. Try again." });
    }
  };
}

export default createApprove();

export const config = { path: '/api/approve', method: 'POST' };
