-- Cyvanta Academy: Razorpay refund ledger and full-refund access revocation.
-- This migration has already been applied in Supabase SQL Editor.
-- Keep this file in source control to document the production schema.

alter table public.cyvanta_orders
  add column if not exists refunded_amount_paise integer not null default 0
    check (refunded_amount_paise >= 0),
  add column if not exists refund_status text not null default 'none'
    check (refund_status in ('none', 'partial', 'refunded'));

create table if not exists public.cyvanta_refunds (
  refund_id text primary key,
  order_id uuid not null references public.cyvanta_orders(id),
  user_id uuid not null references auth.users(id),
  razorpay_payment_id text not null,
  amount_paise integer not null check (amount_paise > 0),
  status text not null default 'processed'
    check (status in ('processed')),
  created_at timestamptz not null default now()
);

create index if not exists cyvanta_refunds_order_idx
  on public.cyvanta_refunds(order_id, created_at desc);

alter table public.cyvanta_refunds enable row level security;
revoke all on public.cyvanta_refunds from anon, authenticated;
grant all on public.cyvanta_refunds to service_role;

create or replace function public.cyvanta_finalize_refund(
  p_order_id uuid,
  p_user_id uuid,
  p_refund_id text,
  p_payment_id text,
  p_refund_amount_paise integer,
  p_total_refunded_paise integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.cyvanta_orders%rowtype;
  v_inserted integer := 0;
  v_full_refund boolean := false;
  v_access_revoked boolean := false;
  v_cumulative_refund integer;
begin
  if p_order_id is null
     or p_user_id is null
     or p_refund_id is null
     or length(p_refund_id) < 6
     or p_payment_id is null
     or length(p_payment_id) < 6
     or p_refund_amount_paise is null
     or p_refund_amount_paise <= 0
     or p_total_refunded_paise is null
     or p_total_refunded_paise < p_refund_amount_paise then
    raise exception 'Invalid refund finalization arguments';
  end if;

  select *
    into v_order
    from public.cyvanta_orders
   where id = p_order_id
   for update;

  if not found
     or v_order.user_id <> p_user_id
     or v_order.razorpay_payment_id <> p_payment_id then
    raise exception 'Refund does not match a paid Cyvanta order';
  end if;

  if p_total_refunded_paise > v_order.amount_paise then
    raise exception 'Refund total exceeds original order amount';
  end if;

  insert into public.cyvanta_refunds (
    refund_id, order_id, user_id, razorpay_payment_id, amount_paise
  )
  values (
    p_refund_id, p_order_id, p_user_id, p_payment_id, p_refund_amount_paise
  )
  on conflict (refund_id) do nothing;

  get diagnostics v_inserted = row_count;

  v_cumulative_refund :=
    greatest(v_order.refunded_amount_paise, p_total_refunded_paise);

  update public.cyvanta_orders
     set refunded_amount_paise = v_cumulative_refund,
         refund_status = case
           when v_cumulative_refund = v_order.amount_paise then 'refunded'
           when v_cumulative_refund > 0 then 'partial'
           else 'none'
         end
   where id = p_order_id;

  v_full_refund := (v_cumulative_refund = v_order.amount_paise);

  if v_full_refund then
    update public.cyvanta_entitlements
       set active = false
     where user_id = p_user_id
       and source_order_id = p_order_id
       and active = true;
    v_access_revoked := found;
  end if;

  return jsonb_build_object(
    'success', true,
    'duplicate_refund', v_inserted = 0,
    'full_refund', v_full_refund,
    'access_revoked', v_access_revoked
  );
end;
$$;

revoke all on function public.cyvanta_finalize_refund(
  uuid, uuid, text, text, integer, integer
) from public;

revoke all on function public.cyvanta_finalize_refund(
  uuid, uuid, text, text, integer, integer
) from anon;

revoke all on function public.cyvanta_finalize_refund(
  uuid, uuid, text, text, integer, integer
) from authenticated;

grant execute on function public.cyvanta_finalize_refund(
  uuid, uuid, text, text, integer, integer
) to service_role;
