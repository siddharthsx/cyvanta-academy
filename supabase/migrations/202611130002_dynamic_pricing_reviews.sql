-- Cyvanta Academy: admin-managed pricing and moderated learner reviews.
-- Run this AFTER 202611130001_commerce_certificates.sql in Supabase SQL Editor.

-- Allow price changes without editing the website or payment function.
alter table public.cyvanta_orders drop constraint if exists cyvanta_orders_amount_paise_check;
alter table public.cyvanta_orders add constraint cyvanta_orders_amount_paise_check
  check (amount_paise between 100 and 10000000);

create table if not exists public.cyvanta_pricing (
  id smallint primary key default 1 check (id = 1),
  regular_price_paise integer not null default 99900 check (regular_price_paise between 100 and 10000000),
  current_price_paise integer not null default 49900 check (current_price_paise between 100 and 10000000),
  updated_at timestamptz not null default now(),
  constraint cyvanta_current_price_not_above_regular check (current_price_paise <= regular_price_paise)
);
insert into public.cyvanta_pricing (id, regular_price_paise, current_price_paise)
values (1, 99900, 49900)
on conflict (id) do nothing;
alter table public.cyvanta_pricing enable row level security;
drop policy if exists "public can read current pricing" on public.cyvanta_pricing;
create policy "public can read current pricing" on public.cyvanta_pricing for select to anon, authenticated using (true);
grant select on public.cyvanta_pricing to anon, authenticated;
revoke insert, update, delete on public.cyvanta_pricing from anon, authenticated;

-- Reviews are submitted by signed-in learners and remain private until approved.
create table if not exists public.cyvanta_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 50),
  rating smallint not null check (rating between 1 and 5),
  review_text text not null check (char_length(review_text) between 10 and 600),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);
create index if not exists cyvanta_reviews_approved_created_idx
  on public.cyvanta_reviews(status, created_at desc);
alter table public.cyvanta_reviews enable row level security;
drop policy if exists "public can read approved reviews" on public.cyvanta_reviews;
create policy "public can read approved reviews" on public.cyvanta_reviews
  for select to anon, authenticated using (status = 'approved');
drop policy if exists "learners can submit own review" on public.cyvanta_reviews;
create policy "learners can submit own review" on public.cyvanta_reviews
  for insert to authenticated with check (auth.uid() = user_id and status = 'pending');
grant select on public.cyvanta_reviews to anon, authenticated;
grant insert on public.cyvanta_reviews to authenticated;
revoke update, delete on public.cyvanta_reviews from anon, authenticated;
