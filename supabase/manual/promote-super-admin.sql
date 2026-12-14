-- promote-super-admin.sql
-- Run by hand in Supabase Dashboard > SQL Editor. Never from the app.
--
-- Before you run it:
--   1. Sign up in the Studio (email or Google) and confirm your email.
--   2. Replace you@example.com below with that sign-in email (both places).
--   3. Do not commit your real email back into this file. The repo is public.
--
-- The SQL Editor runs as an admin role, so it can change roles even though
-- the app's users cannot.

-- Promote
update public.profiles p
   set role = 'super_admin'
  from auth.users u
 where u.id = p.id
   and lower(u.email) = lower('you@example.com');

-- Verify: expect exactly one row with role = super_admin.
-- No rows? The account does not exist yet or the email is misspelled.
select p.id, u.email, p.role, p.created_at
  from public.profiles p
  join auth.users u on u.id = p.id
 where lower(u.email) = lower('you@example.com');

-- Demote (uncomment to take super_admin away again)
-- update public.profiles p
--    set role = 'user'
--   from auth.users u
--  where u.id = p.id
--    and lower(u.email) = lower('you@example.com');

-- See every super_admin
-- select p.id, u.email, p.role from public.profiles p
--   join auth.users u on u.id = p.id
--  where p.role = 'super_admin';
