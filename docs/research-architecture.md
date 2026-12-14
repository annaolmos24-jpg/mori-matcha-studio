# Research: Architecture

Owner: web-architect (Atlas), with netlify-engineer (Remy) and supabase-auth-engineer (Sol). Reviewed by security-engineer (Vera). Research date: 2026-12-11.

## 1. Overview

A static PWA on Netlify. It calls the two free public APIs straight from the browser, and it uses Netlify Functions only for things that need a secret (Claude and GitHub).

```
Browser PWA (public/)                         static, cached by service worker
 ├─ Nager.Date holidays  ──────────────────▶ nagerholidays.com/api/v4 (no key, CORS)
 ├─ Supabase Auth (email, Google)  ────────▶ <project>.supabase.co   (publishable key)
 ├─ Supabase sales_days table (RLS: super_admin only) ─▶ past sales for the score
 ├─ content/events.json (static, in repo) ─▶ local events + points
 └─ /api/*  ── Netlify redirect ──▶ netlify/functions/
        ├─ agent-chat.mjs  ── verify super_admin ──▶ Claude Messages API  (ANTHROPIC_API_KEY)
        └─ approve.mjs     ── verify super_admin ──▶ GitHub Contents API  (GITHUB_TOKEN)
                                                     └─▶ commit to main ─▶ Netlify auto-deploy
```

### Where each Cart Day Score input comes from

Oriana chose past sales, local events and holidays, with no weather (see the Cart Day Score doc).

- **Holidays:** Nager.Date v4, called from the browser. It needs no key and allows cross-origin requests ("Browser ready, CORS Enabled"). It is cached offline by the service worker.
- **Local events:** `content/events.json` in the repo, served as a static file. Agents can propose edits through the Agent Console.
- **Past sales:** a Supabase table (`sales_days`) with row-level security so only `super_admin` can read it. The browser queries it with the signed-in user's session. Sales numbers never go in the repo. Sales arrive through a CSV upload (date, total_sales, orders) by a super_admin, as decided on 2026-12-14 in the Cart Day Score doc.

## 2. File layout

```
netlify.toml
package.json                 # @anthropic-ai/sdk, @supabase/supabase-js (functions only)
public/
  index.html                 # This Week
  calendar.html              # Content Calendar
  agents.html                # Agent Console (super_admin)
  how-it-works.html          # How it works + Resources
  offline.html
  manifest.webmanifest
  sw.js
  _headers                   # optional, or put headers in netlify.toml
  js/ sales.js events.js holidays.js score.js calendar.js agents.js auth.js
  css/ icons/
netlify/functions/
  agent-chat.mjs
  approve.mjs
  _lib/require-super-admin.mjs
tests/
  score.test.js  holidays.test.js  ...
```

## 3. Netlify Functions (from the docs)

- The default functions directory is **`netlify/functions/`**. A function is `name.mjs`, `name/name.mjs` or `name/index.mjs`. If a `.js` and a `.ts` file share a name, the `.js` file is deployed.
- **Modern syntax:** default-export an async handler that takes a web `Request` and a Netlify `context` and returns a web `Response`. An optional `export const config = { path: "/api/agent-chat", method: "POST" }` sets the route. Using `config.path` means we do not need the `/api/*` redirect.
- Functions run in an ephemeral runtime and auto-scale. **Deployed functions are immutable** (each deploy keeps its own version), so a rollback also rolls back function code.
- Default memory is 1024 MB. On credit-based plans, compute is billed in GB-hours.
- Local testing for a plain static site uses the **Netlify CLI** (`netlify dev`), which emulates redirects, functions and environment variables.

```js
// netlify/functions/agent-chat.mjs  (shape only)
export default async (req, context) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  // 1. verify Supabase session + super_admin  2. rate limit  3. call Claude  4. return JSON
  return Response.json({ ok: true });
};
export const config = { path: "/api/agent-chat", method: "POST" };
```

## 4. Environment variables (from the docs)

| Fact (Netlify docs) | What it means for us |
|---|---|
| Variables set in the **UI, CLI or API** are stored on Netlify and are available to Functions. | Put `ANTHROPIC_API_KEY`, `GITHUB_TOKEN` and `SUPABASE_SECRET_KEY` (if used) here. |
| **Variables in `netlify.toml` are NOT available to serverless functions**, and they live in the repo. | Never put secrets in `netlify.toml`. |
| Variables in `netlify.toml` override UI variables with the same key. | Do not declare the same key in both places. |
| Mark sensitive values **"Contains secret values"** (Secrets Controller). | Do this for both API keys. |
| **Scopes** (Builds, Functions, Runtime, Post processing) are available on **Pro and Enterprise** only. | On the free plan, secrets are visible to the build as well. This is acceptable because the build is static, but it is noted. |
| Values can differ per deploy context (Production, Deploy Previews, Branch deploys, Local development). Local development values cannot be marked secret. | Use a separate low-limit Anthropic key for local development. |
| Variables are fixed **at deploy time**. Changing one needs a new deploy. | After rotating the GitHub token, trigger a redeploy. |
| Functions read them with `process.env.NAME`. Only `URL`, `SITE_NAME` and `SITE_ID` are read-only Netlify vars at function runtime. | `process.env.ANTHROPIC_API_KEY` |
| Keys: letters, digits and underscores, starting with a letter. Values up to 5,000 chars. In Lambda-compatibility mode, total env size is 4 KB max. | We use the modern syntax, so the 4 KB limit does not apply. |
| All env changes are recorded in the team audit log. | Useful for the security review. |

