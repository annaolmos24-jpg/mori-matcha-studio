import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkPath, checkContent, LIMITS } from '../netlify/functions/_lib/path-policy.mjs';

test('allowed paths', () => {
  for (const p of [
    'public/content/events.json', 'public/content/calendar.json', 'docs/plan.md',
    'knowledge/content-coordinator/docs/calendar-anchors.md', 'knowledge/web-developer/examples/cartDayScore.js',
    'README.md',
  ]) assert.equal(checkPath(p), null, p);
});

test('blocked paths', () => {
  for (const p of [
    '.github/workflows/deploy.yml', 'netlify/functions/_lib/require-super-admin.mjs', 'netlify/functions/approve.mjs',
    'netlify.toml', 'public/_headers', 'public/_redirects', 'supabase/migrations/002_x.sql', '.env', '.env.production',
    'docs/.env', 'knowledge/.env.local', 'public/js/agents.js', 'public/sw.js', 'public/index.html', 'package.json',
    'package-lock.json', 'scripts/build-agents-manifest.mjs', '.claude/settings.json', '.claude/settings.local.json',
    'docs/sales-2026.csv', 'knowledge/analytics-manager/examples/sales.csv', '../etc/passwd', 'docs/../netlify.toml',
    '/docs/x.md', 'docs//x.md', 'docs/x.md/', 'docs/a b.md', 'docs/x.md\u0000', 'docs/é.md', '', null, 42,
    'public/content/evil.js', 'public/content/page.html', '.claude/agents/x.js', 'docs/' + 'a'.repeat(300) + '.md',
    '.gitignore', 'CLAUDE.md', 'docs/.hidden.md',
    '.claude/agents/copywriter.md', '.claude/skills/mori-brand-voice/SKILL.md', '.claude/agents/new.md',
  ]) assert.notEqual(checkPath(p), null, String(p));
});

test('content checks: size, secrets, JSON', () => {
  assert.equal(checkContent('docs/a.md', 'hello'), null);
  assert.match(checkContent('docs/a.md', 'x'.repeat(LIMITS.maxFileBytes + 1)), /too big/);
  assert.match(checkContent('docs/a.md', 'key: sk-ant-api03-abcdefghijklmnop'), /secret/);
  assert.match(checkContent('docs/a.md', 'ghp_abcdefghijklmnopqrstuvwxyz123456'), /secret/);
  assert.match(checkContent('docs/a.md', 'github_pat_11ABCDEFG0123456789_abcdefghijkl'), /secret/);
  assert.match(checkContent('docs/a.md', 'sb_secret_abcdefgh123'), /secret/);
  assert.match(checkContent('public/content/events.json', '[{'), /JSON/);
  assert.equal(checkContent('public/content/events.json', '[]'), null);
  assert.match(checkContent('docs/a.md', 'a\u0000b'), /text/);
  assert.match(checkContent('docs/a.md', 42), /text/);
});
