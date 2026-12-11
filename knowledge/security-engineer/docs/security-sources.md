# Secrets and access sources

## Sources
- https://docs.netlify.com/environment-variables/overview/ (retrieved 2026-12-10)
- https://supabase.com/docs/guides/database/postgres/row-level-security (retrieved 2026-12-10)
- https://docs.github.com/en/rest/repos/contents (retrieved 2026-12-10)

## Notes
Mark sensitive Netlify env vars as secret. Supabase RLS policies control row access per user. Use fine grained GitHub tokens scoped to one repo with minimum permissions and an expiry.
