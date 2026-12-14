# Project idea

**One sentence:** Mori Matcha Social Studio is an installable app where an AI social media team plans the week's Instagram content for my coffee and matcha cart, using a 0 to 100 Cart Day Score from past sales, local events, and US holidays to decide what to post and when.

## Data sources
- **Past sales** imported from a CSV into Supabase (private, super admin only).
- **Local events** such as Farmers' Market Sundays, kept in the content calendar.
- **Nager.Date** v4 for US public holidays (free, no key).

No weather data (decided 2026-12-14).
- **Claude API** for agent chat on the Agents page (key stays in Netlify).

## Screens
1. This Week: next cart days with Cart Day Score and a suggested post angle (Big day, Good day, Normal day, Slow day, holiday special).
2. Content Calendar: the coordinator's plan with status.
3. Agents: chat with the team, review diffs, Approve to commit (super admin only).
4. How it works and Resources.
