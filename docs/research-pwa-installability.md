# Research: PWA installability

Owner: web-developer (Kai) and netlify-engineer (Remy), reviewed by qa-engineer (Hugo). Research date: 2026-12-11.

Goal: Oriana can install the Mori Matcha Social Studio on her iPhone and laptop like an app, and the This Week screen still opens without a connection.

## 1. What a browser needs before it offers "Install"

From MDN, *Making PWAs installable*:

### Web app manifest

- A JSON manifest linked from **every page**: `<link rel="manifest" href="/manifest.webmanifest">`.
- **Chromium browsers** (Chrome, Edge, Samsung Internet) require these members:
  - `name` or `short_name`
  - `icons` with a **192px and a 512px** icon
  - `start_url`
  - `display` and/or `display_override`
  - `prefer_related_applications` must be `false` or absent
- If you add `description` and `screenshots`, Android shows them in a richer install prompt.

### Secure origin

- The app must be served over **`https`**, or from `localhost` / `127.0.0.1` for development. `file://` does **not** count, even though it is a "secure context" for other APIs. Netlify serves HTTPS by default, so production is covered. Local testing must use `netlify dev` or another localhost server.

### Service worker

- MDN notes a service worker is **not** an installability requirement, but it is what gives a PWA its offline experience. The project needs an offline fallback (build prompt, pwa-build skill), so we ship one.

## 2. Our manifest (matches the pwa-build and visual-identity skills)

```json
{
  "name": "Mori Matcha Social Studio",
  "short_name": "Mori Studio",
  "description": "Plan the week's Instagram posts from the Cart Day Score.",
  "start_url": "/?source=pwa",
  "scope": "/",
  "display": "standalone",
  "theme_color": "#4730EF",
  "background_color": "#FFFFFF",
  "icons": [
    { "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png" },
    { "src": "/icons/icon-512-maskable.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ],
  "screenshots": [
    { "src": "/screens/this-week.png", "sizes": "1170x2532", "type": "image/png", "form_factor": "narrow" }
  ]
}
```

Theme color Osaka `#4730EF` and background White come from the visual-identity skill.

## 3. Install on each platform (what Oriana will see)

From MDN's browser support section:

| Platform | How it installs |
|---|---|
| **iPhone, iOS 16.4+** | Share menu, then **Add to Home Screen**. Works from Safari, Chrome, Edge, Firefox and Orion. On iOS 16.3 and earlier, only Safari can do it. |
| iPhone | **No `beforeinstallprompt`**, so our custom "Install" button cannot appear. Show a short "Tap Share, then Add to Home Screen" hint instead. |
| Android | Chrome on devices with Google Mobile Services, and Samsung Internet, install a real WebAPK (it appears in the app launcher and settings). Other browsers make a browser-badged shortcut. |
| Desktop Chrome/Edge | Install icon in the address bar. Chromium installs any PWA with a manifest. |
| Desktop Safari (macOS Sonoma+) | File, then **Add to Dock**, for any site. |
| Desktop Firefox | Does **not** install PWAs from a manifest. |

Chrome, Edge and desktop Safari can also "install any website as an app" even without a manifest. The manifest is what makes the browser actively promote installation and lets us customize it.

**Custom install button (Chromium only):** listen for `beforeinstallprompt` on `window`, call `preventDefault()`, store the event, show our own button, then call `event.prompt()` when the button is tapped.

**iPhone extras** (from the pwa-build skill, not MDN): add `<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">` (180×180) so the home-screen icon is not a screenshot.

## 4. Offline support

From MDN, *Offline and background operation*: the service worker runs separately from the page and can cache responses and answer requests while offline. Plan:

- **Install event:** pre-cache the app shell: `/`, `/index.html`, `/calendar.html`, `/how-it-works.html`, `/offline.html`, CSS, JS, icons.
- **Navigation requests:** network first, then cached page, then `/offline.html`.
- **Nager.Date responses and `content/events.json`:** stale-while-revalidate. Show the cached scores with a clear "Last updated 7:42am" label. Cache holidays for 7 days (Cart Day Score research doc).
- **Sales from Supabase:** do not put them in the shared Cache Storage. If offline viewing of sales-based scores is wanted, keep only the computed scores, not raw sales numbers.
- **Never cache** `/api/*` (the Agent Console functions) or Supabase auth calls. Those responses are private and must not be served from a shared cache.
- **Versioned cache names** (`mori-shell-v3`), and delete old caches in `activate`, so a deploy does not leave stale files.
- Background Sync and Periodic Background Sync exist but are not needed for v1 and have limited browser support.

Netlify should send `Cache-Control: no-cache` for `/sw.js` and `/manifest.webmanifest` so updates are picked up (see the architecture doc for the `netlify.toml` block).

## 5. Install checklist for QA

- [ ] Served over HTTPS (production) or `localhost` (dev).
- [ ] Every HTML page has `<link rel="manifest">`.
- [ ] Manifest has name/short_name, start_url, display, 192 and 512 icons, and no `prefer_related_applications: true`.
- [ ] Chrome DevTools > Application > Manifest shows no installability errors.
- [ ] Service worker registered and activated. Turning on "Offline" in DevTools still loads This Week with cached data, and an uncached page shows `offline.html`.
- [ ] iPhone: Share, then Add to Home Screen, then opens standalone with the right icon and title.
- [ ] `/api/*` responses are not in Cache Storage.

## Sources

- MDN, Making PWAs installable: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable (retrieved 2026-12-11; page last modified 2026-10-06)
- MDN, Offline and background operation: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Offline_and_background_operation (retrieved 2026-12-11)
- MDN, Progressive web apps overview: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps (retrieved 2026-12-11)
- Team skill: `.claude/skills/pwa-build/SKILL.md`, `.claude/skills/visual-identity/SKILL.md` (read 2026-12-11)

## Open questions

1. **Logo assets:** do we have the Mori Matcha wordmark or mascot as square PNG/SVG at 512px for the icons, plus a version with safe padding for the maskable icon?
2. **App name on the home screen:** "Mori Studio", "Mori Matcha", or something else? iOS shortens long names.
3. **Should the Agents page work offline at all?** The recommendation is no. It needs live auth and the API, so offline it should show "Connect to chat with the team".
4. **Which iPhone and iOS version** will QA test on? Behavior before iOS 16.4 is different.
5. **Store listing:** MDN mentions PWABuilder for app stores. Is that in scope, or home-screen install only?
