# Final Supabase setup

1. Open Supabase Dashboard -> SQL Editor.
2. Run `supabase-orders.sql`.
3. Open Authentication -> Providers and enable Email.
4. Open Authentication -> Users -> Add user.
5. Add `queensky0001@gmail.com` as the only admin account.
6. Open the live site and click `🔒 Admin`.
7. Sign in with that email and the password you created.

Checkout submissions are inserted through the publishable/anon key. Admin reads and changes require Supabase Authentication plus Row Level Security.

Never put the Supabase service-role key in `index.html`, JavaScript, or GitHub.
