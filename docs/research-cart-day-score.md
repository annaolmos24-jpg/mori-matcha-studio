# Research: Cart Day Score logic

Owner: web-developer (Kai) and analytics-manager (Quinn), reviewed by qa-engineer (Hugo). Research date: 2026-12-11. Revised 2026-12-11: Oriana chose **past sales, local events and holidays** as the inputs and **dropped weather**. Decisions recorded 2026-12-14 (see the Decisions section).

The Cart Day Score is a 0 to 100 number for each upcoming cart day (Wednesday 8am to 12pm, Sunday 8am to 10am) in Parkland, FL. It answers one question: **how strong is this cart day likely to be compared with a normal one?** It drives the suggested post angle and how hard the team promotes that day on Instagram.

## 1. Inputs

| Input | Where it comes from | What it says |
|---|---|---|
| **Past sales** | Oriana's own sales history per cart day, stored privately (see section 4) | How this kind of day usually sells |
| **Local events** | A hand-kept events list in the content calendar: Farmers' Market Sundays, school breaks, church and community events, competing events | Known reasons a day will be busier or quieter |
| **Holidays** | Nager.Date public holidays API (US) | Days off and long weekends |

Weather is **not** used. This removes Open-Meteo from the app, along with its non-commercial licence question and the per-IP rate limits on Netlify.

## 2. Holiday input: Nager.Date

**This changed recently.** `date.nager.at/Api` now redirects to **nagerholidays.com/api**, and the project README says:

| API | Released | Supported | End of life |
|---|---|---|---|
| Community WebApi **v4** | 2026-06-30 | Yes | none set |
| Community WebApi **v3** | 2021-05-18 | Yes | **2027-01-31** |

The team's knowledge files (`knowledge/web-developer/docs/apis-and-scoring.md`, `knowledge/content-coordinator/docs/calendar-anchors.md`) still use the v3 URL `https://date.nager.at/api/v3/PublicHolidays/{year}/US`, which stops being supported on 2027-01-31. Build against v4:

```
GET https://nagerholidays.com/api/v4/Holidays/US/2027
```

v4 response fields: `date`, `name` (English), `countryCode`, `subdivisionCodes` (US uses codes like `US-FL`; v3 called this `counties`), `nationalHoliday` (bool), `holidayTypes` (array of `Public`, `Bank`, `School`, `Authorities`, `Optional`, `Observance`).

- No API key, no stated rate limits, and CORS is enabled, so the browser can call it directly.
- Coverage stops at state level. Parkland or Broward dates (school breaks, the market) must come from the events list.
- Some dates are marked "Tentative" (pending official confirmation).

**Rule:** count a holiday if `holidayTypes` includes `Public` and either `nationalHoliday` is true or `subdivisionCodes` includes `US-FL`. Fetch this year and next year so late December looks into January. Cache per year for 7 days.

## 3. Local events input

The events list is a small file the content coordinator (Cami) and Oriana maintain, for example `content/events.json`:

```json
[
  { "date": "2027-01-10", "name": "Parkland Farmers' Market", "points": 15 },
  { "date": "2027-03-17", "name": "Broward spring break week", "points": -5 },
  { "date": "2027-02-14", "name": "Valentine's Day pop-up with church group", "points": 10 }
]
```

- `points` runs from -20 to +20 and is Oriana's judgment of the effect. Once there is sales history from event days, analytics-manager (Quinn) can suggest better values.
- Known anchor: the Parkland Farmers' Market booth on 12 Sundays from November 2026 to April 2027 (`knowledge/content-coordinator/docs/calendar-anchors.md`).
- If two events fall on the same day, add their points, then cap the total at ±20.

## 4. Past sales input

**What we need per past cart day:** date, Wednesday or Sunday, total sales, and number of orders. Hourly sales are not needed.

**Expected sales for an upcoming day:**

- `expected` = the average of the last 8 cart days on the same weekday, **excluding** days that had an event or holiday, so those are not counted twice.
- `typical` = the median of the last 24 cart days (both weekdays), which is about 12 weeks.
- Once there is a year of history, `expected` can use the same week last year instead.
- **Cold start:** with fewer than 4 same-weekday days of history, the sales part is 0 and the score is labelled "estimate".

**Privacy:** sales numbers are private business data. The GitHub repo is **public** (checked 2026-12-14), so sales must **never** go in it. Store them in a Supabase table that only `super_admin` can read, protected by row-level security. The browser only receives the computed `expected` and `typical` numbers.

## 5. Proposed formula (v2)

```
score = 50                                              neutral day
score += 30 × clamp((expected − typical) / typical, −1, +1)   sales: −30 … +30
score += clamp(sum of event points, −20, +20)          events: −20 … +20
score += 10 if the cart day is a public holiday
      or  5 if it is the Sunday before a Monday holiday (long weekend)
clamp to 0..100, round
```

Reference code, checked with Node on 2026-12-11:

