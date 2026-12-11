# Research: Agent Console design and security

Owner: web-developer (Kai) and ux-designer (Wren) for design. security-engineer (Vera) and supabase-auth-engineer (Sol) for security. Research date: 2026-12-11.

The Agent Console (Agents page) lets Oriana chat with the AI team, review the file changes they propose as a diff, and click **Approve** to commit them to the repo. Only a `super_admin` can use it. Nothing is committed without that click (CLAUDE.md rule 6, secure-by-design rule 5).

## 1. User flow

1. Oriana signs in (Supabase email or Google). If her profile role is not `super_admin`, the page shows "You don't have access" and makes no API calls.
2. She picks an agent (for example Cami, the content coordinator), types a request such as "Plan next week's posts using the Cart Day Scores", and sends it.
3. `POST /api/agent-chat` returns the agent's reply plus an optional **proposal**: a list of `{ path, newContent, baseSha, reason }`.
4. The page renders a side-by-side or unified **diff** per file (old content from `GET /contents`, new content from the proposal), with a plain-language summary at the top.
5. Oriana clicks **Approve** (or **Discard**). `POST /api/approve` commits each file with the GitHub Contents API. The UI shows the commit links, and Netlify redeploys.

UX notes for Wren: Approve is a primary Osaka button, Discard is secondary. Disable Approve while a request is running. Show which agent proposed what. Confirm before committing more than 3 files.

## 2. Claude Messages API (agent-chat function)

From the Messages API reference and the Anthropic SDK guidance:

- **Endpoint:** `POST https://api.anthropic.com/v1/messages`. In JS, use the official SDK `@anthropic-ai/sdk` (`new Anthropic()` reads `ANTHROPIC_API_KEY` from the environment), not hand-written `fetch`.
- **Required body:** `model`, `max_tokens`, and `messages` (an array of `{ role: "user" | "assistant", content }` turns). Optional `system` for the agent's persona and rules, which comes from `.claude/agents/<agent>.md` plus its `knowledge/` folder.
- **Response:** `id`, `content` (an array of blocks; read only blocks with `type === "text"` for chat text), `stop_reason`, and `usage` (input and output token counts).
- **Check `stop_reason` before using content.** Values include `end_turn`, `max_tokens` (truncated), `tool_use`, `pause_turn` and `refusal`. On `refusal`, show a polite "the agent couldn't help with that" message.
- **Model:** current default is `claude-opus-5-5`. On this model thinking is always adaptive, and the main cost and quality control is `output_config.effort` (default `medium`). Use `low` for quick chat, `medium` or `high` for weekly planning.
- **Get proposals as structured JSON.** Use structured outputs (`output_config.format` with a JSON schema) so the reply always has a `{ message, proposal: [...] }` shape that the function can validate. Do not parse free text for file paths.
- **Errors:** 429 `rate_limit_error` (including a monthly spend cap, `enforced_spend_limit_reached`), 529 `overloaded_error`. The SDK already retries twice, so we only show a friendly message.
- **Refusal fallback:** Anthropic recommends the server-side `fallbacks` option (beta `server-side-fallback-2026-07-01`, `fallbacks: "default"`) for Opus 5.5, so a declined request can be retried on another model automatically.

```js
// netlify/functions/agent-chat.mjs  (shape only, not final code)
import Anthropic from "@anthropic-ai/sdk";
const client = new Anthropic(); // ANTHROPIC_API_KEY from Netlify env

const msg = await client.messages.create({
  model: "claude-opus-5-5",
  max_tokens: 4000,
  output_config: { effort: "medium", format: { type: "json_schema", schema: PROPOSAL_SCHEMA } },
  system: agentSystemPrompt,          // persona + rules + knowledge, server-side only
  messages: history.slice(-20),       // cap history length
});
if (msg.stop_reason === "refusal") { /* friendly message */ }
```

## 3. GitHub Contents API (approve function)

- `PUT /repos/{owner}/{repo}/contents/{path}` with `message`, `content` (Base64), `sha` (**required to update an existing file**; use the `baseSha` the diff was built from), and `branch`.
- If someone changed the file after the diff was shown, the stale `sha` gives a **409 Conflict**. Show "This file changed since the agent proposed it. Ask again." Never overwrite blindly.
- GitHub says create/update and delete **must not run in parallel**. Commit files one at a time.
- Token: a **fine-grained personal access token** limited to `annaolmos24-jpg/mori-matcha-studio`, with **Contents: read and write** only, and an expiry (the secure-by-design skill says 90 days). Do not grant Workflows. The API requires the Workflows permission to edit `.github/workflows`, so leaving it out blocks that path at GitHub's side as well.
- Headers: `Authorization: Bearer $GITHUB_TOKEN`, `Accept: application/vnd.github+json`, `X-GitHub-Api-Version: <pinned date>`.

