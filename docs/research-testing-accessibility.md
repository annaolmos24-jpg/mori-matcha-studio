# Research: Testing and accessibility

Owner: qa-engineer (Hugo), with ux-designer (Wren). Research date: 2026-12-11.

The bar: every build wave passes unit tests, a real-browser check at phone size (about 390 px wide), PWA install and offline checks, the login and Approve flow, and WCAG 2.2 AA basics, before anything is deployed (CLAUDE.md rule 6).

## 1. Unit tests (Node, no browser)

Run with `node --test tests/` (built into Node, no extra dependency) or plain `assert` scripts like the team's current example.

**Cart Day Score** (`tests/score.test.js`). These vectors were computed with the team's v1 code on 2026-12-11 (see the Cart Day Score research doc):

| Input (tempMaxF, rain %, wind mph, holiday) | Expected |
|---|---|
| 82, 10, 8, no | 94 |
| 93, 60, 20, yes | 50 |
| 100, 100, 40, no | 0 (lower clamp) |
| 75, 0, 5, yes | 100 (upper clamp) |
| 90, 0, 15, no | 100 (exactly at thresholds, no penalty) |
| 91, 0, 16, no | 95 (one over each threshold) |
| 88, 40, 12, no | 76 |
| 95, 30, 18, no | 61 |

If the v2 rules are approved, add: a thunderstorm `weather_code` of 95 in the window gives a score of 20 or less; a dry cart window on a stormy afternoon is not penalized; and a missing hourly value falls back to the daily value.

**Parsing tests with saved fixtures** (no network in CI):

