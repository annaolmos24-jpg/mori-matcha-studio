// This Week: upcoming cart days with Cart Day Scores, and upcoming holidays.
// Data: Nager.Date (holidays.js) and /content/events.json. All text goes in
// with textContent, never innerHTML, so content files cannot inject markup.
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

  var dateFmt = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
  function niceDate(d) { return dateFmt.format(new Date(d + 'T12:00:00Z')); }
  var LABEL_CLASS = { 'Big day': 'is-big', 'Good day': 'is-good', 'Normal day': '', 'Slow day': 'is-slow' };

  function loadEvents() {
    return fetch('/content/events.json', { credentials: 'same-origin' })
      .then(function (r) { if (!r.ok) throw new Error('events ' + r.status); return r.json(); })
      .then(core.cleanEvents, function () { return null; });
  }

  function renderDay(d) {
    var card = el('article', 'card');
    card.setAttribute('aria-labelledby', 'day-' + d.date);
    var head = el('div', 'day-head');
    var left = el('div');
    var h = el('h3', 'day-date', d.dayName + ', ' + niceDate(d.date).replace(/^\w+, /, ''));
    h.id = 'day-' + d.date;
    left.appendChild(h);
    var hours = el('p', 'day-hours', d.hours);
    if (d.isToday) { hours.textContent = ''; hours.appendChild(el('span', 'today', 'Today, ')); hours.appendChild(document.createTextNode(d.hours)); }
    left.appendChild(hours);
    var label = el('span', 'label ' + (LABEL_CLASS[d.label] || ''), d.label);
    left.appendChild(label);
    if (d.estimate) left.appendChild(el('span', 'estimate', 'estimate'));
    head.appendChild(left);

    var score = el('div', 'score ' + (LABEL_CLASS[d.label] || ''));
    score.setAttribute('role', 'img');
    score.setAttribute('aria-label', 'Cart Day Score ' + d.score + ' out of 100, ' + d.label + (d.estimate ? ', estimate' : ''));
    score.appendChild(el('span', 'score-num', String(d.score)));
    score.appendChild(el('span', 'score-of', 'of 100'));
    head.appendChild(score);
    card.appendChild(head);

    var reasons = el('ul', 'reasons');
    reasons.setAttribute('aria-label', 'Why this score');
    d.reasons.forEach(function (r) {
      var li = el('li');
      li.appendChild(el('span', null, r.text));
      li.appendChild(el('span', 'pts', r.display));
      reasons.appendChild(li);
    });
    card.appendChild(reasons);

    var angle = el('p', 'angle');
    angle.appendChild(el('strong', null, 'Post idea: '));
    angle.appendChild(document.createTextNode(d.angle));
    card.appendChild(angle);
    return card;
  }

  function renderHolidays(list, cartDates) {
    var ul = $('holidays');
    ul.textContent = '';
    if (!list.length) { ul.appendChild(el('li', null, 'No holidays in the next few months.')); return; }
    list.forEach(function (h) {
      var li = el('li');
      var left = el('div');
      left.appendChild(el('strong', null, h.name));
      left.appendChild(el('div', 'small', niceDate(h.date)));
      li.appendChild(left);
      if (cartDates[h.date]) li.appendChild(el('span', 'tag tag-osaka', 'Cart day'));
      else if (cartDates[core.addDays(h.date, -1)] && core.weekday(h.date) === 1) li.appendChild(el('span', 'tag', 'Long weekend Sunday'));
      ul.appendChild(li);
    });
  }

  function setStatus(parts, warn) {
    var s = $('data-status');
    s.textContent = '';
    parts.forEach(function (p) {
      var pill = el('span', 'pill' + (p.warn ? ' is-warn' : ''));
      pill.appendChild(el('span', 'pill-dot'));
      pill.appendChild(document.createTextNode(p.text));
      s.appendChild(pill);
    });
  }

  var now = new Date();
  var today = core.parklandNow(now).date;
  var year = Number(today.slice(0, 4));

  Promise.all([
    window.MoriHolidays.load([year, year + 1], { core: core, fetch: window.fetch.bind(window), storage: window.localStorage, now: now }),
    loadEvents(),
  ]).then(function (res) {
    var hol = res[0];
    var events = res[1];
    var cartDays = core.upcomingCartDays({ now: now, days: 28 });
    var scored = cartDays.map(function (d) { return core.scoreCartDay(d, { holidays: hol.holidays, events: events || [], sales: [] }); });

    var days = $('days');
    days.textContent = '';
    scored.forEach(function (d) { days.appendChild(renderDay(d)); });

    var cartDates = {};
    core.upcomingCartDays({ now: now, days: 400 }).forEach(function (d) { cartDates[d.date] = true; });
    renderHolidays(core.upcomingHolidays(hol.holidays, today, 8), cartDates);

    var updated = hol.updatedAt ? new Date(hol.updatedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : null;
    setStatus([
      { text: 'Holidays: ' + hol.sources.join(', ') + (updated ? ', updated ' + updated : ''), warn: hol.degraded },
      events ? { text: 'Events: ' + events.length + ' loaded' } : { text: "Events couldn't load, scores skip them", warn: true },
      { text: 'Sales: not connected yet, scores are estimates' },
    ]);
  }).catch(function () {
    setStatus([{ text: "Something went wrong loading this week. Refresh to try again.", warn: true }]);
  });
})();
