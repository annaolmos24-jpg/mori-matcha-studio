// Content Calendar: posts from /content/calendar.json by week, with cart days,
// events and holidays as anchors. textContent only (no innerHTML).
(function () {
  'use strict';
  var core = window.MoriStudio;
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  var dayFmt = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
  var weekFmt = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
  function fmt(f, d) { return f.format(new Date(d + 'T12:00:00Z')); }

  function getJSON(url) {
    return fetch(url, { credentials: 'same-origin' }).then(function (r) {
      if (!r.ok) throw new Error(url + ' ' + r.status);
      return r.json();
    }).catch(function () { return null; });
  }

  core.PILLARS.forEach(function (p) { var o = el('option', null, p); o.value = p; $('f-pillar').appendChild(o); });
  core.STATUSES.forEach(function (s) { var o = el('option', null, s); o.value = s; $('f-status').appendChild(o); });

  var now = new Date();
  var today = core.parklandNow(now).date;
  var year = Number(today.slice(0, 4));
  var state = null;

  function render() {
    if (!state) return;
    var pillar = $('f-pillar').value;
    var status = $('f-status').value;
    var posts = state.posts.filter(function (p) {
      return (!pillar || p.pillar === pillar) && (!status || p.status === status);
    });
    var weeks = core.calendarWeeks({ from: today, weeks: Number($('f-weeks').value) || 4, posts: posts, events: state.events, holidays: state.holidays });
    var root = $('weeks');
    root.textContent = '';
    var shown = 0;
    weeks.forEach(function (w) {
      var sec = el('section', 'week');
      var h = el('h2', null, 'Week of ' + fmt(weekFmt, w.start));
      h.id = 'w-' + w.start;
      sec.setAttribute('aria-labelledby', h.id);
      sec.appendChild(h);
      var grid = el('div', 'days');
      w.days.forEach(function (d) {
        var quiet = !d.cartDay && !d.posts.length && !d.events.length && !d.holidays.length;
        var box = el('div', 'cal-day' + (d.cartDay ? ' is-cart' : '') + (d.date === today ? ' is-today' : '') + (quiet ? ' is-quiet' : ''));
        box.appendChild(el('p', 'cal-date', fmt(dayFmt, d.date) + (d.date === today ? ' (today)' : '')));
        if (d.cartDay) box.appendChild(el('span', 'cal-anchor cart', 'Cart day: ' + d.cartDay.replace(/^\w+ /, '')));
        d.holidays.forEach(function (n) { box.appendChild(el('span', 'cal-anchor', 'Holiday: ' + n)); });
        d.events.forEach(function (n) { box.appendChild(el('span', 'cal-anchor', 'Event: ' + n)); });
        d.posts.forEach(function (p) {
          shown++;
          var card = el('div', 'post');
          card.appendChild(el('strong', null, p.topic));
          var meta = el('div', 'post-meta');
          meta.appendChild(el('span', 'tag', p.pillar));
          meta.appendChild(el('span', 'tag tag-line', p.format || p.platform));
          meta.appendChild(el('span', 'tag tag-line', p.status));
          if (p.owner) meta.appendChild(el('span', 'tag tag-line', p.owner));
          card.appendChild(meta);
          if (p.link) { var a = el('a', null, 'Open'); a.href = p.link; a.rel = 'noopener noreferrer'; card.appendChild(a); }
          box.appendChild(card);
        });
        if (!quiet && !d.posts.length) box.appendChild(el('p', 'empty-day', 'No post planned'));
        grid.appendChild(box);
      });
      sec.appendChild(grid);
      root.appendChild(sec);
    });
    $('data-status').textContent = shown + (shown === 1 ? ' post' : ' posts') + ' in view. Cart days are the green squares.';
  }

  ['f-pillar', 'f-status', 'f-weeks'].forEach(function (id) { $(id).addEventListener('change', render); });
  $('filters').addEventListener('submit', function (e) { e.preventDefault(); });

  Promise.all([
    getJSON('/content/calendar.json'),
    getJSON('/content/events.json'),
    window.MoriHolidays.load([year, year + 1], { core: core, fetch: window.fetch.bind(window), storage: window.localStorage, now: now }),
  ]).then(function (r) {
    if (!r[0]) $('data-status').textContent = "The calendar couldn't load. Showing anchors only.";
    state = { posts: core.cleanCalendar(r[0] || []), events: core.cleanEvents(r[1] || []), holidays: r[2].holidays };
    render();
  });
})();
