# Cart schedule and calendar anchors

## Sources
- https://date.nager.at/Api (redirects to https://nagerholidays.com/api, retrieved 2026-12-11)
- https://help.instagram.com/ (retrieved 2026-12-10)
- docs/research-cart-day-score.md (decisions 2026-12-14)

## Notes
Cart days: Wednesday 8am to 12pm, Sunday 8am to 10am. Parkland Farmers' Market booth on 12 Sundays, November 2026 to April 2027 (+15 event points each). Nager.Date v4 returns US public holidays by year: GET https://nagerholidays.com/api/v4/Holidays/US/{year}. The old v3 URL loses support on 2027-01-31.

Local events live in public/content/events.json (served at /content/events.json); planned posts in public/content/calendar.json. Cami proposes events and points (-20 to +20) through the Agent Console; Oriana approves. See examples/events.json.
