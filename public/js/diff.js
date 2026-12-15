// Line diff for the Agent Console. Pure function, no DOM.
// Browser: window.MoriDiff. Node: require().
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MoriDiff = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function splitLines(text) {
    if (text == null || text === '') return [];
    var lines = String(text).split('\n');
    if (lines[lines.length - 1] === '') lines.pop();
    return lines;
  }

  // Returns [{ type: 'same'|'add'|'del', text }] using an LCS table. Very large
  // inputs fall back to "remove all, add all" so the page never hangs.
  function diffLines(oldText, newText) {
    var a = splitLines(oldText);
    var b = splitLines(newText);
    // Trim the common head and tail first: most edits are small.
    var start = 0;
    while (start < a.length && start < b.length && a[start] === b[start]) start++;
    var endA = a.length;
    var endB = b.length;
    while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; }
    var head = a.slice(0, start).map(function (t) { return { type: 'same', text: t }; });
    var tail = a.slice(endA).map(function (t) { return { type: 'same', text: t }; });
    var ma = a.slice(start, endA);
    var mb = b.slice(start, endB);
    var mid = [];
    var n = ma.length;
    var m = mb.length;
    if (n * m > 4000000) {
      mid = ma.map(function (t) { return { type: 'del', text: t }; }).concat(mb.map(function (t) { return { type: 'add', text: t }; }));
    } else {
      var w = m + 1;
      var L = new Uint32Array((n + 1) * w);
      for (var i = n - 1; i >= 0; i--) {
        for (var j = m - 1; j >= 0; j--) {
          L[i * w + j] = ma[i] === mb[j] ? L[(i + 1) * w + j + 1] + 1 : Math.max(L[(i + 1) * w + j], L[i * w + j + 1]);
        }
      }
      i = 0; j = 0;
      while (i < n && j < m) {
        if (ma[i] === mb[j]) { mid.push({ type: 'same', text: ma[i] }); i++; j++; }
        else if (L[(i + 1) * w + j] >= L[i * w + j + 1]) { mid.push({ type: 'del', text: ma[i] }); i++; }
        else { mid.push({ type: 'add', text: mb[j] }); j++; }
      }
      while (i < n) mid.push({ type: 'del', text: ma[i++] });
      while (j < m) mid.push({ type: 'add', text: mb[j++] });
    }
    return head.concat(mid, tail);
  }

  // Keeps `context` unchanged lines around each change; the rest become
  // { type: 'gap', count } markers.
  function withContext(lines, context) {
    if (context == null) context = 3;
    var keep = new Array(lines.length);
    lines.forEach(function (l, i) {
      if (l.type === 'same') return;
      for (var k = Math.max(0, i - context); k <= Math.min(lines.length - 1, i + context); k++) keep[k] = true;
    });
    var out = [];
    var skipped = 0;
    lines.forEach(function (l, i) {
      if (keep[i]) {
        if (skipped) { out.push({ type: 'gap', count: skipped }); skipped = 0; }
        out.push(l);
      } else skipped++;
    });
    if (skipped) out.push({ type: 'gap', count: skipped });
    return out;
  }

  function stats(lines) {
    return lines.reduce(function (s, l) {
      if (l.type === 'add') s.added++;
      else if (l.type === 'del') s.removed++;
      return s;
    }, { added: 0, removed: 0 });
  }

  return { diffLines: diffLines, withContext: withContext, stats: stats, splitLines: splitLines };
});
