# Supabase auth and RLS

## Sources
- https://supabase.com/docs/guides/database/postgres/row-level-security (retrieved 2026-12-10)
- https://supabase.com/docs/guides/auth/social-login/auth-google (retrieved 2026-12-10)

## Notes
Enable RLS on profiles and add policies with auth.uid(). Google login needs an OAuth web client in Google Cloud with the Supabase callback URL as the redirect URI; client ID and secret go into Supabase.
