// What the Agent Console may read and change in the repo. Enforced on the server
// for every proposal and again on Approve. The browser's checks are only UX.
//
// Decided by Oriana on 2026-12-15:
//   Agents may change: content/, docs/, knowledge/, .claude/agents/
//   Everything else (code, headers, functions, settings, skills, keys) is blocked.

export const WRITE_PREFIXES = ['content/', 'docs/', 'knowledge/', '.claude/agents/'];
export const WRITE_EXTENSIONS = ['.md', '.json', '.csv', '.txt'];

export const MAX_FILES_PER_APPROVAL = 10;
export const MAX_FILE_BYTES = 200 * 1024;
export const MAX_READ_BYTES = 60 * 1024;

// Never readable by agents, even though the repo is public.
const READ_DENY = [/(^|\/)\.env(\..*)?$/i, /(^|\/)\.git\//, /^node_modules\//, /\.(pem|key|p12|pfx)$/i];

/**
 * Normalises a repo path and rejects anything odd. Returns the clean path or null.
 * No leading slash, no "..", no backslashes, no empty or dot segments, no control characters.
 */
export function cleanPath(input) {
  if (typeof input !== 'string') return null;
  const p = input.trim();
  if (!p || p.length > 200) return null;
  if (p.startsWith('/') || p.includes('\\') || p.includes('//')) return null;
  if (/[\u0000-\u001f\u007f]/.test(p)) return null;
  const parts = p.split('/');
  if (parts.some((s) => s === '' || s === '.' || s === '..')) return null;
  return p;
}

/** Path an agent may read (files in this public repo, minus secrets and git internals). */
export function canRead(input) {
  if (typeof input !== 'string') return false;
  const trimmed = input.trim().replace(/\/+$/, '');
  if (trimmed === '' || trimmed === '.') return true; // repo root, for listing
  const p = cleanPath(trimmed);
  if (!p) return false;
  return !READ_DENY.some((re) => re.test(p) || re.test(p + '/'));
}

/** Path an agent may propose to create or change. Returns { ok, reason }. */
export function checkWritePath(input) {
  const p = cleanPath(input);
  if (!p) return { ok: false, reason: 'That path is not valid.' };
  if (!WRITE_PREFIXES.some((pre) => p.startsWith(pre))) {
    return { ok: false, reason: `Agents can only change files in ${WRITE_PREFIXES.join(', ')}.` };
  }
  if (!WRITE_EXTENSIONS.some((ext) => p.toLowerCase().endsWith(ext))) {
    return { ok: false, reason: `Only ${WRITE_EXTENSIONS.join(', ')} files can be changed.` };
  }
  if (READ_DENY.some((re) => re.test(p))) return { ok: false, reason: 'That file is blocked.' };
  // Hidden files or folders anywhere except the .claude/agents/ prefix itself.
  const rest = p.startsWith('.claude/agents/') ? p.slice('.claude/agents/'.length) : p;
  if (rest.split('/').some((s) => s.startsWith('.'))) return { ok: false, reason: 'Hidden files are blocked.' };
  return { ok: true, path: p };
}

/** Validates one proposed file. Returns { ok, reason }. */
export function checkWriteContent(content) {
  if (typeof content !== 'string') return { ok: false, reason: 'File content must be text.' };
  const bytes = Buffer.byteLength(content, 'utf8');
  if (bytes > MAX_FILE_BYTES) return { ok: false, reason: `File is larger than ${MAX_FILE_BYTES / 1024} KB.` };
  if (content.includes('\u0000')) return { ok: false, reason: 'File content is not plain text.' };
  return { ok: true };
}

/** JSON files must still parse after the agent's change. */
export function checkJsonIfNeeded(path, content) {
  if (!path.toLowerCase().endsWith('.json')) return { ok: true };
  try {
    JSON.parse(content);
    return { ok: true };
  } catch {
    return { ok: false, reason: 'This JSON file would no longer be valid JSON.' };
  }
}

/** Runs every write check for one file. */
export function checkWrite(path, content) {
  const where = checkWritePath(path);
  if (!where.ok) return where;
  const what = checkWriteContent(content);
  if (!what.ok) return what;
  const json = checkJsonIfNeeded(where.path, content);
  if (!json.ok) return json;
  return { ok: true, path: where.path };
}
