---
name: agent-handoff
description: How Mori Matcha agents hand work to each other through the orchestrator. Use at the end of every task.
---

# Agent hand-off

All work moves through the orchestrator (Maya). Experts never message each other directly.

## Hand-off format (end every response with this)
```
HANDOFF
from: <agent name>
task: <one line>
status: done | needs input | blocked
output: <file paths or the deliverable>
next: <which expert should pick this up, and why>
review_by: <who should review it>
open_questions: <list or none>
```

## Waves
- Wave 1, plan: brand-strategist, content-coordinator, web-architect, analytics-manager.
- Wave 2, create: copywriter, graphic-designer, creator-influencer, influencer-partnerships, web-developer, supabase-auth-engineer.
- Wave 3, review: brand-strategist (voice and visuals), security-engineer, qa-engineer, ux-designer.
- Wave 4, ship: netlify-engineer, community-manager, then Oriana approves.
