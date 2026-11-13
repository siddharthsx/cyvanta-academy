-- Cyvanta Academy: idempotent Razorpay webhook event ledger.
-- Run once in Supabase SQL Editor before deploying razorpay-webhook.

create table if not exists public.cyvanta_razorpay_webhook_events (
  event_id text primary key,
  event_type text not null,
  payment_id text,
  razorpay_order_id text,
  status text not null default 'received'
    check (status in ('received', 'processed', 'ignored')),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  last_error text,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);

create index if not exists cyvanta_razorpay_webhook_order_idx
  on public.cyvanta_razorpay_webhook_events (razorpay_order_id, received_at desc);

alter table public.cyvanta_razorpay_webhook_events enable row level security;
revoke all on public.cyvanta_razorpay_webhook_events from anon, authenticated;
grant all on public.cyvanta_razorpay_webhook_events to service_role;
