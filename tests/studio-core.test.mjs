// Cart Day Score, cart days, holidays, events and calendar logic (public/js/studio-core.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const core = require('../public/js/studio-core.js');
const v4 = JSON.parse(readFileSync(new URL('./fixtures/nager-v4-us-2027.json', import.meta.url)));
const v3 = JSON.parse(readFileSync(new URL('./fixtures/nager-v3-us-2026.json', import.meta.url)));

test('Cart Day Score v2 vectors from docs/research-cart-day-score.md', () => {
  const vectors = [
    [{ expectedSales: 400, typicalSales: 400 }, 50],
    [{ expectedSales: 520, typicalSales: 400 }, 59],
    [{ expectedSales: 300, typicalSales: 400 }, 43],
    [{ expectedSales: 460, typicalSales: 400, eventPoints: 15 }, 70],
    [{ expectedSales: 380, typicalSales: 400, longWeekendSunday: true }, 54],
    [{ expectedSales: 440, typicalSales: 400, eventPoints: 15, holiday: true, longWeekendSunday: true }, 78],
    [{ expectedSales: 900, typicalSales: 400, eventPoints: 20, holiday: true }, 100],
    [{ expectedSales: 0, typicalSales: 400, eventPoints: -20 }, 0],
    [{ eventPoints: 15 }, 65],
    [{ eventPoints: 35 }, 70],
  ];
  for (const [input, want] of vectors) assert.equal(core.cartDayScore(input), want, JSON.stringify(input));
});

test('labels at the boundaries', () => {
  assert.equal(core.scoreLabel(100), 'Big day');
  assert.equal(core.scoreLabel(75), 'Big day');
  assert.equal(core.scoreLabel(74), 'Good day');
  assert.equal(core.scoreLabel(55), 'Good day');
  assert.equal(core.scoreLabel(54), 'Normal day');
  assert.equal(core.scoreLabel(40), 'Normal day');
  assert.equal(core.scoreLabel(39), 'Slow day');
  assert.equal(core.scoreLabel(0), 'Slow day');
});

test('sales baseline: cold start and special days left out', () => {
  const few = [{ weekday: 'Wed', sales: 300 }, { weekday: 'Wed', sales: 320 }, { weekday: 'Sun', sales: 200 }];
  assert.deepEqual(core.salesBaseline(few, 'Wed'), { expected: null, typical: null, estimate: true });
  const hist = [
    { weekday: 'Wed', sales: 300 }, { weekday: 'Sun', sales: 200 },
    { weekday: 'Wed', sales: 340 }, { weekday: 'Sun', sales: 600, special: true },
    { weekday: 'Wed', sales: 320 }, { weekday: 'Sun', sales: 220 },
    { weekday: 'Wed', sales: 340 }, { weekday: 'Sun', sales: 240 },
  ];
  assert.deepEqual(core.salesBaseline(hist, 'Wed'), { expected: 325, typical: 310, estimate: false });
});

test('upcoming cart days are Wednesdays and Sundays in Parkland time', () => {
  // Tue 2026-12-15 10:00 in Parkland (15:00 UTC)
  const days = core.upcomingCartDays({ now: new Date('2026-12-15T15:00:00Z'), days: 14 });
  assert.deepEqual(days.map((d) => d.date), ['2026-12-16', '2026-12-20', '2026-12-23', '2026-12-27']);
  assert.deepEqual(days.map((d) => d.weekday), ['Wed', 'Sun', 'Wed', 'Sun']);
  assert.equal(days[0].hours, '8am to 12pm');
  assert.equal(days[1].hours, '8am to 10am');
});

test('today counts until the shift ends, then it drops off', () => {
  // Wed 2026-12-16 11:30 Parkland = 16:30 UTC: still open
  let d = core.upcomingCartDays({ now: new Date('2026-12-16T16:30:00Z'), days: 7 });
  assert.equal(d[0].date, '2026-12-16');
  assert.equal(d[0].isToday, true);
  // 12:30 Parkland = 17:30 UTC: closed, next is Sunday
  d = core.upcomingCartDays({ now: new Date('2026-12-16T17:30:00Z'), days: 7 });
  assert.equal(d[0].date, '2026-12-20');
});

test('Parkland date wins over UTC near midnight (device in another timezone)', () => {
  // 2026-12-17 03:00 UTC is still Wed 2026-12-16 22:00 in Parkland (shift over)
  const now = new Date('2026-12-17T03:00:00Z');
  assert.equal(core.parklandNow(now).date, '2026-12-16');
  assert.equal(core.upcomingCartDays({ now, days: 7 })[0].date, '2026-12-20');
});

