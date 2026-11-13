-- Correct the owner email used by Cyvanta Academy policies.
-- Run after 202611130003_owner_admin_access.sql.
drop policy if exists "owner can read all reviews" on public.cyvanta_reviews;
create policy "owner can read all reviews" on public.cyvanta_reviews
  for select to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'siddharths0459@gmail.com');

drop policy if exists "owner can moderate reviews" on public.cyvanta_reviews;
create policy "owner can moderate reviews" on public.cyvanta_reviews
  for update to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'siddharths0459@gmail.com')
  with check (lower(coalesce(auth.jwt() ->> 'email', '')) = 'siddharths0459@gmail.com');
grant update on public.cyvanta_reviews to authenticated;

drop policy if exists "owner can update pricing" on public.cyvanta_pricing;
create policy "owner can update pricing" on public.cyvanta_pricing
  for update to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'siddharths0459@gmail.com')
  with check (lower(coalesce(auth.jwt() ->> 'email', '')) = 'siddharths0459@gmail.com');
grant update on public.cyvanta_pricing to authenticated;
