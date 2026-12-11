create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text,
  role text not null default 'user'
);
alter table public.profiles enable row level security;
create policy "read own profile" on public.profiles
  for select using (auth.uid() = id);
-- no update policy for role: users cannot change it
