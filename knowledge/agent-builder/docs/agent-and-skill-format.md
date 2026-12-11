# Official subagent and skill file format

## Sources
- https://docs.claude.com/en/docs/claude-code/sub-agents (retrieved 2026-12-10)
- https://docs.claude.com/en/docs/claude-code/skills (retrieved 2026-12-10)

## Notes
Subagent files live in .claude/agents/ as Markdown with YAML frontmatter (name, description, optional tools and model). Skills live in .claude/skills/<name>/SKILL.md with name and description frontmatter. Keep descriptions specific so the right agent or skill gets picked.
