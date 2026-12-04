-- Supabase setup for the public checkout and private admin dashboard.
-- Run this in Supabase Dashboard -> SQL Editor.

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_id text unique,
  name text not null,
  phone text,
  method text,
  payment text,
  address text,
  items jsonb not null default '[]'::jsonb,
  total text,
  status text not null default 'Baru',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.orders enable row level security;

create or replace function public.set_orders_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger set_orders_updated_at
before update on public.orders
for each row execute function public.set_orders_updated_at();

-- Public storefront: only allow inserting customer checkout rows.
drop policy if exists "orders_public_insert" on public.orders;
create policy "orders_public_insert"
on public.orders
for insert
to anon, authenticated
with check (true);

-- Admin access: authenticated Supabase users only.
-- Create an admin user in Authentication -> Users before using these controls.
drop policy if exists "orders_admin_select" on public.orders;
create policy "orders_admin_select"
on public.orders
for select
to authenticated
using (true);

drop policy if exists "orders_admin_update" on public.orders;
create policy "orders_admin_update"
on public.orders
for update
to authenticated
using (true)
with check (true);

drop policy if exists "orders_admin_delete" on public.orders;
create policy "orders_admin_delete"
on public.orders
for delete
to authenticated
using (true);

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.orders to authenticated;
grant insert on table public.orders to anon;