test('DST changes (2027-03-14 and 2027-11-07, both Sundays) keep cart days right', () => {
  const spring = core.upcomingCartDays({ now: new Date('2027-03-13T15:00:00Z'), days: 9 });
  assert.deepEqual(spring.map((d) => d.date), ['2027-03-14', '2027-03-17', '2027-03-21']);
  const fall = core.upcomingCartDays({ now: new Date('2027-11-06T15:00:00Z'), days: 9 });
  assert.deepEqual(fall.map((d) => d.date), ['2027-11-07', '2027-11-10', '2027-11-14']);
});

test('Nager.Date v4: Public and (national or US-FL) only', () => {
  const names = core.filterHolidays(v4).map((h) => h.name);
  assert.ok(names.includes("New Year's Day"));
  assert.ok(names.includes('Florida Test Day (fixture)'));
  assert.ok(!names.includes("Lincoln's Birthday"), 'observance, not public');
  assert.ok(!names.includes('Texas-only Day (fixture)'), 'other state only');
  assert.equal(names.length, 7);
});

test('Nager.Date v3 rows are normalized the same way', () => {
  const rows = core.filterHolidays(v3);
  assert.deepEqual(rows.map((h) => h.date), ['2026-11-26', '2026-12-25']);
});

test('filterHolidays ignores junk and duplicates', () => {
  assert.deepEqual(core.filterHolidays(null), []);
  assert.deepEqual(core.filterHolidays([{ date: 'nope', holidayTypes: ['Public'], nationalHoliday: true }]), []);
  assert.equal(core.filterHolidays([v4[0], v4[0]]).length, 1);
});

test('built-in federal holidays for 2027 match the known dates', () => {
  const byName = Object.fromEntries(core.federalHolidays(2027).map((h) => [h.name, h.date]));
  assert.equal(byName['Martin Luther King, Jr. Day'], '2027-01-18');
  assert.equal(byName["Washington's Birthday"], '2027-02-15');
  assert.equal(byName['Memorial Day'], '2027-05-31');
  assert.equal(byName['Labor Day'], '2027-09-06');
  assert.equal(byName['Columbus Day'], '2027-10-11');
  assert.equal(byName['Thanksgiving Day'], '2027-11-25');
  assert.equal(core.federalHolidays(2026).find((h) => h.name === 'Thanksgiving Day').date, '2026-11-26');
});

test('events: invalid rows dropped, points clamped to -20..20', () => {
  const ev = core.cleanEvents([
    { date: '2027-01-10', name: "Parkland Farmers' Market", points: 15 },
    { date: '2027-02-30', name: 'Bad date', points: 5 },
    { date: '2027-03-01', name: '', points: 5 },
    { date: '2027-03-02', name: 'Huge', points: 99 },
    { date: '2027-03-03', name: 'Text points', points: 'lots' },
  ]);
  assert.deepEqual(ev, [
    { date: '2027-01-10', name: "Parkland Farmers' Market", points: 15 },
    { date: '2027-03-02', name: 'Huge', points: 20 },
    { date: '2027-03-03', name: 'Text points', points: 0 },
  ]);
});