```js
function cartDayScore({ expectedSales = null, typicalSales = null, eventPoints = 0, holiday = false, longWeekendSunday = false }) {
  let s = 50;
  if (expectedSales != null && typicalSales > 0) {
    const r = Math.max(-1, Math.min(1, (expectedSales - typicalSales) / typicalSales));
    s += 30 * r;
  }
  s += Math.max(-20, Math.min(20, eventPoints));
  if (holiday) s += 10; else if (longWeekendSunday) s += 5;
  return Math.max(0, Math.min(100, Math.round(s)));
}
```

Test vectors (output of the code above):

| expected | typical | event pts | holiday | long-weekend Sunday | score |
|---|---|---|---|---|---|
| 400 | 400 | 0 | no | no | 50 (a normal day) |
| 520 | 400 | 0 | no | no | 59 |
| 300 | 400 | 0 | no | no | 43 |
| 460 | 400 | 15 | no | no | 70 (market Sunday) |
| 380 | 400 | 0 | no | yes | 54 |
| 440 | 400 | 15 | yes | yes | 78 (holiday wins over long weekend) |
| 900 | 400 | 20 | yes | no | 100 (upper clamp) |
| 0 | 400 | -20 | no | no | 0 (lower clamp) |
| none | none | 15 | no | no | 65 (cold start, "estimate") |
| none | none | 35 | no | no | 70 (events capped at +20) |

### Labels and post angles (for copywriter and content-coordinator)

| Score | Label | Suggested angle |
|---|---|---|
| 75 to 100 | Big day | Hype it: countdown story, "see you at the market", new drink reveal |
| 55 to 74 | Good day | Regular menu post plus a reminder story that morning |
| 40 to 54 | Normal day | Behind-the-scenes or mascot content, keep the routine |
| 0 to 39 | Slow day | Give people a reason to come: loyalty stamp, bring-a-friend, pre-order |

Holidays add their own angle ("holiday special"), and events add theirs (for example a Farmers' Market booth post).

## 6. What this replaces

The earlier v1 formula used rain probability, heat over 90°F and wind over 15 mph from Open-Meteo, plus a +5 holiday bonus. On 2026-12-14 every team file was switched to v2 and to the Nager.Date v4 URL: `docs/project-idea.md`, `docs/build-prompt.md`, `docs/step10-interview-prompts.md`, the `pwa-build` and `content-calendar` skills, the web-developer, web-architect, netlify-engineer and content-coordinator agents, and the knowledge files listed in the Decisions section.

## Sources

- Nager.Date API page (redirects to nagerholidays.com/api): https://date.nager.at/Api (retrieved 2026-12-11)
- Nager.Date project README (v3 end of life, v4 fields, subdivisions, tentative dates): https://github.com/nager/Nager.Date (retrieved 2026-12-11)
- Team knowledge: `knowledge/content-coordinator/docs/calendar-anchors.md` (cart hours, Farmers' Market Sundays), `knowledge/web-developer/examples/cartDayScore.js` (v1 formula), `knowledge/analytics-manager/docs/metric-definitions.md` (read 2026-12-11)

## Decisions (2026-12-14)

Oriana asked the team to settle the open questions. These are the defaults the build will use. Each can be changed later without redesign.

1. **Where sales come from: a CSV import that works with any point of sale.** One row per cart day: `date`, `total_sales`, `orders` (template: `knowledge/analytics-manager/examples/sales-import-template.csv`). Square, Toast, Clover or a spreadsheet can all produce this, so the app does not depend on one vendor and needs no POS API key. A super_admin uploads it in the app, and rows go into the Supabase `sales_days` table (`knowledge/supabase-auth-engineer/examples/sales_days.sql`). A direct POS connection can come later.
2. **How much history: it doesn't block launch.** The score works on day one in "estimate" mode, using events and holidays only. Sales switch on by themselves once there are 4 same-weekday cart days. Importing any past cart days Oriana has makes the score useful sooner.
3. **Weights: approved as proposed.** Base 50, sales ±30, events ±20, holiday +10, long-weekend Sunday +5. They sit in one `WEIGHTS` object in `knowledge/web-developer/examples/cartDayScore.js`, so they are a one-line change. Quinn compares scores with actual sales after 8 weeks of history and suggests tuning.
4. **Event points: Cami proposes, Oriana approves.** Events live in `content/events.json` (example: `knowledge/content-coordinator/examples/events.json`). Changes go through the Agent Console's Approve step like any other file. Farmers' Market Sundays are +15.
5. **Repo visibility: public.** Sales stay in Supabase behind row-level security. Event names and points in the repo are fine to be public.
6. **Other files: updated.** All team docs, skills, agents and knowledge now describe v2 and use the Nager.Date v4 URL. The reference code and QA test (`knowledge/qa-engineer/examples/cartDayScore.test.js`) pass with Node, including the baseline, cold-start and label logic.

## Still for Oriana (not blocking)

- Export past cart days from your point of sale or spreadsheet when convenient, in the template format above.
- If any of the example events in `events.json` are wrong for your calendar (Valentine's pop-up, spring break week), tell Cami.
