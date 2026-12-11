# Research: Cart Day Score logic

Owner: web-developer (Kai), reviewed by qa-engineer (Hugo). Research date: 2026-12-11.

The Cart Day Score is a 0 to 100 number for each upcoming cart day (Wednesday 8am to 12pm, Sunday 8am to 10am) at Parkland, FL. It comes from the Open-Meteo forecast plus US public holidays from Nager.Date, and it drives the suggested post angle on the This Week screen.

## 1. Weather input: Open-Meteo Forecast API

**Endpoint:** `GET https://api.open-meteo.com/v1/forecast` (no key needed on the free tier).

Parameters that matter for us (from the official parameter table):

| Parameter | What it does | Our value |
|---|---|---|
| `latitude`, `longitude` | WGS84 coordinates. Use a negative longitude for the Americas. | `26.31`, `-80.24` (Parkland, FL) |
| `daily` | Daily aggregates. **If `daily` is set, `timezone` is required.** | see below |
| `hourly` | Hourly values, needed if we score only the cart hours | see below |
| `timezone` | Sets daily boundaries and timestamps. Any tz database name. | `America/New_York` |
| `temperature_unit` | Default celsius | `fahrenheit` |
| `wind_speed_unit` | Default kmh (also `ms`, `mph`, `kn`) | `mph` |
| `precipitation_unit` | Default mm | `inch` (display only) |
| `forecast_days` | 0 to 16, default 7 | `16` gives about 4 to 5 cart days ahead |

Daily variables we use (24 hour aggregates of the hourly values):

- `temperature_2m_max` (°F with `temperature_unit=fahrenheit`)
- `apparent_temperature_max` (feels-like, includes humidity and sun, which matters in South Florida)
- `precipitation_probability_max` (%)
- `wind_speed_10m_max` and `wind_gusts_10m_max` (mph)
- `uv_index_max`
- `weather_code` (WMO code for the most severe condition of the day; 95, 96, 97, 99 are thunderstorms)

Hourly equivalents exist for all of these (`temperature_2m`, `apparent_temperature`, `precipitation_probability`, `wind_speed_10m`, `wind_gusts_10m`, `uv_index`, `weather_code`).

Facts from the docs that change how we score:

1. **Daily values cover the whole 24 hours, not our cart window.** In South Florida, afternoon thunderstorms are common, so a day with a high `precipitation_probability_max` may still have a dry 8am to 12pm. Scoring the hourly values inside the cart window is more accurate.
2. **`precipitation_probability` is the chance of more than 0.1 mm in the hour.** It comes from ensemble models at about 27 km resolution (30 simulations). It is not "how much it will rain".
3. **DST is ignored inside one response.** The UTC offset is resolved at request time and kept fixed for the whole response, including across daylight saving changes. For DST-aware local times the docs say to request `timeformat=unixtime` and convert with the returned timezone. In 2027, DST starts Sunday March 14 and ends Sunday November 7, and both are cart days. A forecast fetched before the switch would put the "8am" hourly slot one hour off on those Sundays.
4. **Errors** return HTTP 400 with `{"error": true, "reason": "..."}`.
5. **Coordinates move.** The response `latitude`/`longitude` is the center of the grid cell used, which can be a few kilometres from what we asked for. That is fine for us.
6. In North America, `best_match` adds NOAA RRFS on top of the global models and has 15-minutely data.

