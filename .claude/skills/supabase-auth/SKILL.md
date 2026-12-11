---
name: supabase-auth
description: Supabase Auth conventions for the Social Studio: profiles, roles, and RLS.
---

# Supabase auth

- Email and password plus Google sign in.
- `profiles` table: id (uuid, references auth.users), email, role text default 'user'.
- RLS: users select only their own row. Users cannot update the role column.
- `super_admin` role required for the Agents page, agent chat, and Approve.
- Client gets SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY only.
- Promote yourself with `supabase/manual/promote-super-admin.sql`.
