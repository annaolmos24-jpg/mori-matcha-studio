-- 001_profiles.sql
-- Mori Matcha Social Studio: profiles + roles for Supabase Auth.
-- Run once in the Supabase Dashboard > SQL Editor (or with the Supabase CLI).
-- Safe to re-run: every statement is idempotent.
--
-- What this does
--   * public.profiles, one row per auth.users row, with role 'user' or 'super_admin'.
--   * Row level security: a signed-in user can SELECT only their own row.
--   * No INSERT / UPDATE / DELETE policies, and those privileges are revoked from
--     anon and authenticated, so nobody can create a profile or change a role
--     through the API. Roles change only in the SQL Editor
--     (see supabase/manual/promote-super-admin.sql).
--   * A trigger creates the profile (role 'user') whenever someone signs up.
--   * public.is_super_admin() for later RLS policies (for example sales_days).

-- 1. Table ---------------------------------------------------------------
create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  email      text,
  role       text not null default 'user' check (role in ('user', 'super_admin')),
  created_at timestamptz not null default now()
);

comment on table public.profiles is
  'One row per auth user. role is changed only by an admin in the SQL Editor.';

-- 2. Row level security --------------------------------------------------
alter table public.profiles enable row level security;

drop policy if exists "profiles: read own row" on public.profiles;
create policy "profiles: read own row"
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

-- Belt and braces: even if someone adds a permissive policy by mistake,
-- clients have no privilege to write this table.
revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;

-- 3. Create a profile for every new auth user ----------------------------
-- security definer so it can insert past RLS and the revoked grants.
-- search_path = '' so every name below must be schema-qualified and cannot be
-- hijacked by objects in another schema.
-- The role is always 'user'. Nothing from the sign-up request (for example
-- raw_user_meta_data) is trusted here.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, role)
  values (new.id, new.email, 'user')
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Keep email in sync if a user changes it.
create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
     set email = new.email
   where id = new.id;
  return new;
end;
$$;

-- Trigger functions are not meant to be called through the API.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.handle_user_email_change() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email)
  execute function public.handle_user_email_change();

-- 4. Backfill anyone who signed up before this migration ------------------
insert into public.profiles (id, email, role)
select u.id, u.email, 'user'
from auth.users u
on conflict (id) do nothing;

-- 5. Helper for later RLS policies ---------------------------------------
-- Usage in a policy:  using ((select public.is_super_admin()))
-- security definer so it can read profiles without recursion through RLS.
-- It only ever answers for the calling user (auth.uid()), so exposing it to
-- signed-in users reveals nothing about anyone else.
create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'super_admin'
  );
$$;

revoke execute on function public.is_super_admin() from public, anon;
grant execute on function public.is_super_admin() to authenticated;
