-- Supabase setup for public checkout and a restricted admin dashboard.
-- Run in Supabase Dashboard -> SQL Editor.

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

-- Generate a friendly order ID automatically.
create or replace function public.set_order_id()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.order_id is null or btrim(new.order_id) = '' then
    new.order_id = 'RM-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  end if;
  return new;
end;
$$;

drop trigger if exists set_orders_order_id on public.orders;
create trigger set_orders_order_id
before insert on public.orders
for each row execute function public.set_order_id();

create or replace function public.set_orders_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_orders_updated_at on public.orders;
create trigger set_orders_updated_at
before update on public.orders
for each row execute function public.set_orders_updated_at();

alter table public.orders enable row level security;

revoke all on table public.orders from anon, authenticated;
grant usage on schema public to anon, authenticated;
grant insert on table public.orders to anon, authenticated;
grant select, update, delete on table public.orders to authenticated;

drop policy if exists "orders_public_insert" on public.orders;
create policy "orders_public_insert"
on public.orders
for insert
to anon, authenticated
with check (
  btrim(coalesce(name, '')) <> ''
  and jsonb_typeof(items) = 'array'
);

drop policy if exists "orders_admin_select" on public.orders;
create policy "orders_admin_select"
on public.orders
for select
to authenticated
using ((auth.jwt() ->> 'email') = 'queensky0001@gmail.com');

drop policy if exists "orders_admin_update" on public.orders;
create policy "orders_admin_update"
on public.orders
for update
to authenticated
using ((auth.jwt() ->> 'email') = 'queensky0001@gmail.com')
with check ((auth.jwt() ->> 'email') = 'queensky0001@gmail.com');

drop policy if exists "orders_admin_delete" on public.orders;
create policy "orders_admin_delete"
 on public.orders
for delete
to authenticated
using ((auth.jwt() ->> 'email') = 'queensky0001@gmail.com');
