-- Cyvanta Academy: secure premium entitlement, one-time lab trial and certificates.
-- Run in Supabase SQL Editor after reviewing the project settings.
create table if not exists public.cyvanta_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  razorpay_order_id text not null unique,
  razorpay_payment_id text unique,
  amount_paise integer not null check (amount_paise = 49900),
  currency text not null default 'INR' check (currency = 'INR'),
  status text not null default 'created' check (status in ('created','paid','failed')),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

create table if not exists public.cyvanta_entitlements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  product_code text not null default 'ACADEMY_ALL_ACCESS',
  active boolean not null default true,
  source_order_id uuid references public.cyvanta_orders(id),
  granted_at timestamptz not null default now()
);

create table if not exists public.cyvanta_lab_trials (
  user_id uuid primary key references auth.users(id) on delete cascade,
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.cyvanta_certificates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  certificate_number text not null unique,
  learner_name text not null,
  course_name text not null default 'SOC Analyst Foundations & Operations',
  lessons_completed integer not null,
  total_lessons integer not null default 130,
  average_quiz_score numeric(5,2) not null,
  issued_at timestamptz not null default now(),
  verification_code text not null unique
);

alter table public.cyvanta_orders enable row level security;
alter table public.cyvanta_entitlements enable row level security;
alter table public.cyvanta_lab_trials enable row level security;
alter table public.cyvanta_certificates enable row level security;

-- Learners may read their own records only. Writes are performed by Edge Functions.
drop policy if exists "read own orders" on public.cyvanta_orders;
create policy "read own orders" on public.cyvanta_orders for select to authenticated using (auth.uid() = user_id);
drop policy if exists "read own entitlement" on public.cyvanta_entitlements;
create policy "read own entitlement" on public.cyvanta_entitlements for select to authenticated using (auth.uid() = user_id);
drop policy if exists "read own lab trial" on public.cyvanta_lab_trials;
create policy "read own lab trial" on public.cyvanta_lab_trials for select to authenticated using (auth.uid() = user_id);
drop policy if exists "read own certificate" on public.cyvanta_certificates;
create policy "read own certificate" on public.cyvanta_certificates for select to authenticated using (auth.uid() = user_id);

create index if not exists cyvanta_orders_user_created_idx on public.cyvanta_orders(user_id, created_at desc);
create index if not exists cyvanta_certificates_verification_idx on public.cyvanta_certificates(verification_code);
