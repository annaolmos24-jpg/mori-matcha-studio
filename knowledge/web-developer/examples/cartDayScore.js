// Cart Day Score v2 (0-100): past sales + local events + US holidays. No weather.
// Decided 2026-12-14, see docs/research-cart-day-score.md. Run: node cartDayScore.js
const WEIGHTS = { base: 50, sales: 30, eventCap: 20, holiday: 10, longWeekendSunday: 5 };
const MIN_HISTORY = 4; // same-weekday cart days needed before sales count

// pastDays: [{ date: 'YYYY-MM-DD', weekday: 'Wed'|'Sun', sales: number, special: bool }]
// special = that day had an event or holiday, so it is left out of "expected".
function salesBaseline(pastDays, weekday) {
  const same = pastDays.filter(d => d.weekday === weekday && !d.special).slice(-8);
  if (same.length < MIN_HISTORY) return { expected: null, typical: null, estimate: true };
  const expected = same.reduce((a, d) => a + d.sales, 0) / same.length;
  const recent = pastDays.slice(-24).map(d => d.sales).sort((a, b) => a - b); // about 12 weeks of Wed + Sun
  const mid = Math.floor(recent.length / 2);
  const typical = recent.length % 2 ? recent[mid] : (recent[mid - 1] + recent[mid]) / 2;
  return { expected, typical, estimate: false };
}

function cartDayScore({ expectedSales = null, typicalSales = null, eventPoints = 0, holiday = false, longWeekendSunday = false }) {
  let s = WEIGHTS.base;
  if (expectedSales != null && typicalSales > 0) {
    const r = Math.max(-1, Math.min(1, (expectedSales - typicalSales) / typicalSales));
    s += WEIGHTS.sales * r;
  }
  s += Math.max(-WEIGHTS.eventCap, Math.min(WEIGHTS.eventCap, eventPoints));
  if (holiday) s += WEIGHTS.holiday;
  else if (longWeekendSunday) s += WEIGHTS.longWeekendSunday;
  return Math.max(0, Math.min(100, Math.round(s)));
}

function scoreLabel(score) {
  if (score >= 75) return 'Big day';
  if (score >= 55) return 'Good day';
  if (score >= 40) return 'Normal day';
  return 'Slow day';
}

module.exports = { cartDayScore, salesBaseline, scoreLabel, WEIGHTS };
if (require.main === module) {
  console.log(cartDayScore({ expectedSales: 460, typicalSales: 400, eventPoints: 15 })); // 70, market Sunday
  console.log(cartDayScore({ eventPoints: 15 }));                                         // 65, no history yet
}
