# Final Supabase setup

1. Open Supabase Dashboard -> SQL Editor.
2. Run `supabase-orders.sql`.
3. Run `supabase-storefront-features.sql` to enable shared menus, discount codes, and order photo proofs. It creates new tables and a Storage bucket; it does not modify existing orders.
4. Open Authentication -> Providers and enable Email.
5. Open Authentication -> Users -> Add user.
6. Add `queensky0001@gmail.com` as the only admin account.
7. Open the live site and click `🔒 Admin`.
8. Sign in with that email and the password you created.

Checkout submissions are inserted through the publishable/anon key. Admin reads and changes require Supabase Authentication plus Row Level Security.

The `order-proofs` bucket is public so customers can view a proof after tracking a completed order. Its unguessable object path is returned only by the tracking RPC for that order ID and only after the order is marked `Selesai`.

On the first admin login on each device, any existing local menu additions and discount codes are merged into Supabase; locally stored photos for completed Supabase orders are uploaded when the admin opens `Bukti Foto`.

Never put the Supabase service-role key in `index.html`, JavaScript, or GitHub.
