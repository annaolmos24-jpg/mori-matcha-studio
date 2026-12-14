---
name: pwa-build
description: Team conventions for building the Mori Matcha Social Studio PWA on Netlify.
---

# PWA build conventions

## Stack
Static HTML, CSS, and vanilla JS in `public/`, serverless functions in `netlify/functions/`, Supabase for auth.

## Installable checklist
- `manifest.webmanifest` with name, short_name, start_url, display standalone, theme_color #4730EF, background_color #FFFFFF, 192 and 512 icons.
- Service worker registered over HTTPS, caching the app shell and an `offline.html` fallback.
- iPhone: apple-touch-icon and install through Safari Share then Add to Home Screen.

## Data sources
- Nager.Date v4 public holidays for the US: https://nagerholidays.com/api/v4/Holidays/US/{year} (no key). Cache 7 days.
- Local events: `content/events.json` (date, name, points -20 to +20).
- Past sales: Supabase `sales_days` table, super_admin only. Never in the repo (it is public).
- No weather API.

## Cart Day Score (0 to 100)
Start at 50 (a normal day). Sales vs typical adds -30 to +30, local events -20 to +20, a public holiday +10 (or +5 for the Sunday before a Monday holiday). Under 4 same-weekday days of sales history, skip sales and label it "estimate". Details in knowledge/web-developer/docs.

## Testing
Unit tests in `tests/`. Check a 390 px wide phone layout every build.
