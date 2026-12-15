# Mori Matcha Social Studio

An AI social media team for my coffee and matcha cart, built with the Beach Day agent-team method (ISM6427 final project), plus the Studio app the team runs on: https://mori-matcha-studio.netlify.app

## What's inside
- `.claude/agents/`: 17 agents, each with a name, personality, model, skills, and a Before you answer section
- `.claude/skills/`: 11 shared team skills
- `knowledge/<agent>/docs` and `examples`: reference notes with sources and small tested examples
- `docs/`: idea, expert roster, agent brains, research, auth setup, build prompt
- `CLAUDE.md`: how the team coordinates
- `public/`: the Studio app (static PWA) and the café home page
- `netlify/functions/`: the server side of the Agent Console

## The Studio app

| Page | What it does | Who can open it |
|---|---|---|
| `/studio.html` This Week | Upcoming cart days (Wed 8 to 12, Sun 8 to 10) with a Cart Day Score, the reasons behind it and a post idea, plus upcoming US holidays from Nager.Date | Anyone with the link |
| `/calendar.html` Content Calendar | Planned posts by week, with cart days, events and holidays as anchors | Anyone with the link |
| `/agents.html` Agent Console | All 17 agents (name, model, personality, knowledge). Chat with any of them; proposed file changes show as a diff and are committed to GitHub only when you click Approve | super_admin only |
| `/how-it-works.html`, `/resources.html` | Explainer and links (in the footer) | Anyone |
| `/offline.html` | Shown offline for pages that are not saved yet | Anyone |

It installs as an app (manifest + service worker). This Week and the calendar open offline from the last visit. On iPhone: Safari, Share, Add to Home Screen.

### Cart Day Score
Starts at 50. Local events in `public/content/events.json` add -20 to +20 (Farmers' Market +15). A US public holiday (national or Florida) adds 10; a Sunday before a Monday holiday adds 5. Past sales (-30 to +30) switch on later from the Supabase `sales_days` table; until then every score is labelled "estimate". Details: `docs/research-cart-day-score.md`.

### Content files
- `public/content/events.json`: `[{ "date": "YYYY-MM-DD", "name": "...", "points": -20..20 }]`
- `public/content/calendar.json`: `[{ date, platform, format, pillar, topic, owner, status, link }]`
- Never put sales numbers, emails or keys in the repo. It is public.

### Agent Console: what agents may change
Approve only commits to `public/content/` (.json, .md), `docs/`, `knowledge/` and `README.md`, at most 5 files of 100 KB each, checked again on the server. Code, `netlify/`, `netlify.toml`, `public/_headers`, `public/js/`, `supabase/`, `.github/`, `.claude/`, `package*.json`, `.env*` and `*.csv` are always blocked. Each approved file is its own commit on `main`, made one at a time; a file changed since the agent proposed it is refused (409), never overwritten.

## Environment variables (Netlify)

Set these in **Netlify > Site configuration > Environment variables**, for the Production context. Never put them in `netlify.toml` (it is public, and functions cannot read it) or in any file in the repo.

| Variable | What it is | Secret? |
|---|---|---|
| `SUPABASE_URL` | `https://<project-ref>.supabase.co` | No (already set) |
| `SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` | No (already set) |
| `ANTHROPIC_API_KEY` | Claude API key for agent chat. Use a separate Anthropic workspace with a low monthly spend limit. | **Yes**: tick "Contains secret values" |
| `GITHUB_TOKEN` | Fine-grained personal access token: only `annaolmos24-jpg/mori-matcha-studio`, **Contents: Read and write** only (no Workflows), 90-day expiry | **Yes**: tick "Contains secret values" |

Netlify applies new values only on a new deploy: after adding or rotating a key, go to **Deploys > Trigger deploy > Deploy site**.

Without `ANTHROPIC_API_KEY` the chat answers 503 "not set up yet". Without `GITHUB_TOKEN` agents can still chat, but proposals cannot be diffed or approved.

## Deploy
Pushing to `main` deploys production. The build runs `node scripts/build-agents-manifest.mjs`, which bundles the agent list (from `.claude/agents`, `docs/agent-brains.md`, skills and knowledge) into the functions. Turn **Deploy Previews off** (Site configuration > Build & deploy > Branches and deploy contexts) so the secret keys are never used by preview builds.

## Develop and test
```sh
npm ci
npm test                 # unit tests: score, holidays, diff, path policy, functions (all APIs mocked)
npm run test:browser     # Playwright + Chromium: phone layout, offline, gate, chat, diff, Approve (mocked GitHub)
npm run build:agents     # after editing .claude/agents, docs/agent-brains.md or knowledge/
npx netlify dev          # local site + functions on http://localhost:8888
```
The browser suite needs Playwright with Chromium installed. The committed agent manifest must match the repo; `npm test` fails if it does not (run `npm run build:agents`).

## Setup docs
- Sign-in and roles: `docs/supabase-auth-setup.md`
- Architecture and security: `docs/research-architecture.md`, `docs/research-agent-console.md`
