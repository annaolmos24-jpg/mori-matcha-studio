# Agent Console setup

Owner: web-developer (Kai) and security-engineer (Vera). Built 2026-12-15. The design and threat model are in `docs/research-agent-console.md`. An independent security-engineer and qa-engineer review is still due once the keys are in.

## What it does

On `/agents.html` a super_admin picks an agent, chats, and the agent can read files in the repo. When it wants to change something it proposes full new files. The page shows a diff, and **Approve** commits all of them to `main` as one commit (then Netlify redeploys). **Discard** throws the proposal away. Nothing is written without Approve.

## Decisions (2026-12-15, Oriana)

1. **Model:** `claude-sonnet-5-5`, effort `medium`. Override with the optional `AGENT_MODEL` env var.
2. **Approve:** one commit per approval, straight to `main`. Each approval triggers a production deploy (about 15 Netlify credits).
3. **Agents may change:** `content/`, `docs/`, `knowledge/`, `.claude/agents/`. Only `.md`, `.json`, `.csv`, `.txt`. Up to 10 files and 200 KB per file. JSON must stay valid. Everything else (code, `netlify.toml`, `public/`, `.claude/skills/`, settings, `.env`) is blocked on the server.
4. **Chat history:** kept in this browser only (`localStorage`), last 20 turns sent per message.
5. **GitHub API version:** `2022-11-28`.
6. **Refusal fallback beta:** not used. A refusal shows a friendly message.

## Limits that protect spend

- Every call checks the Supabase session and `role = super_admin` before anything else (401 or 403).
- 30 messages per hour and 150 per day per user, stored in Netlify Blobs (`agent-usage` store). If the store can't be reached, chat is refused.
- `max_tokens` 16000, at most 6 tool rounds and about 45 seconds per message (Netlify's synchronous limit is 60 s).
- Set a monthly spend limit on the Anthropic workspace (step 1).

## Setup (do these in order)

1. **Anthropic key.** In the Claude Console, create a separate workspace for Mori Matcha Studio, set a low monthly spend limit, and create an API key in that workspace.
2. **GitHub token.** GitHub > Settings > Developer settings > Fine-grained tokens > Generate new token:
   - Repository access: only `annaolmos24-jpg/mori-matcha-studio`
   - Permissions: **Contents: Read and write** (Metadata read-only is added automatically). Nothing else, and no Workflows.
   - Expiration: 90 days. Put a reminder to rotate it.
3. **Netlify.** Project configuration > Environment variables > Add a variable, for all deploy contexts, and tick **Contains secret values** for both:
   - `ANTHROPIC_API_KEY`
   - `GITHUB_TOKEN`
   Paste them straight from the Console and GitHub. Never put them in a file, `netlify.toml`, or a chat.
4. **Deploy.** Netlify only reads new variables on a new deploy. If you add the keys before the Agent Console code is pushed, that push's deploy picks them up and no extra deploy is needed.
5. **Check it.** Open `/agents.html`, pick Cami, and ask something small. Then ask for a tiny change in `docs/`, review the diff, and Approve. The commit should appear on GitHub with the message `content-coordinator: <summary>`.

If something is missing the page says so: 503 "The agents aren't connected yet" means a key is not set, 429 is the message limit or the Anthropic spend limit, and 409 on Approve means the file changed after the proposal (ask the agent again).

## Files

- `netlify/functions/agent-chat.mjs` chat, tools (`list_files`, `read_file`, `propose_changes`) and proposal building
- `netlify/functions/approve.mjs` re-checks everything, then one commit with the Git Data API (no force push)
- `netlify/functions/_lib/repo-policy.mjs` what agents may read and change
- `netlify/functions/_lib/github.mjs`, `rate-limit.mjs`, `agents.mjs`
- `public/agents.html`, `public/js/agents.js`, `public/js/diff.js`, `public/css/agents.css`
- `tests/agent-console.test.mjs` (run `npm test`)
