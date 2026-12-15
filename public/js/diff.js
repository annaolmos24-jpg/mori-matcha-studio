// Line diff for the Agent Console (LCS). window.MoriDiff.lines(oldText, newText)
// returns [{ type: 'same' | 'add' | 'del', text }]. Big files fall back to
// "everything removed, everything added" to keep the browser fast.
(function () {
  'use strict';

  var MAX_CELLS = 4000000;

  function split(text) {
    if (text === null || text === undefined || text === '') return [];
    var lines = String(text).replace(/\r\n/g, '\n').split('\n');
    if (lines[lines.length - 1] === '') lines.pop();
    return lines;
  }

  function lines(oldText, newText) {
    var a = split(oldText);
    var b = split(newText);
    var n = a.length;
    var m = b.length;
    var out = [];
    var i;

    if ((n + 1) * (m + 1) > MAX_CELLS) {
      for (i = 0; i < n; i++) out.push({ type: 'del', text: a[i] });
      for (i = 0; i < m; i++) out.push({ type: 'add', text: b[i] });
      return out;
    }

    var w = m + 1;
    var t = new Uint32Array((n + 1) * w);
    for (i = n - 1; i >= 0; i--) {
      for (var j = m - 1; j >= 0; j--) {
        t[i * w + j] = a[i] === b[j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
      }
    }
    i = 0;
    var k = 0;
    while (i < n && k < m) {
      if (a[i] === b[k]) { out.push({ type: 'same', text: a[i] }); i++; k++; }
      else if (t[(i + 1) * w + k] >= t[i * w + k + 1]) { out.push({ type: 'del', text: a[i] }); i++; }
      else { out.push({ type: 'add', text: b[k] }); k++; }
    }
    while (i < n) out.push({ type: 'del', text: a[i++] });
    while (k < m) out.push({ type: 'add', text: b[k++] });
    return out;
  }

  // Keeps `context` unchanged lines around each change and folds the rest.
  function hunks(rows, context) {
    context = context === undefined ? 3 : context;
    var keep = new Array(rows.length).fill(false);
    rows.forEach(function (r, idx) {
      if (r.type === 'same') return;
      for (var d = Math.max(0, idx - context); d <= Math.min(rows.length - 1, idx + context); d++) keep[d] = true;
    });
    var out = [];
    var skipped = 0;
    rows.forEach(function (r, idx) {
      if (keep[idx]) {
        if (skipped) { out.push({ type: 'skip', count: skipped }); skipped = 0; }
        out.push(r);
      } else {
        skipped++;
      }
    });
    if (skipped) out.push({ type: 'skip', count: skipped });
    return out;
  }

  window.MoriDiff = { lines: lines, hunks: hunks };
})();
