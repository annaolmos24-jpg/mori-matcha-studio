# Open-Meteo, Nager.Date, and Cart Day Score

## Sources
- https://open-meteo.com/en/docs (retrieved 2026-12-10)
- https://date.nager.at/Api (retrieved 2026-12-10)
- https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps (retrieved 2026-12-10)

## Notes
Open-Meteo: GET https://api.open-meteo.com/v1/forecast?latitude=26.31&longitude=-80.24&daily=temperature_2m_max,precipitation_probability_max,wind_speed_10m_max,uv_index_max&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=America/New_York. Nager.Date: GET https://date.nager.at/api/v3/PublicHolidays/2027/US. Cart Day Score: start 100, minus 0.6 x rain %, minus 3 per degree over 90F, minus 2 per mph over 15, plus 5 on a holiday weekend, clamp 0 to 100.