- Open-Meteo: a saved JSON response for Parkland. Check that dates map to Wednesdays and Sundays in `America/New_York`, that `daily_units` reflect the requested Fahrenheit and mph units (assert on the fixture's actual strings), and that an error body `{"error": true, "reason": ...}` shows a friendly message.
- Nager.Date v4: a saved `Holidays/US/2027` response. Check filtering by `nationalHoliday` or `US-FL`, and that a Monday holiday marks the Sunday before it as a long weekend.
- DST: scores for 2027-03-14 and 2027-11-07 (both Sunday cart days) use the right local hours.

**Function guard tests** (`tests/guard.test.js`), with a mocked Supabase client:

- No token → 401. Valid user with role `editor` → 403. `super_admin` → allowed.
- `approve` rejects paths outside the allowlist (`netlify.toml`, `.github/x`, `../`), oversize files and invalid Base64, all **before** any GitHub call.
- A GitHub 409 returns the "file changed" message.

## 2. Browser tests (Playwright)

The team's QA notes say to use Chrome DevTools (Application tab) and a phone viewport about 390 px wide. Automate the same checks with Playwright against `netlify dev` on localhost (MDN: installability requires HTTPS or localhost):

1. **Phone layout:** viewport 390×844. No horizontal scroll. Bottom nav visible. Cart Day Score cards readable.
2. **Offline:** load once, set `context.setOffline(true)`, reload. This Week renders from cache with a "last updated" label, and an uncached route shows `offline.html`.
3. **Manifest:** fetch `/manifest.webmanifest` and assert `name`/`short_name`, `start_url`, `display`, a 192 and a 512 icon, and that `prefer_related_applications` is not `true`.
4. **Service worker:** `navigator.serviceWorker.ready` resolves, and Cache Storage contains no `/api/*` entries.
5. **Auth gate:** signed out, `/agents.html` shows the sign-in prompt and makes **no** request to `/api/agent-chat`.
6. **Approve flow:** stub `/api/agent-chat` to return a known proposal. Check the diff renders, Approve calls `/api/approve` once, the button is disabled while pending, and success shows commit links. Run an error variant with a 409.
7. **Real APIs smoke test** (manual or nightly, not every CI run): one live Open-Meteo call and one Nager.Date v4 call, to catch upstream changes such as the v3 sunset.

Manual device checks before each deploy: iPhone Safari, Share then Add to Home Screen, the app launches standalone, and airplane mode still shows the last forecast. Also check Android Chrome install.

## 3. Accessibility (WCAG 2.2 AA)

### Color contrast for the brand palette

WCAG AA needs **4.5:1** for normal text and **3:1** for large text (team UX notes). Ratios I computed today with the WCAG relative-luminance formula:

| Foreground on background | Ratio | Normal text | Large text / UI |
|---|---|---|---|
| Hokkaido #221D5E on White | 14.94 | Pass | Pass |
| White on Hokkaido | 14.94 | Pass | Pass |
| Hokkaido on Kyoto #BCE56C | 10.36 | Pass | Pass |
| White on Osaka #4730EF / Osaka on White | 7.15 | Pass | Pass |
| Hokkaido on Tokyo #65B8EA | 6.83 | Pass | Pass |
| Osaka on Kyoto | 4.96 | Pass (barely) | Pass |
| **Tokyo on White** | **2.19** | **Fail** | **Fail** |
| **White on Tokyo** | **2.19** | **Fail** | **Fail** |
| **White on Kyoto** | **1.44** | **Fail** | **Fail** |

This matches the visual-identity rule "avoid light text on Kyoto or Tokyo". It also means **Tokyo cannot be used for text or icons on White**, only for decoration.

### Checklist

- **Target size:** WCAG 2.2 SC 2.5.8 requires targets of at least **24×24 CSS px** (or enough spacing). The team standard is stricter, 44×44 pt from Apple's HIG. Use 44.
- **Score is not color-only:** each Cart Day Score shows the number and a word ("Great", "Okay", "Rain check") as well as a color.
- **Keyboard:** everything works with Tab, Enter and Space. Focus is visible. The diff view and the Approve button can be reached in a logical order. Approve has an accessible name that says what it does ("Approve and commit 2 files").
- **Live updates:** chat replies and "Committed" results are announced through an `aria-live="polite"` region.
- **Diffs:** do not rely on red and green alone. Use `+` and `-` markers and the words "added" and "removed".
- **Text:** `<html lang="en">`, real headings (`h1` per screen), labels on every input, and alt text on mascot images (or `alt=""` if decorative).
- **Zoom and motion:** the layout works at 200% zoom and 320 px width. Respect `prefers-reduced-motion`.
- **Automated scan:** run axe-core in the Playwright suite on each screen, signed in and signed out. Manual screen reader passes with VoiceOver on iPhone.

## Sources

- MDN, Making PWAs installable: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable (retrieved 2026-12-11)
- MDN, Offline and background operation: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Offline_and_background_operation (retrieved 2026-12-11)
- Open-Meteo API docs (error format, units, timezone and DST behavior): https://open-meteo.com/en/docs (retrieved 2026-12-11)
- Nager.Date API page and README: https://date.nager.at/Api and https://github.com/nager/Nager.Date (retrieved 2026-12-11)
- GitHub REST API, Repository contents (409 conflict, serial writes): https://docs.github.com/en/rest/repos/contents?apiVersion=2022-11-28 (retrieved 2026-12-11)
- Netlify, Get started with functions (local testing with the CLI): https://docs.netlify.com/build/functions/get-started/ (retrieved 2026-12-11)
- W3C, Understanding SC 2.5.8 Target Size (Minimum): https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html (retrieved 2026-12-11)
- W3C, WCAG overview: https://www.w3.org/WAI/standards-guidelines/wcag/ (retrieved 2026-12-11)
- Team knowledge: `knowledge/qa-engineer/`, `knowledge/ux-designer/docs/ux-principles.md`, `.claude/skills/visual-identity/SKILL.md` (read 2026-12-11)

## Open questions

1. **Test tooling:** OK to add Playwright and axe-core as dev dependencies, or keep tests to plain Node `assert` scripts?
2. **CI:** run tests in GitHub Actions on every push, or only locally before Oriana approves a deploy? Actions would need a `.github/workflows` file, which agents must not edit through the console.
3. **Real devices:** which iPhone and Android devices can QA use for the manual install checks?
4. **Tokyo sky blue:** where is it used in the UI today? Any text or icon in Tokyo on White fails contrast and needs Hokkaido or Osaka instead.
5. **Accessibility target:** is WCAG 2.2 AA the agreed bar, or AA plus the stricter 44 pt targets everywhere (the current team rule)?
