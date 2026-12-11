---
name: secure-by-design
description: Security rules for the Mori Matcha Social Studio. Use for anything touching secrets, auth, functions, or commits.
---

# Secure by design

1. Secrets (ANTHROPIC_API_KEY, GITHUB_TOKEN, Supabase secret key) live only in Netlify environment variables or Supabase. Never in the client or the repo.
2. Every Netlify Function that calls Claude or GitHub verifies the Supabase session and checks role = super_admin.
3. Rate limit agent chat per user and cap max tokens per request. Use a separate low spend limit Anthropic workspace.
4. The GitHub token is fine grained, limited to this one repo, Contents read and write only, 90 day expiry.
5. Agents propose diffs. Nothing is committed until a super_admin clicks Approve.
6. A content security policy in `public/_headers` allows only the needed hosts.
7. Deploy Previews off.
