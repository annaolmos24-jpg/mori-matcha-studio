// Run: node knowledge/qa-engineer/examples/cartDayScore.test.js
const assert = require('assert');
const { cartDayScore, salesBaseline, scoreLabel } = require('../../web-developer/examples/cartDayScore.js');

const v = [
  [{ expectedSales: 400, typicalSales: 400 }, 50],
  [{ expectedSales: 520, typicalSales: 400 }, 59],
  [{ expectedSales: 300, typicalSales: 400 }, 43],
  [{ expectedSales: 460, typicalSales: 400, eventPoints: 15 }, 70],
  [{ expectedSales: 380, typicalSales: 400, longWeekendSunday: true }, 54],
  [{ expectedSales: 440, typicalSales: 400, eventPoints: 15, holiday: true, longWeekendSunday: true }, 78],
  [{ expectedSales: 900, typicalSales: 400, eventPoints: 20, holiday: true }, 100],
  [{ expectedSales: 0, typicalSales: 400, eventPoints: -20 }, 0],
  [{ eventPoints: 15 }, 65],
  [{ eventPoints: 35 }, 70], // events capped at +20
];
for (const [input, want] of v) assert.strictEqual(cartDayScore(input), want, JSON.stringify(input));

// Cold start: fewer than 4 same-weekday days means no sales part
const few = [{ weekday: 'Wed', sales: 300 }, { weekday: 'Wed', sales: 320 }, { weekday: 'Sun', sales: 200 }];
assert.deepStrictEqual(salesBaseline(few, 'Wed'), { expected: null, typical: null, estimate: true });

// Special days (events, holidays) are left out of "expected"
const hist = [
  { weekday: 'Wed', sales: 300 }, { weekday: 'Sun', sales: 200 },
  { weekday: 'Wed', sales: 340 }, { weekday: 'Sun', sales: 600, special: true },
  { weekday: 'Wed', sales: 320 }, { weekday: 'Sun', sales: 220 },
  { weekday: 'Wed', sales: 340 }, { weekday: 'Sun', sales: 240 },
];
const b = salesBaseline(hist, 'Wed');
assert.strictEqual(b.expected, 325);
assert.strictEqual(b.typical, 310); // median of all 8 days: (300 + 320) / 2
assert.strictEqual(b.estimate, false);

assert.strictEqual(scoreLabel(80), 'Big day');
assert.strictEqual(scoreLabel(60), 'Good day');
assert.strictEqual(scoreLabel(50), 'Normal day');
assert.strictEqual(scoreLabel(20), 'Slow day');
console.log('all tests passed');
