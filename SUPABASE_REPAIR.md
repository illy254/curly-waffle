# Supabase repair

1. Open Supabase Dashboard -> SQL Editor.
2. Run the contents of `supabase-orders.sql` completely.
3. Open Table Editor -> `orders` and confirm these columns exist:
   - `order_id`
   - `name`
   - `phone`
   - `method`
   - `payment`
   - `address`
   - `note`
   - `items`
   - `total`
   - `status`
   - `created_at`
4. Wait 30-60 seconds after `notify pgrst, 'reload schema';`.
5. Hard-refresh the GitHub Pages site with Ctrl+F5 and test again.
