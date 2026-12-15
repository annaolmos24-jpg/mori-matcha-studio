import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const D = createRequire(import.meta.url)('../public/js/diff.js');

test('identical text has no changes', () => {
  assert.deepEqual(D.stats(D.diffLines('a\nb\n', 'a\nb\n')), { added: 0, removed: 0 });
});

test('a changed line is one removed and one added, in order', () => {
  const d = D.diffLines('a\nb\nc\n', 'a\nB\nc\n');
  assert.deepEqual(d, [
    { type: 'same', text: 'a' }, { type: 'del', text: 'b' }, { type: 'add', text: 'B' }, { type: 'same', text: 'c' },
  ]);
});

test('new file is all additions', () => {
  assert.deepEqual(D.stats(D.diffLines('', 'x\ny')), { added: 2, removed: 0 });
});

test('insertions in the middle keep the rest unchanged', () => {
  const d = D.diffLines('1\n2\n3\n4\n', '1\n2\nnew\n3\n4\n');
  assert.deepEqual(D.stats(d), { added: 1, removed: 0 });
  assert.equal(d[2].text, 'new');
});

test('context collapses long unchanged runs into gaps', () => {
  const old = Array.from({ length: 50 }, (_, i) => `line ${i}`).join('\n');
  const neu = old.replace('line 25', 'line twenty-five');
  const ctx = D.withContext(D.diffLines(old, neu), 3);
  assert.equal(ctx[0].type, 'gap');
  assert.equal(ctx[0].count, 22);
  assert.equal(ctx.at(-1).type, 'gap');
  assert.equal(ctx.filter((l) => l.type !== 'gap').length, 8);
});

test('huge inputs fall back without hanging', () => {
  const a = Array.from({ length: 3000 }, (_, i) => `a${i}`).join('\n');
  const b = Array.from({ length: 3000 }, (_, i) => `b${i}`).join('\n');
  const t = Date.now();
  assert.deepEqual(D.stats(D.diffLines(a, b)), { added: 3000, removed: 3000 });
  assert.ok(Date.now() - t < 2000);
});