Public values (`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`) are safe in the client. RLS protects the data, not secrecy of the key.

## 5. `netlify.toml` (from the file-based configuration docs)

`netlify.toml` lives at the repo root and holds build settings, functions settings, redirects, headers, deploy contexts and a `[dev]` block. Netlify publishes a JSON schema for editor validation.

```toml
[build]
  publish = "public"
  functions = "netlify/functions"

[functions]
  node_bundler = "esbuild"

[[headers]]
  for = "/*"
  [headers.values]
    Content-Security-Policy = "default-src 'self'; connect-src 'self' https://nagerholidays.com https://*.supabase.co; img-src 'self' data:; script-src 'self'; style-src 'self'; frame-ancestors 'none'; base-uri 'self'"
    X-Content-Type-Options = "nosniff"
    Referrer-Policy = "strict-origin-when-cross-origin"
    Permissions-Policy = "camera=(), microphone=(), geolocation=()"

[[headers]]
  for = "/sw.js"
  [headers.values]
    Cache-Control = "no-cache"

[[headers]]
  for = "/manifest.webmanifest"
  [headers.values]
    Content-Type = "application/manifest+json"
    Cache-Control = "no-cache"

[dev]
  publish = "public"
```

No secrets appear in this file. Claude and GitHub are called from functions, so the browser CSP does not need to allow `api.anthropic.com` or `api.github.com`. If Google sign-in is used, the CSP may need the Supabase auth redirect hosts; Sol to confirm.

## 6. Data flow for one week's plan

1. The PWA opens. The service worker serves the shell. `holidays.js` fetches Nager.Date v4 for this year and next (or uses the cache), `events.js` loads `content/events.json`, and `sales.js` reads expected and typical sales from Supabase (signed-in super_admin only; signed-out users see the score without the sales part, labelled "estimate").
2. `score.js` computes the Cart Day Score for the next Wednesdays and Sundays from sales, events and holidays (see the Cart Day Score research doc) and picks a post angle.
3. The Content Calendar reads planned posts from repo files (for example `content/calendar.json`), served as static files.
4. In the Agent Console, a super_admin chats. `agent-chat` returns proposed file changes as a diff. On **Approve**, `approve` writes them with the GitHub Contents API, then Netlify rebuilds from `main` and the calendar updates.

## 7. GitHub Contents API (write path)

- `PUT /repos/{owner}/{repo}/contents/{path}` with JSON `message` (required), `content` (Base64, required), `sha` (**required when updating an existing file**), and optional `branch` (default: the repo's default branch), `committer` and `author`.
- Returns `201` (created) or `200` (updated). Errors: `404`, **`409` conflict** (stale `sha`), `422` (validation failed, or the endpoint was spammed).
- **Do not run create/update and delete in parallel.** GitHub says concurrent requests conflict. Commit files one after another.
- Fine-grained token permission needed: **Contents: write** (plus Workflows: write only for `.github/workflows`, which we should never touch).
- `GET` contents: full support up to 1 MB. Between 1 and 100 MB only the `raw`/`object` media types work. Directory listings stop at 1,000 files.

Each approved file is a separate commit. For multi-file changes in one commit, the Git Data API (trees and commits) would be needed. That is an open question.

## Sources

- Netlify, Functions overview: https://docs.netlify.com/build/functions/overview/ (retrieved 2026-12-11)
- Netlify, Get started with functions: https://docs.netlify.com/build/functions/get-started/ (retrieved 2026-12-11)
- Netlify, Environment variables and functions: https://docs.netlify.com/build/functions/environment-variables/ (retrieved 2026-12-11)
- Netlify, Functions usage and billing: https://docs.netlify.com/build/functions/usage-and-billing/ (retrieved 2026-12-11)
- Netlify, Environment variables overview: https://docs.netlify.com/build/environment-variables/overview/ (retrieved 2026-12-11)
- Netlify, File-based configuration (netlify.toml): https://docs.netlify.com/build/configure-builds/file-based-configuration/ (retrieved 2026-12-11)
- Nager.Date API page: https://date.nager.at/Api (retrieved 2026-12-11)
- GitHub REST API, Repository contents: https://docs.github.com/en/rest/repos/contents?apiVersion=2022-11-28 (retrieved 2026-12-11)
- MDN, Progressive web apps: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps (retrieved 2026-12-11)
- Team knowledge: `knowledge/web-architect/`, `knowledge/netlify-engineer/` (read 2026-12-11)

## Open questions

1. **Netlify plan:** free or Pro? Env var **scopes** (functions-only secrets) need Pro.
2. **Function timeout:** I could not find the current synchronous function execution limit in the pages I read. A long Claude reply could approach it. Netlify-engineer should confirm the limit for our plan, and we should decide between streaming the response or keeping `max_tokens` modest.
3. **Where does the calendar live?** JSON in the repo (simple, versioned, editable by agents) or a Supabase table (live, no redeploy)? This doc assumes repo files.
4. **One commit per file, or one commit per approval?** The Contents API does one file per commit. Multi-file atomic commits need the Git Data API.
5. **Commit to `main` directly or to a branch with a PR?** Direct to `main` deploys immediately. A branch gives Oriana a second look but adds steps.
6. **Supabase hosts in the CSP:** which exact hosts does Google sign-in need?
