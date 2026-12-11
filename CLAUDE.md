# Mori Matcha Agent Team

This repo is Oriana's AI social media team for **Mori Matcha**, a mobile coffee and matcha cart in Parkland, South Florida, plus the **Mori Matcha Social Studio** app the team builds and runs.

## The team (17 agents in .claude/agents/)
- **Management:** orchestrator (Maya, Social Media Manager), content-coordinator (Cami), agent-builder (Theo)
- **Creative:** brand-strategist (Isla), graphic-designer (Sable), copywriter (Juno), creator-influencer (Luz), ux-designer (Wren)
- **Growth:** influencer-partnerships (Rio), community-manager (Nico), analytics-manager (Quinn)
- **Tech:** web-architect (Atlas), web-developer (Kai), security-engineer (Vera), qa-engineer (Hugo), netlify-engineer (Remy), supabase-auth-engineer (Sol)

Full details: docs/expert-roster.md and docs/agent-brains.md.

## How we work
1. Talk to the **orchestrator** for anything that needs more than one expert.
2. The orchestrator plans in **waves** and runs independent experts **in parallel**.
3. Experts never talk to each other directly. They **hand work to each other through the orchestrator** using the agent-handoff skill.
4. Every deliverable gets a reviewer. Brand-strategist reviews public content, security-engineer and qa-engineer review code.
5. Every agent reads its `knowledge/<agent>/` folder before answering and prefers it over memory.
6. Nothing is posted, sent, or deployed without Oriana's approval.

## Shared skills (.claude/skills/)
agent-handoff, mori-brand-voice, visual-identity, instagram-specs, content-calendar, influencer-outreach, social-analytics, pwa-build, secure-by-design, review-checklist, supabase-auth
