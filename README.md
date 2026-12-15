# Mori Matcha Social Studio

An AI social media team for my coffee and matcha cart, built with the Beach Day agent-team method (ISM6427 final project).

## What's inside
- `.claude/agents/`: 17 agents, each with a name, personality, model, skills, and a Before you answer section
- `.claude/skills/`: 11 shared team skills
- `knowledge/<agent>/docs` and `examples`: reference notes with sources and small tested examples
- `docs/`: idea, expert roster, agent brains, step 10 interview prompts, step 12 build prompt
- `CLAUDE.md`: how the team coordinates

## Next steps
1. Push this repo to GitHub and open it in claude.ai/code (Opus, Medium effort).
2. Run the step 5 research prompt so Claude adds research files to `docs/`.
3. Start a new session and run `docs/step10-interview-prompts.md`.
4. Add Supabase login (step 11), then paste `docs/build-prompt.md` to the orchestrator.
5. Deploy on Netlify with SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY (public) and ANTHROPIC_API_KEY, GITHUB_TOKEN (secret). Agent Console setup: docs/agent-console-setup.md.
