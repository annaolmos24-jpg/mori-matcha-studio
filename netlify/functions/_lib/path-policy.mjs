// What the Agent Console may commit. Enforced on the server in approve.mjs
// (and used by agent-chat.mjs to flag blocked proposals early). Allowlist
// first, then a denylist as a second lock. Owner: security-engineer (Vera).

export const LIMITS = Object.freeze({
  maxFiles: 5,
  maxFileBytes: 100_000,
  maxTotalBytes: 300_000,
  maxPathLength: 200,
});

// Folder -> allowed file extensions.
const ALLOW = [
  { prefix: 'public/content/', ext: /\.(json|md)$/ },
  { prefix: 'docs/', ext: /\.(md|txt|json)$/ },
  { prefix: 'knowledge/', ext: /\.(md|txt|json|js|mjs|py|sql)$/ },
];
// .claude/agents and .claude/skills are NOT writable from the console for now
// (security review 2026-12-15): an approved edit there could change an
// agent's tools or model for future Claude Code sessions. Edit them by hand
// until Oriana decides (docs/research-agent-console.md, open question 3).
const ALLOW_FILES = new Set(['README.md']);

// Never writable, even if the allowlist above grows by mistake.
const DENY = [
  /(^|\/)\.env/i,
  /^\.github\//i,
  /^netlify\//i,
  /^netlify\.toml$/i,
  /^public\/_headers$/i,
  /^public\/_redirects$/i,
  /^public\/js\//i,
  /^public\/sw\.js$/i,
  /^supabase\//i,
  /^scripts\//i,
  /^package(-lock)?\.json$/i,
  /^\.claude\//i,
  /\.csv$/i, // sales exports must never reach the public repo
];

// Secrets that must never be committed to the public repo.
const SECRET_PATTERNS = [
  /sk-ant-[A-Za-z0-9_-]{10,}/,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/,
  /github_pat_[A-Za-z0-9_]{20,}/,
  /sb_secret_[A-Za-z0-9_-]{8,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
];

/** Returns null if the path is writable, or a short reason why not. */
export function checkPath(path) {
  if (typeof path !== 'string' || !path) return 'Missing path';
  if (path.length > LIMITS.maxPathLength) return 'Path is too long';
  if (!/^[A-Za-z0-9._\-/]+$/.test(path)) return 'Path has characters that are not allowed';
  if (path.startsWith('/') || path.endsWith('/') || path.includes('//')) return 'Path must be relative to the repo root';
  const parts = path.split('/');
  if (parts.some((p) => p === '..' || p === '.')) return 'Path may not use . or ..';
  if (parts.some((p) => p.startsWith('.'))) return 'Hidden files and folders are not allowed';
  if (DENY.some((re) => re.test(path))) return 'This file is off limits for agents';
  if (ALLOW_FILES.has(path)) return null;
  const rule = ALLOW.find((r) => path.startsWith(r.prefix));
  if (!rule) return 'Agents can only change public/content/, docs/, knowledge/ and README.md';
  if (!rule.ext.test(path)) return 'That file type is not allowed in this folder';
  return null;
}

/** Returns null if the content is OK to commit, or a reason. */
export function checkContent(path, content) {
  if (typeof content !== 'string') return 'Content must be text';
  if (content.includes('\u0000')) return 'Content must be text';
  const bytes = Buffer.byteLength(content, 'utf8');
  if (bytes > LIMITS.maxFileBytes) return `File is too big (${bytes} bytes, max ${LIMITS.maxFileBytes})`;
  if (SECRET_PATTERNS.some((re) => re.test(content))) return 'Content looks like it contains a secret key or token';
  if (/\.json$/i.test(path)) {
    try {
      JSON.parse(content);
    } catch {
      return 'JSON file does not parse';
    }
  }
  return null;
}

export const ALLOWED_SUMMARY = 'public/content/ (.json, .md), docs/, knowledge/ and README.md';
