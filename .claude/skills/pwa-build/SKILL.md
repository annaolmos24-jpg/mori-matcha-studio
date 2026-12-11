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

## APIs (no key needed)
- Open-Meteo forecast for Parkland, FL (lat 26.31, lon -80.24), timezone America/New_York.
- Nager.Date public holidays for the US.
Cache responses for at least 1 hour.

## Cart Day Score (0 to 100)
Start at 100. Subtract for rain probability, heat above 90F, high wind. Add a small bonus for a holiday weekend. Details in knowledge/web-developer/docs.

## Testing
Unit tests in `tests/`. Check a 390 px wide phone layout every build.
