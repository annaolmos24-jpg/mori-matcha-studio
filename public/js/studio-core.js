// Mori Matcha Social Studio: pure logic shared by the browser and the tests.
// No DOM, no network. Browser: window.MoriStudio. Node: require() / import.
//
// Cart Day Score v2 (docs/research-cart-day-score.md, decisions 2026-12-14):
//   start 50, sales -30..+30, events -20..+20 (summed, capped),
//   +10 public holiday or +5 for the Sunday before a Monday holiday,
//   clamp 0..100. Under 4 same-weekday days of sales history the sales part
//   is skipped and the score is labelled "estimate".
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MoriStudio = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var WEIGHTS = { base: 50, sales: 30, eventCap: 20, holiday: 10, longWeekendSunday: 5 };
  var MIN_HISTORY = 4;
  var TZ = 'America/New_York';
  var CART_DAYS = {
    3: { key: 'Wed', name: 'Wednesday', hours: '8am to 12pm', open: 8, close: 12 },
    0: { key: 'Sun', name: 'Sunday', hours: '8am to 10am', open: 8, close: 10 },
  };
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // ---- Dates (all YYYY-MM-DD strings, calendar dates in Parkland) --------

  // Today's date and hour in Parkland, whatever the device timezone is.
  function parklandNow(now) {
    var parts = {};
    new Intl.DateTimeFormat('en-US', {
      timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
    }).formatToParts(now || new Date()).forEach(function (p) { parts[p.type] = p.value; });
    return { date: parts.year + '-' + parts.month + '-' + parts.day, hour: Number(parts.hour) };
  }

  function toUTC(date) {
    var p = date.split('-').map(Number);
    return Date.UTC(p[0], p[1] - 1, p[2]);
  }
  function fromUTC(ms) {
    var d = new Date(ms);
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }
  function addDays(date, n) { return fromUTC(toUTC(date) + n * 86400000); }
  function weekday(date) { return new Date(toUTC(date)).getUTCDay(); }
  function isValidDate(s) { return typeof s === 'string' && DATE_RE.test(s) && fromUTC(toUTC(s)) === s; }

  // Upcoming cart days from today (inclusive, unless today's shift is over).
  function upcomingCartDays(opts) {
    opts = opts || {};
    var now = parklandNow(opts.now);
    var days = opts.days || 28;
    var out = [];
    for (var i = 0; i < days; i++) {
      var date = addDays(now.date, i);
      var info = CART_DAYS[weekday(date)];
      if (!info) continue;
      if (i === 0 && now.hour >= info.close) continue;
      out.push({ date: date, weekday: info.key, dayName: info.name, hours: info.hours, isToday: i === 0 });
    }
    return out;
  }

  // ---- Holidays (Nager.Date) ----------------------------------------------

  // Accepts Nager.Date v4 (holidayTypes, nationalHoliday, subdivisionCodes)
  // or v3 (types, global, counties) rows and returns one shape.
  function normalizeHoliday(h) {
    if (!h || !isValidDate(h.date)) return null;
    var types = h.holidayTypes || h.types || [];
    var subs = h.subdivisionCodes || h.counties || [];
    var national = typeof h.nationalHoliday === 'boolean' ? h.nationalHoliday : h.global === true;
    return {
      date: h.date,
      name: String(h.name || h.localName || 'Holiday').slice(0, 120),
      types: Array.isArray(types) ? types : [],
      national: national,
      subdivisions: Array.isArray(subs) ? subs : [],
    };
  }

  // Rule from the Cart Day Score doc: Public, and national or Florida.
  function countsForParkland(h) {
    return h.types.indexOf('Public') !== -1 && (h.national || h.subdivisions.indexOf('US-FL') !== -1);
  }

  function filterHolidays(rows) {
    var seen = {};
    return (Array.isArray(rows) ? rows : [])
      .map(normalizeHoliday)
      .filter(function (h) { return h && countsForParkland(h); })
      .filter(function (h) {
        var k = h.date + '|' + h.name;
        if (seen[k]) return false;
        seen[k] = true;
        return true;
      })
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  }

  // Built-in US federal holidays, used only when Nager.Date cannot be reached
  // and nothing is cached. Same shape as filterHolidays() output.
  function nthWeekday(year, month, dow, n) {
    var first = Date.UTC(year, month - 1, 1);
    var offset = (dow - new Date(first).getUTCDay() + 7) % 7;
    return fromUTC(first + (offset + (n - 1) * 7) * 86400000);
  }
  function lastWeekday(year, month, dow) {
    var last = Date.UTC(year, month, 0);
    var offset = (new Date(last).getUTCDay() - dow + 7) % 7;
    return fromUTC(last - offset * 86400000);
  }
  function federalHolidays(year) {
    var y = String(year);
    var list = [
      [y + '-01-01', "New Year's Day"],
      [nthWeekday(year, 1, 1, 3), 'Martin Luther King, Jr. Day'],
      [nthWeekday(year, 2, 1, 3), "Washington's Birthday"],
      [lastWeekday(year, 5, 1), 'Memorial Day'],
      [y + '-06-19', 'Juneteenth National Independence Day'],
      [y + '-07-04', 'Independence Day'],
      [nthWeekday(year, 9, 1, 1), 'Labor Day'],
      [nthWeekday(year, 10, 1, 2), 'Columbus Day'],
      [y + '-11-11', 'Veterans Day'],
      [nthWeekday(year, 11, 4, 4), 'Thanksgiving Day'],
      [y + '-12-25', 'Christmas Day'],
    ];
    return list.map(function (r) {
      return { date: r[0], name: r[1], types: ['Public'], national: true, subdivisions: [] };
    });
  }

  function upcomingHolidays(holidays, fromDate, limit) {
    return holidays.filter(function (h) { return h.date >= fromDate; }).slice(0, limit || 8);
  }

  // ---- Events ---------------------------------------------------------------

  function cleanEvents(rows) {
    return (Array.isArray(rows) ? rows : [])
      .filter(function (e) { return e && isValidDate(e.date) && typeof e.name === 'string' && e.name.trim(); })
      .map(function (e) {
        var pts = Number(e.points);
        return { date: e.date, name: e.name.trim().slice(0, 120), points: isFinite(pts) ? clamp(Math.round(pts), -20, 20) : 0 };
      });
  }

  // ---- Sales (Supabase sales_days, super_admin only; optional) -------------

  // pastDays: [{ date, weekday: 'Wed'|'Sun', sales, special }]
  function salesBaseline(pastDays, wd) {
    pastDays = Array.isArray(pastDays) ? pastDays : [];
    var same = pastDays.filter(function (d) { return d.weekday === wd && !d.special; }).slice(-8);
    if (same.length < MIN_HISTORY) return { expected: null, typical: null, estimate: true };
    var expected = same.reduce(function (a, d) { return a + d.sales; }, 0) / same.length;
    var recent = pastDays.slice(-24).map(function (d) { return d.sales; }).sort(function (a, b) { return a - b; });
    var mid = Math.floor(recent.length / 2);
    var typical = recent.length % 2 ? recent[mid] : (recent[mid - 1] + recent[mid]) / 2;
    return { expected: expected, typical: typical, estimate: false };
  }

  // ---- Score ----------------------------------------------------------------

  function cartDayScore(o) {
    o = o || {};
    var s = WEIGHTS.base;
    if (o.expectedSales != null && o.typicalSales > 0) {
      s += WEIGHTS.sales * clamp((o.expectedSales - o.typicalSales) / o.typicalSales, -1, 1);
    }
    s += clamp(o.eventPoints || 0, -WEIGHTS.eventCap, WEIGHTS.eventCap);
    if (o.holiday) s += WEIGHTS.holiday;
    else if (o.longWeekendSunday) s += WEIGHTS.longWeekendSunday;
    return clamp(Math.round(s), 0, 100);
  }

  function scoreLabel(score) {
    if (score >= 75) return 'Big day';
    if (score >= 55) return 'Good day';
    if (score >= 40) return 'Normal day';
    return 'Slow day';
  }

  var ANGLES = {
    'Big day': 'Hype it: countdown story, "see you at the cart", new drink reveal.',
    'Good day': 'Regular menu post, plus a reminder story that morning.',
    'Normal day': 'Behind the scenes or a mascot moment. Keep the routine.',
    'Slow day': 'Give people a reason to come: loyalty stamp, bring a friend, or pre-order.',
  };

  function fmtPts(n) { return (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(Math.round(n)); }

  // Scores one cart day and explains every point.
  function scoreCartDay(day, ctx) {
    ctx = ctx || {};
    var holidays = ctx.holidays || [];
    var events = (ctx.events || []).filter(function (e) { return e.date === day.date; });
    var holiday = holidays.filter(function (h) { return h.date === day.date; })[0] || null;
    var monday = day.weekday === 'Sun' ? holidays.filter(function (h) { return h.date === addDays(day.date, 1); })[0] : null;
    var baseline = salesBaseline(ctx.sales, day.weekday);

    var reasons = [{ text: 'Starts at 50, a normal cart day', points: null }];
    if (!baseline.estimate) {
      var r = clamp((baseline.expected - baseline.typical) / baseline.typical, -1, 1);
      reasons.push({ text: 'Recent ' + day.dayName + ' sales vs a typical cart day', points: WEIGHTS.sales * r });
    } else {
      reasons.push({ text: 'Not enough sales history yet, so this is an estimate', points: 0 });
    }
    var eventPoints = events.reduce(function (a, e) { return a + e.points; }, 0);
    events.forEach(function (e) { reasons.push({ text: e.name, points: e.points }); });
    if (Math.abs(eventPoints) > WEIGHTS.eventCap) {
      reasons.push({ text: 'Event points are capped at ' + fmtPts(clamp(eventPoints, -20, 20)), points: null });
    }
    if (holiday) reasons.push({ text: holiday.name + ' (public holiday)', points: WEIGHTS.holiday });
    else if (monday) reasons.push({ text: monday.name + ' is Monday, long weekend', points: WEIGHTS.longWeekendSunday });

    var score = cartDayScore({
      expectedSales: baseline.expected,
      typicalSales: baseline.typical,
      eventPoints: eventPoints,
      holiday: !!holiday,
      longWeekendSunday: !holiday && !!monday,
    });
    var label = scoreLabel(score);
    var angle = ANGLES[label];
    if (holiday) angle = 'Holiday special: ' + holiday.name + ' hours reminder and a festive drink. ' + angle;
    else if (events.length && events[0].points > 0) angle = events[0].name + ' post. ' + angle;

    return {
      date: day.date, weekday: day.weekday, dayName: day.dayName, hours: day.hours, isToday: !!day.isToday,
      score: score, label: label, estimate: baseline.estimate, angle: angle,
      reasons: reasons.map(function (x) {
        return { text: x.text, points: x.points == null ? null : Math.round(x.points), display: x.points == null ? '' : fmtPts(x.points) };
      }),
      holiday: holiday ? holiday.name : null,
      events: events.map(function (e) { return e.name; }),
    };
  }

  // ---- Content calendar ------------------------------------------------------

  var PILLARS = ['Craft', 'Community', 'Cart Life', 'Mascot Moments'];
  var STATUSES = ['idea', 'drafted', 'designed', 'approved', 'scheduled', 'posted'];

  function cleanCalendar(rows) {
    return (Array.isArray(rows) ? rows : [])
      .filter(function (p) { return p && isValidDate(p.date) && typeof p.topic === 'string'; })
      .map(function (p) {
        return {
          date: p.date,
          platform: String(p.platform || 'Instagram').slice(0, 40),
          format: String(p.format || '').slice(0, 40),
          pillar: PILLARS.indexOf(p.pillar) !== -1 ? p.pillar : 'Craft',
          topic: p.topic.slice(0, 200),
          owner: String(p.owner || '').slice(0, 60),
          status: STATUSES.indexOf(p.status) !== -1 ? p.status : 'idea',
          link: typeof p.link === 'string' && /^https:\/\//.test(p.link) ? p.link : '',
        };
      })
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  }

  // Monday-start weeks covering [from, from + weeks*7), with posts and anchors.
  function calendarWeeks(opts) {
    var start = addDays(opts.from, -((weekday(opts.from) + 6) % 7));
    var weeks = [];
    for (var w = 0; w < (opts.weeks || 4); w++) {
      var days = [];
      for (var d = 0; d < 7; d++) {
        var date = addDays(start, w * 7 + d);
        var info = CART_DAYS[weekday(date)];
        days.push({
          date: date,
          cartDay: info ? info.name + ' ' + info.hours : null,
          holidays: (opts.holidays || []).filter(function (h) { return h.date === date; }).map(function (h) { return h.name; }),
          events: (opts.events || []).filter(function (e) { return e.date === date; }).map(function (e) { return e.name; }),
          posts: (opts.posts || []).filter(function (p) { return p.date === date; }),
        });
      }
      weeks.push({ start: addDays(start, w * 7), days: days });
    }
    return weeks;
  }

  return {
    WEIGHTS: WEIGHTS, MIN_HISTORY: MIN_HISTORY, TZ: TZ, PILLARS: PILLARS, STATUSES: STATUSES,
    parklandNow: parklandNow, addDays: addDays, weekday: weekday, isValidDate: isValidDate,
    upcomingCartDays: upcomingCartDays,
    normalizeHoliday: normalizeHoliday, filterHolidays: filterHolidays, federalHolidays: federalHolidays,
    upcomingHolidays: upcomingHolidays,
    cleanEvents: cleanEvents, salesBaseline: salesBaseline,
    cartDayScore: cartDayScore, scoreLabel: scoreLabel, scoreCartDay: scoreCartDay,
    cleanCalendar: cleanCalendar, calendarWeeks: calendarWeeks,
  };
});
