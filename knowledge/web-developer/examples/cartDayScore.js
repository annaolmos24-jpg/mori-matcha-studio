// Cart Day Score (0-100). Run: node cartDayScore.js
function cartDayScore({ tempMaxF, rainPct, windMph, holiday = false }) {
  let s = 100 - 0.6 * rainPct;
  if (tempMaxF > 90) s -= 3 * (tempMaxF - 90);
  if (windMph > 15) s -= 2 * (windMph - 15);
  if (holiday) s += 5;
  return Math.max(0, Math.min(100, Math.round(s)));
}
module.exports = { cartDayScore };
if (require.main === module) {
  console.log(cartDayScore({ tempMaxF: 82, rainPct: 10, windMph: 8 }));          // 94
  console.log(cartDayScore({ tempMaxF: 93, rainPct: 60, windMph: 20, holiday: true })); // 50
}
