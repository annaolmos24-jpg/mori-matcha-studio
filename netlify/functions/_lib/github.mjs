// Small GitHub REST client for the Agent Console. Server-side only.
//
// Env (Netlify UI, marked "Contains secret values"):
//   GITHUB_TOKEN  fine-grained token, this one repo only, Contents read and write, 90-day expiry
//   GITHUB_REPO   optional, defaults to annaolmos24-jpg/mori-matcha-studio
//   GITHUB_BRANCH optional, defaults to main

const API = 'https://api.github.com';
const API_VERSION = '2022-11-28';

export class GitHubError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function githubConfig(env = process.env) {
  return {
    token: env.GITHUB_TOKEN || '',
    repo: env.GITHUB_REPO || 'annaolmos24-jpg/mori-matcha-studio',
    branch: env.GITHUB_BRANCH || 'main',
  };
}

function encodePath(path) {
  return path.split('/').map(encodeURIComponent).join('/');
}

/** @param {object} cfg from githubConfig  @param {Function} [fetchImpl] */
export function createGitHub(cfg, fetchImpl = fetch) {
  if (!cfg.token) throw new GitHubError(500, 'GITHUB_TOKEN is not set');

  async function call(method, path, body) {
    const res = await fetchImpl(`${API}/repos/${cfg.repo}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': API_VERSION,
        'User-Agent': 'mori-matcha-studio',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 404) return null;
    if (!res.ok) {
      let msg = `GitHub ${method} ${path.split('?')[0]} failed`;
      try { msg += `: ${(await res.json()).message}`; } catch { /* ignore */ }
      throw new GitHubError(res.status, msg);
    }
    return res.status === 204 ? {} : res.json();
  }

  return {
    branch: cfg.branch,
    repo: cfg.repo,

    /** Latest commit sha on the branch. */
    async headSha() {
      const ref = await call('GET', `/git/ref/heads/${encodeURIComponent(cfg.branch)}`);
      if (!ref) throw new GitHubError(500, 'Branch not found');
      return ref.object.sha;
    },

    /** { content, sha, size } for a file, or null if it does not exist. ref defaults to the branch. */
    async getFile(path, ref = cfg.branch) {
      const data = await call('GET', `/contents/${encodePath(path)}?ref=${encodeURIComponent(ref)}`);
      if (!data) return null;
      if (Array.isArray(data) || data.type !== 'file') throw new GitHubError(400, 'Not a file');
      if (data.encoding !== 'base64' || typeof data.content !== 'string') {
        return { content: null, sha: data.sha, size: data.size }; // too big for the Contents API
      }
      return { content: Buffer.from(data.content, 'base64').toString('utf8'), sha: data.sha, size: data.size };
    },

    /** [{ name, path, type }] for a folder, or null. */
    async listDir(path) {
      const data = await call('GET', `/contents/${path ? encodePath(path) : ''}?ref=${encodeURIComponent(cfg.branch)}`);
      if (!data) return null;
      if (!Array.isArray(data)) throw new GitHubError(400, 'Not a folder');
      return data.map((e) => ({ name: e.name, path: e.path, type: e.type === 'dir' ? 'dir' : 'file' }));
    },

    /**
     * One commit with every file, on top of parentSha. The branch only moves if it
     * still points at parentSha (no force), so a concurrent change gives a conflict.
     * @param {{path: string, content: string}[]} files
     */
    async commitFiles(parentSha, files, message) {
      const parent = await call('GET', `/git/commits/${parentSha}`);
      if (!parent) throw new GitHubError(409, 'Base commit not found');
      const tree = await call('POST', '/git/trees', {
        base_tree: parent.tree.sha,
        tree: files.map((f) => ({ path: f.path, mode: '100644', type: 'blob', content: f.content })),
      });
      const commit = await call('POST', '/git/commits', { message, tree: tree.sha, parents: [parentSha] });
      try {
        await call('PATCH', `/git/refs/heads/${encodeURIComponent(cfg.branch)}`, { sha: commit.sha, force: false });
      } catch (err) {
        if (err instanceof GitHubError && err.status === 422) {
          throw new GitHubError(409, 'The branch moved while committing');
        }
        throw err;
      }
      return { sha: commit.sha, url: `https://github.com/${cfg.repo}/commit/${commit.sha}` };
    },
  };
}
