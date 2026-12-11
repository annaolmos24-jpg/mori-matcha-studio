# Step 12: build prompt (paste to @agent-orchestrator)

Build the Mori Matcha Social Studio. Plan in waves and run independent experts in parallel.

Deliver:
1. The Social Studio screens as an installable PWA with an offline fallback: This Week (Cart Day Scores from Open-Meteo for Parkland, FL plus Nager.Date holidays and a suggested post angle) and Content Calendar.
2. An Agents page (Agent Console) with chat and diff based Approve to commit.
3. How it works and Resources pages.

Requirements:
- Protect the Agents page with Supabase login and the super_admin role.
- Keep ANTHROPIC_API_KEY and GITHUB_TOKEN only in Netlify.
- Use the visual-identity skill (Osaka, Kyoto, Hokkaido, Tokyo) and Apple-style layout.
- Have qa-engineer test in a real browser, including the phone layout and the Approve flow.
- Add netlify.toml, prove it runs locally, write a README with deploy steps and environment variables, and push to main.
- Report which expert did what, what ran in parallel, and where hand-offs happened.
