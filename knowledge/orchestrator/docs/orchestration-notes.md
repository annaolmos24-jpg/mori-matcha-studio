# How Claude Code runs subagents

## Sources
- https://docs.claude.com/en/docs/claude-code/sub-agents (retrieved 2026-12-10)

## Notes
Subagents run with their own context window and system prompt. The main session delegates by matching the task to each agent's description, so descriptions must be specific. Agents created mid session may not load until a new session starts. Address an agent directly with @agent-<name>.
