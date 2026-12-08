-- Supabase orders schema and RLS policies.
-- Run as the table owner / postgres in the correct Supabase project.
-- Existing rows are preserved. Phone is optional for new checkouts.

begin;

alter table public.orders alter column phone drop not null;
alter table public.orders enable row level security;

grant usage on schema public to anon, authenticated;
grant insert on table public.orders to anon, authenticated;
grant select, update, delete on table public.orders to authenticated;

drop policy if exists "orders_public_insert" on public.orders;
drop policy if exists "orders_public_checkout_insert" on public.orders;
create policy "orders_public_checkout_insert"
on public.orders for insert to anon, authenticated
with check (
  customer_name is not null
  and btrim(customer_name) <> ''
  and pickup_method is not null
  and payment_method is not null
  and items is not null
  and jsonb_typeof(items) = 'array'
  and total is not null
);

drop policy if exists "orders_admin_select" on public.orders;
create policy "orders_admin_select"
on public.orders for select to authenticated
using ((auth.jwt() ->> 'email') = 'queensky0001@gmail.com');

drop policy if exists "orders_admin_update" on public.orders;
create policy "orders_admin_update"
on public.orders for update to authenticated
using ((auth.jwt() ->> 'email') = 'queensky0001@gmail.com')
with check ((auth.jwt() ->> 'email') = 'queensky0001@gmail.com');

drop policy if exists "orders_admin_delete" on public.orders;
create policy "orders_admin_delete"
on public.orders for delete to authenticated
using ((auth.jwt() ->> 'email') = 'queensky0001@gmail.com');

-- Archive deleted order snapshots. The trigger runs within the delete transaction.
create table if not exists public.deleted_orders_history (
  archive_id bigint generated always as identity primary key,
  order_id text not null,
  deleted_at timestamptz not null default now(),
  order_data jsonb not null
);
alter table public.deleted_orders_history enable row level security;
grant select on public.deleted_orders_history to authenticated;
drop policy if exists "deleted_orders_history_admin_read" on public.deleted_orders_history;
create policy "deleted_orders_history_admin_read"
on public.deleted_orders_history for select to authenticated
using ((auth.jwt() ->> 'email') = 'queensky0001@gmail.com');

create or replace function public.archive_deleted_order()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.deleted_orders_history (order_id, order_data)
  values (old.id::text, to_jsonb(old));
  return old;
end;
$$;
revoke all on function public.archive_deleted_order() from public, anon, authenticated;
drop trigger if exists archive_order_before_delete on public.orders;
create trigger archive_order_before_delete
before delete on public.orders
for each row execute function public.archive_deleted_order();

-- Public lookup is restricted to a supplied exact ID and returns only customer-safe fields.
create or replace function public.track_order(p_order_id text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', o.id::text,
    'status', o.status,
    'created_at', o.created_at,
    'items', o.items,
    'total', o.total,
    'pickup_method', o.pickup_method
  )
  from public.orders as o
  where o.id::text = btrim(p_order_id)
    and length(btrim(p_order_id)) between 6 and 80
  limit 1;
$$;
revoke all on function public.track_order(text) from public;
grant execute on function public.track_order(text) to anon, authenticated;

notify pgrst, 'reload schema';
commit;
