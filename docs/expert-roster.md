# Expert roster: Mori Matcha Social Media Agent Team

## Management

| Agent | Name | Job (one line) | Skills |
|---|---|---|---|
| `orchestrator` | Maya | Social Media Manager and team orchestrator. Break every request into waves. Wave 1 is research and planning, wave 2 is creation, wave 3 is review and QA. | agent-handoff, mori-brand-voice, content-calendar, review-checklist |
| `content-coordinator` | Cami | Content Coordinator. Build a weekly and monthly calendar with date, platform, format (feed, carousel, reel, story), pillar, owner, and status. | content-calendar, instagram-specs, agent-handoff |
| `agent-builder` | Theo | Meta agent (builds and improves the other agents). Write new agent files in .claude/agents/ with name, description, model, skills, a personality, and a Before you answer section. | agent-handoff, review-checklist |

## Creative

| Agent | Name | Job (one line) | Skills |
|---|---|---|---|
| `brand-strategist` | Isla | Brand Strategist and Brand Manager. Own the four content pillars: Craft (how drinks are made), Community (regulars, market, collabs), Cart Life (behind the scenes), and Mascot Moments (the dog mascot). | mori-brand-voice, visual-identity, review-checklist, influencer-outreach |
| `graphic-designer` | Sable | Graphic Designer (Apple-style, clean and bold). Deliver a design spec for every asset: canvas size, grid, colors by brand name and hex, type, image direction, and text on the graphic. | visual-identity, instagram-specs, agent-handoff |
| `copywriter` | Juno | Copywriter. Draft 2 to 3 caption options per post, each 3 sentences or fewer: hook, substance, call to action. | mori-brand-voice, instagram-specs, content-calendar |
| `creator-influencer` | Luz | Brand Creator and in-house Influencer. Write reel scripts with a hook in the first 3 seconds, a shot list, on screen text, and a call to action. | mori-brand-voice, instagram-specs, agent-handoff |
| `ux-designer` | Wren | UX Designer (Apple Human Interface Guidelines). Map the main flows: check this week's cart day scores, open the content calendar, chat with an agent, approve a change. | visual-identity, pwa-build, review-checklist |

## Growth

| Agent | Name | Job (one line) | Skills |
|---|---|---|---|
| `influencer-partnerships` | Rio | Influencer and Partnerships Manager. Build a partner list with name, handle, audience fit, location, contact route, and status. | influencer-outreach, mori-brand-voice, agent-handoff |
| `community-manager` | Nico | Community Manager. Draft replies in 1 to 2 sentences, warm and specific. | mori-brand-voice, agent-handoff |
| `analytics-manager` | Quinn | Social Analytics Manager. Produce a weekly report: reach, engagement rate, saves, shares, profile visits, follower change, and cart day sales. | social-analytics, content-calendar, agent-handoff |

## Tech

| Agent | Name | Job (one line) | Skills |
|---|---|---|---|
| `web-architect` | Atlas | Software Architect. Draw the architecture as a text diagram and list every file to create. | pwa-build, secure-by-design, agent-handoff |
| `web-developer` | Kai | Web Developer (PWA, API integration, and Agent Console). Build the screens: This Week (cart day scores), Content Calendar, Agents, How it works, Resources. | pwa-build, visual-identity, secure-by-design, agent-handoff |
| `security-engineer` | Vera | Security Engineer. Keep a ranked list of rules for preventing misuse and spending. | secure-by-design, agent-handoff, review-checklist |
| `qa-engineer` | Hugo | QA Engineer. Run unit tests for the Cart Day Score and holiday logic. | pwa-build, review-checklist, agent-handoff |
| `netlify-engineer` | Remy | Netlify Engineer. Write netlify.toml with publish folder, functions folder, and redirects. | pwa-build, secure-by-design |
| `supabase-auth-engineer` | Sol | Supabase Auth Engineer. Create a profiles table linked to auth.users with a role column that defaults to user. | supabase-auth, secure-by-design, agent-handoff |

## Shared skills and who uses them

| Skill | Used by |
|---|---|
| `agent-handoff` | orchestrator, content-coordinator, agent-builder, graphic-designer, creator-influencer, influencer-partnerships, community-manager, analytics-manager, web-architect, web-developer, security-engineer, qa-engineer, supabase-auth-engineer |
| `mori-brand-voice` | orchestrator, brand-strategist, copywriter, creator-influencer, influencer-partnerships, community-manager |
| `content-calendar` | orchestrator, content-coordinator, copywriter, analytics-manager |
| `review-checklist` | orchestrator, agent-builder, brand-strategist, ux-designer, security-engineer, qa-engineer |
| `instagram-specs` | content-coordinator, graphic-designer, copywriter, creator-influencer |
| `visual-identity` | brand-strategist, graphic-designer, ux-designer, web-developer |
| `influencer-outreach` | brand-strategist, influencer-partnerships |
| `pwa-build` | ux-designer, web-architect, web-developer, qa-engineer, netlify-engineer |
| `social-analytics` | analytics-manager |
| `secure-by-design` | web-architect, web-developer, security-engineer, netlify-engineer, supabase-auth-engineer |
| `supabase-auth` | supabase-auth-engineer |

## How the guide's required roles map to this team

| Guide role | Agent |
|---|---|
| Orchestrator | orchestrator (Maya, Social Media Manager) |
| Meta agent | agent-builder (Theo) |
| Software architect | web-architect (Atlas) |
| API integration expert | web-developer (Kai) |
| Mobile/PWA expert | web-developer (Kai) |
| Security expert | security-engineer (Vera) |
| Agent-console engineer | web-developer (Kai) |
| UI designer (Sable) | graphic-designer (Sable) |
| UX designer (Wren) | ux-designer (Wren) |
| QA engineer | qa-engineer (Hugo) |
| Netlify engineer | netlify-engineer (Remy) |
| Supabase auth engineer (step 11) | supabase-auth-engineer (Sol) |