test('scoreCartDay: market Sunday is a Good day estimate with reasons', () => {
  const r = core.scoreCartDay(
    { date: '2026-12-20', weekday: 'Sun', dayName: 'Sunday', hours: '8am to 10am' },
    { holidays: [], events: [{ date: '2026-12-20', name: "Parkland Farmers' Market", points: 15 }], sales: [] },
  );
  assert.equal(r.score, 65);
  assert.equal(r.label, 'Good day');
  assert.equal(r.estimate, true);
  assert.deepEqual(r.reasons.map((x) => x.text), [
    'Starts at 50, a normal cart day',
    'Not enough sales history yet, so this is an estimate',
    "Parkland Farmers' Market",
  ]);
  assert.equal(r.reasons[2].display, '+15');
  assert.match(r.angle, /Farmers' Market/);
});

test('scoreCartDay: Sunday before MLK Day gets the long weekend +5', () => {
  const holidays = core.filterHolidays(v4);
  const r = core.scoreCartDay({ date: '2027-01-17', weekday: 'Sun', dayName: 'Sunday', hours: '8am to 10am' }, { holidays, events: [] });
  assert.equal(r.score, 55);
  assert.equal(r.reasons.at(-1).text, 'Martin Luther King, Jr. Day is Monday, long weekend');
  assert.equal(r.reasons.at(-1).points, 5);
});

test('scoreCartDay: holiday on a cart day +10 and a holiday angle', () => {
  const holidays = [{ date: '2027-07-04', name: 'Independence Day', types: ['Public'], national: true, subdivisions: [] }];
  const r = core.scoreCartDay({ date: '2027-07-04', weekday: 'Sun', dayName: 'Sunday', hours: '8am to 10am' }, { holidays, events: [] });
  assert.equal(r.score, 60);
  assert.equal(r.holiday, 'Independence Day');
  assert.match(r.angle, /^Holiday special/);
});

test('scoreCartDay: event points are capped and the cap is explained', () => {
  const events = [
    { date: '2027-01-10', name: 'A', points: 15 },
    { date: '2027-01-10', name: 'B', points: 15 },
  ];
  const r = core.scoreCartDay({ date: '2027-01-10', weekday: 'Sun', dayName: 'Sunday', hours: '' }, { events });
  assert.equal(r.score, 70);
  assert.ok(r.reasons.some((x) => /capped at \+20/.test(x.text)));
});

test('scoreCartDay: sales history switches estimate off and adds a sales reason', () => {
  const sales = [];
  for (let i = 0; i < 4; i++) sales.push({ weekday: 'Wed', sales: 520 }, { weekday: 'Sun', sales: 280 });
  const r = core.scoreCartDay({ date: '2027-01-13', weekday: 'Wed', dayName: 'Wednesday', hours: '' }, { sales });
  assert.equal(r.estimate, false);
  // expected 520, typical median of [280 x4, 520 x4] = 400 -> +9
  assert.equal(r.score, 59);
  assert.equal(r.reasons[1].points, 9);
});

test('slow day angle suggests a reason to come', () => {
  const r = core.scoreCartDay({ date: '2027-03-17', weekday: 'Wed', dayName: 'Wednesday', hours: '' }, { events: [{ date: '2027-03-17', name: 'Spring break', points: -15 }] });
  assert.equal(r.label, 'Slow day');
  assert.match(r.angle, /loyalty stamp/);
});

test('calendar: cleaned, sorted, and laid out in Monday weeks with anchors', () => {
  const posts = core.cleanCalendar([
    { date: '2026-12-20', topic: 'Market', pillar: 'Community', status: 'idea' },
    { date: '2026-12-16', topic: 'Live', pillar: 'Nope', status: 'weird', link: 'javascript:alert(1)' },
    { date: 'bad', topic: 'x' },
  ]);
  assert.deepEqual(posts.map((p) => p.date), ['2026-12-16', '2026-12-20']);
  assert.equal(posts[0].pillar, 'Craft');
  assert.equal(posts[0].status, 'idea');
  assert.equal(posts[0].link, '');
  const weeks = core.calendarWeeks({ from: '2026-12-16', weeks: 2, posts, events: [{ date: '2026-12-20', name: 'Market' }], holidays: [{ date: '2026-12-25', name: 'Christmas Day' }] });
  assert.equal(weeks[0].start, '2026-12-14');
  assert.equal(weeks[0].days.length, 7);
  const wed = weeks[0].days[2];
  assert.equal(wed.date, '2026-12-16');
  assert.match(wed.cartDay, /^Wednesday/);
  assert.equal(weeks[0].days[6].events[0], 'Market');
  assert.equal(weeks[1].days[4].holidays[0], 'Christmas Day');
});

test('shipped content files are valid and on schedule', () => {
  const events = JSON.parse(readFileSync(new URL('../public/content/events.json', import.meta.url)));
  const posts = JSON.parse(readFileSync(new URL('../public/content/calendar.json', import.meta.url)));
  assert.equal(core.cleanEvents(events).length, events.length);
  assert.equal(core.cleanCalendar(posts).length, posts.length);
  for (const p of posts) {
    assert.ok(core.PILLARS.includes(p.pillar), p.topic);
    assert.ok(core.STATUSES.includes(p.status), p.topic);
    assert.ok(!/—/.test(p.topic), `no em dashes: ${p.topic}`);
  }
  for (const e of events) if (/Farmers/.test(e.name)) assert.equal(core.weekday(e.date), 0, 'market is on Sundays');
});
