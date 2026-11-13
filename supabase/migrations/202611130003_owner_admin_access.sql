-- Cyvanta Academy owner access and owner-only management permissions.
-- The owner must first register/sign in using siddharths0459@gmail.com.
-- Policies validate the signed-in JWT email; never trust a client-side role flag.

-- Owner can read all review submissions and moderate their status.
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

-- Owner can update current/regular pricing from Supabase Table Editor while
-- ordinary visitors retain read-only access.
drop policy if exists "owner can update pricing" on public.cyvanta_pricing;
create policy "owner can update pricing" on public.cyvanta_pricing
  for update to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) = 'siddharths0459@gmail.com')
  with check (lower(coalesce(auth.jwt() ->> 'email', '')) = 'siddharths0459@gmail.com');
grant update on public.cyvanta_pricing to authenticated;