Example request (daily only, matches the team's current knowledge file):

```
https://api.open-meteo.com/v1/forecast?latitude=26.31&longitude=-80.24
  &daily=temperature_2m_max,apparent_temperature_max,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,uv_index_max,weather_code
  &temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=America/New_York&forecast_days=16
```

Recommended request (adds hourly values for the cart window):

```
...&hourly=precipitation_probability,apparent_temperature,wind_speed_10m,wind_gusts_10m,weather_code,uv_index
```

### Licence and rate limits (important)

The Open-Meteo **free API is for non-commercial use only**, under 10,000 calls per day, 5,000 per hour, 600 per minute and 300,000 per month, with data under CC BY 4.0 (attribution required). Their own examples of commercial use include "commercial products or promotional activities". The terms also warn that apps hosted on providers such as **Netlify** may be rate-limited earlier than expected because limits are applied per IP. See Open questions.

## 2. Holiday input: Nager.Date

**This changed recently.** `date.nager.at/Api` now redirects to **nagerholidays.com/api**, and the project README says:

| API | Released | Supported | End of life |
|---|---|---|---|
| Community WebApi **v4** | 2026-06-30 | Yes | none set |
| Community WebApi **v3** | 2021-05-18 | Yes | **2027-01-31** |

The team's knowledge files (`knowledge/web-developer/docs/apis-and-scoring.md`, `knowledge/content-coordinator/docs/calendar-anchors.md`) still use the v3 URL `https://date.nager.at/api/v3/PublicHolidays/{year}/US`. **That stops being supported on 2027-01-31, about seven weeks from today.** Build against v4:

```
GET https://nagerholidays.com/api/v4/Holidays/US/2027
```

v4 response fields: `date` (string), `name` (English), `countryCode`, `subdivisionCodes` (array, US uses codes like `US-FL`; v3 called this `counties`), `nationalHoliday` (bool), `holidayTypes` (array of `Public`, `Bank`, `School`, `Authorities`, `Optional`, `Observance`).

Other facts:

- No API key, no rate limits stated, and CORS is enabled, so the browser can call it directly.
- Coverage stops at first-level subdivisions (states). There is nothing city-level, so Parkland or Broward events (school breaks, the farmers market) must be added by hand in the content calendar.
- Some dates are marked "Tentative" (pending official confirmation).

**Rule for us:** count a holiday if `nationalHoliday === true` or `subdivisionCodes` includes `US-FL`, and `holidayTypes` includes `Public`. Fetch the current year and next year so that late December looks ahead into January.

## 3. The current formula (v1, from team knowledge)

Source: `knowledge/web-developer/examples/cartDayScore.js`. I ran its examples and the QA test today, and they pass.

```
score = 100
score -= 0.6 × rainPct                      (precipitation probability, 0–100)
score -= 3 × (tempMaxF − 90)   if tempMaxF > 90
score -= 2 × (windMph − 15)    if windMph > 15
score += 5                     if holiday
clamp to 0..100, round
```

Test vectors (computed with the team's code on 2026-12-11):

| tempMaxF | rain % | wind mph | holiday | score |
|---|---|---|---|---|
| 82 | 10 | 8 | no | 94 |
| 93 | 60 | 20 | yes | 50 |
| 100 | 100 | 40 | no | 0 |
| 90 | 0 | 15 | no | 100 (edge: exactly at thresholds) |
| 91 | 0 | 16 | no | 95 |
| 75 | 0 | 5 | yes | 100 (bonus clamped) |
| 88 | 40 | 12 | no | 76 |
| 95 | 30 | 18 | no | 61 |

## 4. Recommended changes (v2, for Oriana to approve)

These keep the same weights so the numbers stay familiar.

1. **Score the cart window, not the whole day.** Take the max hourly `precipitation_probability`, max `apparent_temperature` and max `wind_gusts_10m` (or `wind_speed_10m`) between 08:00 and 12:00 on Wednesdays and 08:00 and 10:00 on Sundays. Fall back to the daily values if hourly data is missing.
2. **Use feels-like temperature** (`apparent_temperature`) for the heat penalty. Parkland mornings are humid, so this matches what customers feel.
3. **Thunderstorm cap.** If any `weather_code` in the window is 95 to 99, cap the score at 20, because lightning means the cart cannot operate safely.
4. **Clear holiday rule.** Give +5 when the cart day is a holiday or is the Sunday of a long weekend (that is, the Monday after it is a holiday). The current code says "holiday weekend" in the skill but only checks a boolean.
5. **UV is shown, not scored.** The project idea lists UV. Display it as a post-angle hint (for example "UV 9: shade and iced drinks") rather than lowering the score.
6. **Post angle from score and weather** (for copywriter and content-coordinator):
   - 80 to 100 and feels-like ≥ 85°F → "iced drink day"
   - 80 to 100 and feels-like < 70°F → "cozy hot matcha day"
   - holiday → "holiday special"
   - 50 to 79 → "come early, beat the rain/heat"
   - below 50 → "rain check" story, or promote pre-orders
7. **Show "forecast date" next to the score.** Forecast skill drops with lead time. A score for a cart day 12+ days away should be labelled "early look".

## 5. Caching

- The pwa-build skill says cache API responses for at least 1 hour. Open-Meteo models update hourly to every 6 hours, so 1 to 3 hours is reasonable for the forecast.
- Holidays change rarely. Cache them per year for 7 days.
- Daily use is a few calls, which is far under every free-tier limit.

## Sources

All retrieved 2026-12-11.

- Open-Meteo Weather Forecast API docs: https://open-meteo.com/en/docs (retrieved 2026-12-11)
- Open-Meteo Terms (licence, limits, commercial use): https://open-meteo.com/en/terms (retrieved 2026-12-11)
- Nager.Date API page (redirects to nagerholidays.com/api): https://date.nager.at/Api (retrieved 2026-12-11)
- Nager.Date project README (v3 end of life, v4 fields, subdivisions): https://github.com/nager/Nager.Date (retrieved 2026-12-11)
- Team knowledge: `knowledge/web-developer/docs/apis-and-scoring.md`, `knowledge/web-developer/examples/cartDayScore.js`, `knowledge/content-coordinator/docs/calendar-anchors.md` (read 2026-12-11)

## Open questions

1. **Commercial use of Open-Meteo.** Mori Matcha is a business and the app plans promotional posts. Under Open-Meteo's terms that probably counts as commercial use, which needs a paid API plan (with an `apikey` and the `customer-` server prefix). Does Oriana want to subscribe, or ask Open-Meteo whether a small internal planning tool qualifies as non-commercial?
2. **Migrate to Nager.Date v4 before 2027-01-31?** The team knowledge files point at v3. Should agent-builder update those files now?
3. **Approve the v2 formula?** In particular: the cart-window hours, feels-like heat, the thunderstorm cap of 20, and the long-weekend rule.
4. **Wind:** penalize sustained wind or gusts? Gusts are what knock over cups and signage, but the gust number runs higher, so the 15 mph threshold would need retuning.
5. **Local events:** should the Parkland Farmers' Market Sundays (Nov 2026 to Apr 2027) get their own bonus? Nager.Date cannot supply them.
6. **DST Sundays** (2027-03-14 and 2027-11-07): request `timeformat=unixtime` and convert locally, or accept a one-hour drift on those two days?
