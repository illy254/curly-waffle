-- Shared storefront settings and completed-order photo proofs.
-- This migration does not insert, update, or delete rows in public.orders.

begin;

create table if not exists public.storefront_config (
  id text primary key check (id = 'main'),
  config jsonb not null default
    '{"menu":{"add":[],"hide":{},"min":{},"disc":{}},"vouchers":[]}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.storefront_config enable row level security;
revoke all on public.storefront_config from anon, authenticated, public;
grant select, insert, update on public.storefront_config to authenticated;

drop policy if exists storefront_config_public_read on public.storefront_config;
drop policy if exists storefront_config_admin_select on public.storefront_config;
create policy storefront_config_admin_select
  on public.storefront_config for select
  to authenticated
  using ((auth.jwt() ->> 'email') = 'queensky0001@gmail.com');

drop policy if exists storefront_config_admin_insert on public.storefront_config;
create policy storefront_config_admin_insert
  on public.storefront_config for insert
  to authenticated
  with check ((auth.jwt() ->> 'email') = 'queensky0001@gmail.com');

drop policy if exists storefront_config_admin_update on public.storefront_config;
create policy storefront_config_admin_update
  on public.storefront_config for update
  to authenticated
  using ((auth.jwt() ->> 'email') = 'queensky0001@gmail.com')
  with check ((auth.jwt() ->> 'email') = 'queensky0001@gmail.com');

create or replace function public.get_storefront_config()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'menu', jsonb_build_object(
      'add', coalesce((
        select jsonb_agg(item.value)
        from jsonb_array_elements(coalesce(config->'menu'->'add', '[]'::jsonb)) as item(value)
        where coalesce(config->'menu'->'hide'->>(item.value->>'id'), '0') not in ('1', 'true')
      ), '[]'::jsonb),
      'hide', coalesce(config->'menu'->'hide', '{}'::jsonb),
      'min', coalesce(config->'menu'->'min', '{}'::jsonb),
      'disc', coalesce(config->'menu'->'disc', '{}'::jsonb)
    ),
    'vouchers', coalesce(config->'vouchers', '[]'::jsonb)
  )
  from public.storefront_config
  where id = 'main';
$$;

revoke all on function public.get_storefront_config() from public;
grant execute on function public.get_storefront_config() to anon, authenticated;

create table if not exists public.order_proofs (
  order_id text primary key,
  object_path text not null,
  updated_at timestamptz not null default now()
);

alter table public.order_proofs enable row level security;
revoke all on public.order_proofs from anon, authenticated, public;
grant select, insert, update, delete on public.order_proofs to authenticated;

drop policy if exists order_proofs_admin_all on public.order_proofs;
create policy order_proofs_admin_all
  on public.order_proofs for all
  to authenticated
  using ((auth.jwt() ->> 'email') = 'queensky0001@gmail.com')
  with check ((auth.jwt() ->> 'email') = 'queensky0001@gmail.com');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('order-proofs', 'order-proofs', true, 3145728, array['image/jpeg'])
on conflict (id) do nothing;

drop policy if exists order_proofs_storage_admin_select on storage.objects;
create policy order_proofs_storage_admin_select
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'order-proofs'
    and (auth.jwt() ->> 'email') = 'queensky0001@gmail.com'
  );

drop policy if exists order_proofs_storage_admin_insert on storage.objects;
create policy order_proofs_storage_admin_insert
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'order-proofs'
    and (auth.jwt() ->> 'email') = 'queensky0001@gmail.com'
  );

drop policy if exists order_proofs_storage_admin_update on storage.objects;
create policy order_proofs_storage_admin_update
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'order-proofs'
    and (auth.jwt() ->> 'email') = 'queensky0001@gmail.com'
  )
  with check (
    bucket_id = 'order-proofs'
    and (auth.jwt() ->> 'email') = 'queensky0001@gmail.com'
  );

drop policy if exists order_proofs_storage_admin_delete on storage.objects;
create policy order_proofs_storage_admin_delete
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'order-proofs'
    and (auth.jwt() ->> 'email') = 'queensky0001@gmail.com'
  );

create or replace function public.get_order_proof_path(p_order_id text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select proof.object_path
  from public.order_proofs as proof
  join public.orders as order_row
    on order_row.id::text = proof.order_id
  where order_row.id::text = p_order_id
    and order_row.status = 'Selesai'
    and length(p_order_id) between 1 and 80
  limit 1;
$$;

revoke all on function public.get_order_proof_path(text) from public;
grant execute on function public.get_order_proof_path(text) to anon, authenticated;

notify pgrst, 'reload schema';
commit;
