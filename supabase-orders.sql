-- Run this in Supabase Dashboard -> SQL Editor.
-- This repairs existing tables and forces PostgREST to refresh the schema cache.

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_id text unique,
  name text,
  phone text,
  method text,
  payment text,
  address text,
  note text,
  items jsonb not null default '[]'::jsonb,
  total text,
  status text not null default 'Baru',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.orders add column if not exists order_id text;
alter table public.orders add column if not exists name text;
alter table public.orders add column if not exists phone text;
alter table public.orders add column if not exists method text;
alter table public.orders add column if not exists payment text;
alter table public.orders add column if not exists address text;
alter table public.orders add column if not exists note text;
alter table public.orders add column if not exists items jsonb;
alter table public.orders add column if not exists total text;
alter table public.orders add column if not exists status text;
alter table public.orders add column if not exists created_at timestamptz;
alter table public.orders add column if not exists updated_at timestamptz;

alter table public.orders alter column items set not null;
alter table public.orders alter column items set default '[]'::jsonb;
alter table public.orders alter column status set not null;
alter table public.orders alter column status set default 'Baru';
alter table public.orders alter column created_at set default now();

create unique index if not exists orders_order_id_unique on public.orders(order_id) where order_id is not null;

create or replace function public.set_order_id()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.order_id is null or btrim(new.order_id) = '' then
    new.order_id = 'RM-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  end if;
  return new;
end;
$$;

drop trigger if exists set_orders_order_id on public.orders;
create trigger set_orders_order_id before insert on public.orders
for each row execute function public.set_order_id();

create or replace function public.set_orders_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_orders_updated_at on public.orders;
create trigger set_orders_updated_at before update on public.orders
for each row execute function public.set_orders_updated_at();

alter table public.orders enable row level security;
revoke all on table public.orders from anon, authenticated;
grant usage on schema public to anon, authenticated;
grant insert on table public.orders to anon, authenticated;
grant select, update, delete on table public.orders to authenticated;

drop policy if exists "orders_public_insert" on public.orders;
create policy "orders_public_insert" on public.orders
for insert to anon, authenticated
with check (btrim(coalesce(name, '')) <> '' and jsonb_typeof(items) = 'array');

drop policy if exists "orders_admin_select" on public.orders;
create policy "orders_admin_select" on public.orders
for select to authenticated
using ((auth.jwt() ->> 'email') = 'queensky0001@gmail.com');

drop policy if exists "orders_admin_update" on public.orders;
create policy "orders_admin_update" on public.orders
for update to authenticated
using ((auth.jwt() ->> 'email') = 'queensky0001@gmail.com')
with check ((auth.jwt() ->> 'email') = 'queensky0001@gmail.com');

drop policy if exists "orders_admin_delete" on public.orders;
create policy "orders_admin_delete" on public.orders
for delete to authenticated
using ((auth.jwt() ->> 'email') = 'queensky0001@gmail.com');

-- Force PostgREST schema-cache reload.
notify pgrst, 'reload schema';
