// /api/agents-public: the guest demo team list. No sign-in, safe fields only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import handler from '../netlify/functions/agents-public.mjs';

test('lists all 17 agents without sign-in', async () => {
  const res = await handler(new Request('http://localhost/api/agents-public'));
  assert.equal(res.status, 200);
  const { agents } = await res.json();
  assert.equal(agents.length, 17);
  for (const a of agents) {
    assert.deepEqual(Object.keys(a).sort(), ['description', 'displayName', 'knowledgeFiles', 'model', 'modelId', 'name', 'personality', 'skills']);
  }
});

test('never sends prompts, instructions or file contents', async () => {
  const body = await (await handler(new Request('http://localhost/api/agents-public'))).text();
  assert.ok(!/instructions|skillDocs|knowledgeDocs|"content"/.test(body), 'no private fields');
});

test('GET only', async () => {
  const res = await handler(new Request('http://localhost/api/agents-public', { method: 'POST', body: '{}' }));
  assert.equal(res.status, 405);
});