## 4. Security design (threats and controls)

| Threat | Control |
|---|---|
| Anyone calls `/api/agent-chat` and spends Anthropic credit | Each function verifies the Supabase access token server-side (`auth.getUser(token)`), then reads `profiles.role` and requires `super_admin`. Return 401 or 403 before any Claude call. See `knowledge/security-engineer/examples/example-function-guard.js`. |
| A user makes themselves super_admin | RLS on `profiles`: users can read their own row but **cannot update `role`**. Roles change only through the Supabase dashboard or SQL. |
| API keys leak to the browser or repo | Keys only in Netlify UI env vars marked "Contains secret values". Never in `netlify.toml` (it is in the repo, and functions cannot read it anyway). Never in a client bundle. CSP `connect-src` does not list Anthropic or GitHub. |
| Runaway spend | Per-user rate limit (for example 20 messages per hour, stored in Supabase), a `max_tokens` cap, history trimmed to the last N turns, and a **separate Anthropic workspace with a low monthly spend limit** (secure-by-design rule 3). |
| Prompt injection: repo text or user content tells the agent to change code or secrets | The agent only *proposes*. The `approve` function enforces a **server-side path allowlist** (for example `content/`, `docs/`, `knowledge/`) and a denylist (`netlify/`, `netlify.toml`, `public/_headers`, `.github/`, `.claude/`, `package*.json`, any `.env`). It also enforces max file size and a max file count per approval. A human reviews the diff. |
| A tampered proposal is sent to `/api/approve` | Re-check auth, role, allowlist, size and Base64 validity on the server. Never trust the client's checks. Commit message is set by the server, for example `content: <summary> (approved by <user id>)`. |
| Concurrent edits clobber each other | The required `sha` gives optimistic locking. Handle 409. Commits run one at a time. |
| Sensitive replies cached offline | The service worker never caches `/api/*`. Responses send `Cache-Control: no-store`. |
| Deploy Previews expose functions with real keys | Deploy Previews off (secure-by-design rule 7), or give the Deploy Preview context different, low-limit values. |
| Token theft | 90-day expiry, one repo, Contents only. Rotate, then redeploy (Netlify applies new env values only on a new deploy). Changes show in the Netlify audit log. |

## Sources

- Claude API, Create a Message: https://platform.claude.com/docs/en/api/messages/create (retrieved 2026-12-11)
- Claude API reference (Messages): https://docs.claude.com/en/api/messages (retrieved 2026-12-11; the team's knowledge file uses this URL)
- Anthropic SDK and model guidance (claude-api skill, model table cached 2026-11-03), consulted 2026-12-11
- GitHub REST API, Repository contents: https://docs.github.com/en/rest/repos/contents?apiVersion=2022-11-28 (retrieved 2026-12-11)
- Netlify, Environment variables overview: https://docs.netlify.com/build/environment-variables/overview/ (retrieved 2026-12-11)
- Netlify, Environment variables and functions: https://docs.netlify.com/build/functions/environment-variables/ (retrieved 2026-12-11)
- Netlify, Get started with functions: https://docs.netlify.com/build/functions/get-started/ (retrieved 2026-12-11)
- Team skills: `.claude/skills/secure-by-design/SKILL.md`, `.claude/skills/supabase-auth/SKILL.md`; `knowledge/security-engineer/` (read 2026-12-11)

## Open questions

1. **Model and effort:** use `claude-opus-5-5` for every agent, or a cheaper model (for example Sonnet 5.5 or Haiku 5.5) for simple chat? That is Oriana's cost call.
2. **Monthly spend limit** for the Anthropic workspace: what amount?
3. **Path allowlist:** which folders may agents change? Proposed: `content/`, `docs/`, `knowledge/`. Should `.claude/agents/` be editable by agent-builder through the console, or by hand only?
4. **Chat history storage:** keep it in the browser only (simplest, private), or save it in Supabase with RLS so it syncs across devices?
5. **Multiple super admins?** If yes, do we need an audit table of who approved which commit, beyond the commit message?
6. **GitHub API version:** the GitHub docs page is under `apiVersion=2022-11-28`, but its current examples send `X-GitHub-Api-Version: 2026-03-10`. Which version should we pin?
7. **Refusal fallback beta:** OK to enable the server-side `fallbacks` beta, or keep it simple with a friendly error?
