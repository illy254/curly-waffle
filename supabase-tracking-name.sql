-- Run in Supabase SQL Editor as the project owner/postgres.
-- Public tracking uses the exact order ID as a lookup token and returns the TikTok name,
-- status, checklist, pickup method, date, and total; it does not expose phone/address/notes.

create or replace function public.track_order(p_order_id text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', o.id::text,
    'customer_name', o.customer_name,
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
