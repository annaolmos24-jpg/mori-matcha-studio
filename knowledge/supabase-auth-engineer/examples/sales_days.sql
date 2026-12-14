-- Private cart day sales for the Cart Day Score. Only super_admin can read or write.
create table public.sales_days (
  date date primary key,
  weekday text not null check (weekday in ('Wed', 'Sun')),
  total_sales numeric(10,2) not null check (total_sales >= 0),
  orders integer not null default 0 check (orders >= 0),
  special boolean not null default false  -- event or holiday day, left out of "expected"
);
alter table public.sales_days enable row level security;
create policy "super_admin reads sales" on public.sales_days
  for select using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'super_admin'));
create policy "super_admin writes sales" on public.sales_days
  for all using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'super_admin'))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'super_admin'));
