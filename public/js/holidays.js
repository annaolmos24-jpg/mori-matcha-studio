// US public holidays from Nager.Date, cached for 7 days per year.
// Order: fresh cache > Nager.Date v4 > Nager.Date v3 (until its 2027-01-31
// end of life) > stale cache > built-in federal list. CSP connect-src lists
// both Nager hosts and nothing else new.
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MoriHolidays = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var TTL_MS = 7 * 24 * 60 * 60 * 1000;
  var KEY = 'mori-holidays-v1-';
  var V3_END = '2027-02-01';
  var SOURCES = [
    { id: 'Nager.Date v4', url: function (y) { return 'https://nagerholidays.com/api/v4/Holidays/US/' + y; } },
    { id: 'Nager.Date v3', url: function (y) { return 'https://date.nager.at/api/v3/PublicHolidays/' + y + '/US'; }, until: V3_END },
  ];

  function readCache(storage, year) {
    try {
      var v = JSON.parse(storage.getItem(KEY + year));
      return v && Array.isArray(v.rows) && typeof v.savedAt === 'number' ? v : null;
    } catch (e) {
      return null;
    }
  }

  function withTimeout(fetchFn, url, ms) {
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, ms);
    return fetchFn(url, { headers: { Accept: 'application/json' }, signal: ctrl ? ctrl.signal : undefined, credentials: 'omit' })
      .then(function (res) {
        clearTimeout(timer);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      }, function (err) { clearTimeout(timer); throw err; });
  }

  function fetchYear(deps, year, today) {
    var sources = SOURCES.filter(function (s) { return !s.until || today < s.until; });
    var i = 0;
    function next() {
      if (i >= sources.length) return Promise.reject(new Error('all sources failed'));
      var src = sources[i++];
      return withTimeout(deps.fetch, src.url(year), deps.timeoutMs || 8000).then(function (data) {
        if (!Array.isArray(data)) throw new Error('unexpected response');
        var rows = deps.core.filterHolidays(data);
        if (!rows.length) throw new Error('no holidays in response');
        return { rows: rows, source: src.id };
      }).catch(next);
    }
    return next();
  }

  // deps: { core (MoriStudio), fetch, storage, now: Date, timeoutMs }
  // Resolves { holidays, sources: [..], updatedAt: ms|null, offline: bool }
  function load(years, deps) {
    var now = deps.now ? deps.now.getTime() : Date.now();
    var today = deps.core.parklandNow(deps.now).date;
    return Promise.all(years.map(function (year) {
      var cached = deps.storage ? readCache(deps.storage, year) : null;
      if (cached && now - cached.savedAt < TTL_MS) {
        return { rows: cached.rows, source: cached.source + ' (saved)', savedAt: cached.savedAt };
      }
      return fetchYear(deps, year, today).then(function (r) {
        try {
          if (deps.storage) deps.storage.setItem(KEY + year, JSON.stringify({ savedAt: now, source: r.source, rows: r.rows }));
        } catch (e) { /* storage full or blocked: fine, just no cache */ }
        return { rows: r.rows, source: r.source, savedAt: now };
      }, function () {
        if (cached) return { rows: cached.rows, source: cached.source + ' (saved)', savedAt: cached.savedAt, stale: true };
        return { rows: deps.core.federalHolidays(year), source: 'built-in federal list', savedAt: null, fallback: true };
      });
    })).then(function (parts) {
      var rows = [];
      var sources = [];
      var updated = null;
      var degraded = false;
      parts.forEach(function (p) {
        rows = rows.concat(p.rows);
        if (sources.indexOf(p.source) === -1) sources.push(p.source);
        if (p.savedAt && (updated === null || p.savedAt < updated)) updated = p.savedAt;
        if (p.stale || p.fallback) degraded = true;
      });
      rows.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
      return { holidays: rows, sources: sources, updatedAt: updated, degraded: degraded };
    });
  }

  return { load: load, TTL_MS: TTL_MS, KEY: KEY, SOURCES: SOURCES };
});
