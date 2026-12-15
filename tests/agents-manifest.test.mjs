// The agent manifest bundled with the functions must match .claude/agents,
// docs/agent-brains.md and knowledge/. Run npm run build:agents if this fails.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { buildManifest, renderManifest } from '../scripts/build-agents-manifest.mjs';
import manifest from '../netlify/functions/_data/agents-manifest.mjs';
import { listAgents, resolveModel, systemPrompt, findAgent } from '../netlify/functions/_lib/agents.mjs';

const ROOT = new URL('..', import.meta.url).pathname;

test('committed manifest is in sync with the repo (run npm run build:agents)', () => {
  const fresh = renderManifest(buildManifest(ROOT));
  const committed = readFileSync(new URL('../netlify/functions/_data/agents-manifest.mjs', import.meta.url), 'utf8');
  assert.equal(committed, fresh);
});

test('every agent file is in the manifest with name, model, personality and knowledge', () => {
  const files = readdirSync(new URL('../.claude/agents', import.meta.url)).filter((f) => f.endsWith('.md'));
  assert.equal(manifest.agents.length, files.length);
  assert.equal(files.length, 17);
  for (const a of manifest.agents) {
    assert.match(a.name, /^[a-z-]+$/);
    assert.ok(a.displayName && a.displayName !== a.name, `${a.name} has a display name`);
    assert.ok(['opus', 'sonnet', 'haiku'].includes(a.model), `${a.name} model`);
    assert.ok(a.personality.length > 10, `${a.name} personality`);
    assert.ok(a.knowledgeFiles.length >= 1, `${a.name} knowledge`);
    assert.ok(a.knowledgeFiles.every((p) => p.startsWith(`knowledge/${a.name}/`)));
    assert.ok(a.instructions.includes('## Before you answer'));
  }
  const maya = findAgent('orchestrator');
  assert.equal(maya.displayName, 'Maya');
  assert.equal(maya.personality, readFileSync(new URL('../docs/agent-brains.md', import.meta.url), 'utf8').match(/Maya \| opus \| [^|]+\| ([^|]+) \|/)[1].trim());
});

test('aliases map to current model IDs', () => {
  assert.equal(resolveModel('opus'), 'claude-opus-5-5');
  assert.equal(resolveModel('sonnet'), 'claude-sonnet-5-5');
  assert.equal(resolveModel('haiku'), 'claude-haiku-5-5');
  assert.equal(resolveModel('claude-sonnet-5-5'), 'claude-sonnet-5-5');
  assert.equal(resolveModel('gpt-9; rm -rf'), 'claude-sonnet-5-5');
  const nico = listAgents().find((a) => a.name === 'community-manager');
  assert.equal(nico.modelId, 'claude-haiku-5-5');
});

test('public list leaves out prompts and knowledge contents', () => {
  for (const a of listAgents()) {
    assert.deepEqual(Object.keys(a).sort(), ['description', 'displayName', 'knowledgeFiles', 'model', 'modelId', 'name', 'personality', 'skills']);
  }
});

test('system prompt carries instructions, skills, knowledge and the Console rules', () => {
  const cami = findAgent('content-coordinator');
  const sys = systemPrompt(cami, { today: '2026-12-15' });
  assert.ok(sys.includes(cami.instructions.slice(0, 80)));
  assert.ok(sys.includes('knowledge/content-coordinator/docs/calendar-anchors.md'));
  assert.ok(sys.includes('.claude/skills/content-calendar/SKILL.md'));
  assert.ok(sys.includes('public/content/events.json'));
  assert.ok(sys.includes('Today is 2026-12-15'));
  assert.match(sys, /Never include secrets/);
});
