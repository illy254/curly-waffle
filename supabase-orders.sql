-- Supabase orders schema and RLS policies.
-- Run as the table owner / postgres in the correct Supabase project.
-- Does not remove order data. Phone is optional at checkout.

begin;

-- Keep the column available for legacy rows, but allow new orders without a phone number.
alter table public.orders alter column phone drop not null;

-- Ensure the client roles have only the required table privileges.
grant usage on schema public to anon, authenticated;
grant insert on table public.orders to anon, authenticated;
grant select, update, delete on table public.orders to authenticated;

-- Remove prior checkout policies, including the one that required a phone number.
drop policy if exists "orders_public_insert" on public.orders;
drop policy if exists "orders_public_checkout_insert" on public.orders;

create policy "orders_public_checkout_insert"
on public.orders
for insert
to anon, authenticated
with check (
  customer_name is not null
  and btrim(customer_name) <> ''
  and pickup_method is not null
  and payment_method is not null
  and items is not null
  and jsonb_typeof(items) = 'array'
  and total is not null
);

-- Admin-only access to read/change/remove orders.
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

notify pgrst, 'reload schema';
commit;
