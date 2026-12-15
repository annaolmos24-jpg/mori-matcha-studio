# Nager.Date, sales, events, and Cart Day Score

## Sources
- https://date.nager.at/Api (redirects to https://nagerholidays.com/api, retrieved 2026-12-11)
- https://github.com/nager/Nager.Date (v3 end of life 2027-01-31, v4 fields, retrieved 2026-12-11)
- docs/research-cart-day-score.md (decisions 2026-12-14)

## Notes
No weather. Open-Meteo is not used (Oriana's decision, 2026-12-14).

Holidays: GET https://nagerholidays.com/api/v4/Holidays/US/{year}. Do not use the old v3 URL (date.nager.at/api/v3/PublicHolidays), which loses support on 2027-01-31. Count a day if holidayTypes includes "Public" and (nationalHoliday is true or subdivisionCodes includes "US-FL"). Fetch this year and next. Cache 7 days.

Events: public/content/events.json in the repo (served at /content/events.json), [{ date, name, points }] with points -20 to +20.

Sales: Supabase table sales_days (RLS, super_admin only). Never put sales numbers in the repo, because the repo is public. Oriana imports a CSV (date, total_sales, orders) from her point of sale or a spreadsheet.

Cart Day Score v2: start 50. Add 30 x clamp((expected - typical) / typical, -1, 1), where expected = average of the last 8 same-weekday cart days without an event or holiday, and typical = median of the last 24 cart days. Add event points capped at +-20. Add 10 for a public holiday, or 5 for the Sunday before a Monday holiday. Clamp 0 to 100. With fewer than 4 same-weekday days of history, skip the sales part and label the score "estimate". Labels: 75+ Big day, 55-74 Good day, 40-54 Normal day, below 40 Slow day. Code: examples/cartDayScore.js.
