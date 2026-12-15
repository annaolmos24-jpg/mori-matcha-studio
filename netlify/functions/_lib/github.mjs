// Minimal GitHub Contents API client. The token comes from the caller
// (process.env.GITHUB_TOKEN in the function) and is never logged or returned.
export const REPO = Object.freeze({ owner: 'annaolmos24-jpg', repo: 'mori-matcha-studio', branch: 'main' });
const API = 'https://api.github.com';

function encodePath(path) {
  return path.split('/').map(encodeURIComponent).join('/');
}

function headers(token) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'mori-matcha-studio-functions',
  };
}

export class GitHubError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** { exists: false } or { exists: true, content, sha } */
export async function getFile(path, { token, fetchImpl = fetch, signal } = {}) {
  const url = `${API}/repos/${REPO.owner}/${REPO.repo}/contents/${encodePath(path)}?ref=${REPO.branch}`;
  const res = await fetchImpl(url, { headers: headers(token), signal });
  if (res.status === 404) return { exists: false };
  if (!res.ok) throw new GitHubError(res.status, `GitHub read failed (${res.status})`);
  const data = await res.json();
  if (Array.isArray(data) || data.type !== 'file') throw new GitHubError(422, 'That path is a folder, not a file');
  const content = data.encoding === 'base64' ? Buffer.from(String(data.content || ''), 'base64').toString('utf8') : null;
  if (content === null) throw new GitHubError(422, 'File is too large to show');
  return { exists: true, content, sha: data.sha };
}

/** Creates or updates one file on main. Returns { commitSha, commitUrl, path }. */
export async function putFile({ path, content, sha, message }, { token, fetchImpl = fetch, signal } = {}) {
  const url = `${API}/repos/${REPO.owner}/${REPO.repo}/contents/${encodePath(path)}`;
  const body = { message, content: Buffer.from(content, 'utf8').toString('base64'), branch: REPO.branch };
  if (sha) body.sha = sha;
  const res = await fetchImpl(url, {
    method: 'PUT',
    headers: { ...headers(token), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  if (res.status === 409 || (res.status === 422 && !sha)) {
    throw new GitHubError(409, `${path} changed since the agent proposed it. Ask the agent again.`);
  }
  if (res.status === 401 || res.status === 403) {
    throw new GitHubError(502, 'GitHub refused the token. Check GITHUB_TOKEN in Netlify (Contents: read and write on this repo).');
  }
  if (!res.ok) throw new GitHubError(502, `GitHub commit failed (${res.status})`);
  const data = await res.json();
  return { path, commitSha: data?.commit?.sha || null, commitUrl: data?.commit?.html_url || null };
}
