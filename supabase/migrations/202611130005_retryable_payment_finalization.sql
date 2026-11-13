-- Cyvanta Academy: atomic, idempotent payment finalization and access activation.
-- Run this migration in Supabase SQL Editor BEFORE deploying the updated
-- verify-payment Edge Function.

create or replace function public.cyvanta_finalize_payment(
  p_order_id uuid,
  p_user_id uuid,
  p_razorpay_payment_id text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.cyvanta_orders%rowtype;
  v_already_processed boolean := false;
begin
  if p_order_id is null or p_user_id is null
     or p_razorpay_payment_id is null
     or length(p_razorpay_payment_id) < 6
     or length(p_razorpay_payment_id) > 100 then
    raise exception 'Invalid payment finalization arguments';
  end if;

  -- Serialize concurrent callbacks/retries for this order.
  select * into v_order
  from public.cyvanta_orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'Order not found';
  end if;
  if v_order.user_id <> p_user_id then
    raise exception 'Order does not belong to this user';
  end if;
  if v_order.currency <> 'INR' or v_order.amount_paise < 100 then
    raise exception 'Invalid order amount or currency';
  end if;
  if v_order.status = 'failed' then
    raise exception 'Failed order cannot be finalized';
  end if;
  if v_order.razorpay_payment_id is not null
     and v_order.razorpay_payment_id <> p_razorpay_payment_id then
    raise exception 'Order is linked to a different payment';
  end if;

  -- A payment ID must never be attached to a second order.
  if exists (
    select 1 from public.cyvanta_orders
    where razorpay_payment_id = p_razorpay_payment_id
      and id <> p_order_id
  ) then
    raise exception 'Payment ID is already attached to another order';
  end if;

  v_already_processed := (v_order.status = 'paid');

  update public.cyvanta_orders
  set status = 'paid',
      razorpay_payment_id = p_razorpay_payment_id,
      paid_at = coalesce(paid_at, now())
  where id = p_order_id;

  -- This insert/update is in the same transaction as the paid-state update.
  -- If entitlement activation fails, the entire transaction rolls back and a
  -- subsequent verification retry can safely try again.
  insert into public.cyvanta_entitlements as current_entitlement (
    user_id, product_code, active, source_order_id, granted_at
  ) values (
    p_user_id, 'ACADEMY_ALL_ACCESS', true, p_order_id, now()
  )
  on conflict (user_id) do update
    set product_code = 'ACADEMY_ALL_ACCESS',
        active = true,
        source_order_id = coalesce(current_entitlement.source_order_id, excluded.source_order_id),
        granted_at = coalesce(current_entitlement.granted_at, excluded.granted_at);

  return jsonb_build_object(
    'success', true,
    'already_processed', v_already_processed,
    'access', 'ACADEMY_ALL_ACCESS'
  );
end;
$$;

-- Only the trusted service-role client used by Edge Functions may call this RPC.
revoke all on function public.cyvanta_finalize_payment(uuid, uuid, text) from public;
revoke all on function public.cyvanta_finalize_payment(uuid, uuid, text) from anon;
revoke all on function public.cyvanta_finalize_payment(uuid, uuid, text) from authenticated;
grant execute on function public.cyvanta_finalize_payment(uuid, uuid, text) to service_role;
