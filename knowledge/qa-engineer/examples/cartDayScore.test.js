// Run: node cartDayScore.test.js (from knowledge/web-developer/examples)
const assert = require('assert');
const { cartDayScore } = require('../../web-developer/examples/cartDayScore.js');
assert.strictEqual(cartDayScore({ tempMaxF: 82, rainPct: 10, windMph: 8 }), 94);
assert.strictEqual(cartDayScore({ tempMaxF: 100, rainPct: 100, windMph: 40 }), 0);
console.log('all tests passed');
