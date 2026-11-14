-- Cyvanta Academy referral programme: ₹200 per verified successful purchase.
-- Run after migrations 001-007. All amounts are INR paise.
alter table public.cyvanta_orders add column if not exists referral_code text;

create table if not exists public.cyvanta_referrals (
  user_id uuid primary key references auth.users(id) on delete cascade,
  referral_code text not null unique,
  display_name text not null default 'Cyvanta Promoter',
  created_at timestamptz not null default now(),
  is_active boolean not null default true
);
create table if not exists public.cyvanta_referral_clicks (
  id bigint generated always as identity primary key,
  referral_code text not null references public.cyvanta_referrals(referral_code),
  clicked_at timestamptz not null default now()
);
create table if not exists public.cyvanta_referral_conversions (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.cyvanta_orders(id),
  promoter_user_id uuid not null references auth.users(id),
  referred_user_id uuid not null references auth.users(id),
  referral_code text not null,
  purchase_amount_paise integer not null check (purchase_amount_paise > 0),
  created_at timestamptz not null default now(),
  constraint no_self_referral check (promoter_user_id <> referred_user_id)
);
create table if not exists public.cyvanta_commissions (
  id uuid primary key default gen_random_uuid(),
  conversion_id uuid not null unique references public.cyvanta_referral_conversions(id),
  promoter_user_id uuid not null references auth.users(id),
  amount_paise integer not null default 20000 check (amount_paise = 20000),
  status text not null default 'pending' check (status in ('pending','approved','paid','reversed')),
  available_at timestamptz not null default (now() + interval '7 days'),
  paid_at timestamptz,
  payout_reference text,
  created_at timestamptz not null default now()
);
create index if not exists cyvanta_referral_clicks_code_idx on public.cyvanta_referral_clicks(referral_code,clicked_at desc);
create index if not exists cyvanta_commissions_promoter_idx on public.cyvanta_commissions(promoter_user_id,status,created_at desc);

alter table public.cyvanta_referrals enable row level security;
alter table public.cyvanta_referral_clicks enable row level security;
alter table public.cyvanta_referral_conversions enable row level security;
alter table public.cyvanta_commissions enable row level security;
drop policy if exists "promoter reads own referral" on public.cyvanta_referrals;
create policy "promoter reads own referral" on public.cyvanta_referrals for select to authenticated using (auth.uid()=user_id);
drop policy if exists "promoter reads own clicks" on public.cyvanta_referral_clicks;
create policy "promoter reads own clicks" on public.cyvanta_referral_clicks for select to authenticated using (exists(select 1 from public.cyvanta_referrals r where r.referral_code=cyvanta_referral_clicks.referral_code and r.user_id=auth.uid()));
drop policy if exists "promoter reads own conversions" on public.cyvanta_referral_conversions;
create policy "promoter reads own conversions" on public.cyvanta_referral_conversions for select to authenticated using (promoter_user_id=auth.uid());
drop policy if exists "promoter reads own commissions" on public.cyvanta_commissions;
create policy "promoter reads own commissions" on public.cyvanta_commissions for select to authenticated using (promoter_user_id=auth.uid());
drop policy if exists "owner reads all commissions" on public.cyvanta_commissions;
create policy "owner reads all commissions" on public.cyvanta_commissions for select to authenticated using (lower(coalesce(auth.jwt()->>'email',''))='siddharths0459@gmail.com');
revoke all on public.cyvanta_referrals,public.cyvanta_referral_clicks,public.cyvanta_referral_conversions,public.cyvanta_commissions from anon,authenticated;
grant select on public.cyvanta_referrals,public.cyvanta_referral_clicks,public.cyvanta_referral_conversions,public.cyvanta_commissions to authenticated;
grant insert on public.cyvanta_referral_clicks to anon,authenticated;

create or replace function public.cyvanta_register_referral(p_display_name text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_uid uuid:=auth.uid(); v_code text; v_name text;
begin
 if v_uid is null then raise exception 'Sign in to create a promoter account'; end if;
 select referral_code into v_code from public.cyvanta_referrals where user_id=v_uid;
 if v_code is not null then return jsonb_build_object('success',true,'referral_code',v_code); end if;
 v_name:=left(coalesce(nullif(trim(p_display_name),''),'Cyvanta Promoter'),60);
 v_code:='CYV'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
 insert into public.cyvanta_referrals(user_id,referral_code,display_name) values(v_uid,v_code,v_name);
 return jsonb_build_object('success',true,'referral_code',v_code);
end $$;
revoke all on function public.cyvanta_register_referral(text) from public,anon;
grant execute on function public.cyvanta_register_referral(text) to authenticated;

create or replace function public.cyvanta_track_referral_click(p_referral_code text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_referral_code is null or length(p_referral_code)>20 then return false; end if;
 insert into public.cyvanta_referral_clicks(referral_code)
 select referral_code from public.cyvanta_referrals where referral_code=upper(p_referral_code) and is_active=true;
 return found;
end $$;
revoke all on function public.cyvanta_track_referral_click(text) from public;
grant execute on function public.cyvanta_track_referral_click(text) to anon,authenticated;

create or replace function public.cyvanta_record_referral_conversion(p_order_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_order public.cyvanta_orders%rowtype; v_ref public.cyvanta_referrals%rowtype; v_conversion uuid;
begin
 select * into v_order from public.cyvanta_orders where id=p_order_id for update;
 if not found or v_order.status<>'paid' or v_order.referral_code is null then return jsonb_build_object('success',true,'commission_created',false); end if;
 select * into v_ref from public.cyvanta_referrals where referral_code=upper(v_order.referral_code) and is_active=true;
 if not found or v_ref.user_id=v_order.user_id then return jsonb_build_object('success',true,'commission_created',false); end if;
 insert into public.cyvanta_referral_conversions(order_id,promoter_user_id,referred_user_id,referral_code,purchase_amount_paise)
 values(v_order.id,v_ref.user_id,v_order.user_id,v_ref.referral_code,v_order.amount_paise)
 on conflict(order_id) do nothing returning id into v_conversion;
 if v_conversion is not null then
  insert into public.cyvanta_commissions(conversion_id,promoter_user_id,amount_paise,status,available_at)
  values(v_conversion,v_ref.user_id,20000,'pending',now()+interval '7 days') on conflict(conversion_id) do nothing;
 end if;
 return jsonb_build_object('success',true,'commission_created',v_conversion is not null);
end $$;
revoke all on function public.cyvanta_record_referral_conversion(uuid) from public,anon,authenticated;
grant execute on function public.cyvanta_record_referral_conversion(uuid) to service_role;

create or replace function public.cyvanta_admin_mark_commission_paid(p_commission_id uuid,p_payout_reference text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_email text; v_row public.cyvanta_commissions%rowtype;
begin
 v_email:=lower(coalesce(auth.jwt()->>'email',''));
 if v_email<>'siddharths0459@gmail.com' then raise exception 'Owner access required'; end if;
 if p_payout_reference is null or length(trim(p_payout_reference))<3 or length(p_payout_reference)>120 then raise exception 'Enter a valid UPI/bank transfer reference'; end if;
 update public.cyvanta_commissions set status='paid',paid_at=now(),payout_reference=trim(p_payout_reference)
 where id=p_commission_id and status='approved' and available_at<=now() returning * into v_row;
 if not found then raise exception 'Commission must be approved and past its pending period before payout'; end if;
 return jsonb_build_object('success',true,'commission_id',v_row.id);
end $$;
revoke all on function public.cyvanta_admin_mark_commission_paid(uuid,text) from public,anon;
grant execute on function public.cyvanta_admin_mark_commission_paid(uuid,text) to authenticated;

-- Owner approves commissions after reviewing account/payment/refund risk.
create or replace function public.cyvanta_admin_review_commission(p_commission_id uuid,p_approve boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_email text;
begin
 v_email:=lower(coalesce(auth.jwt()->>'email',''));
 if v_email<>'siddharths0459@gmail.com' then raise exception 'Owner access required'; end if;
 update public.cyvanta_commissions set status=case when p_approve then 'approved' else 'reversed' end
 where id=p_commission_id and status='pending' and available_at<=now();
 if not found then raise exception 'Commission is not pending or its 7-day hold has not elapsed'; end if;
 return jsonb_build_object('success',true);
end $$;
revoke all on function public.cyvanta_admin_review_commission(uuid,boolean) from public,anon;
grant execute on function public.cyvanta_admin_review_commission(uuid,boolean) to authenticated;

-- Any processed refund revokes Academy access and reverses unpaid commissions.
create or replace function public.cyvanta_finalize_refund(
 p_order_id uuid,p_user_id uuid,p_refund_id text,p_payment_id text,
 p_refund_amount_paise integer,p_total_refunded_paise integer
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_order public.cyvanta_orders%rowtype; v_inserted integer:=0; v_revoked boolean:=false; v_cumulative integer;
begin
 if p_order_id is null or p_user_id is null or p_refund_id is null or length(p_refund_id)<6 or p_payment_id is null or length(p_payment_id)<6 or p_refund_amount_paise is null or p_refund_amount_paise<=0 or p_total_refunded_paise is null or p_total_refunded_paise<p_refund_amount_paise then raise exception 'Invalid refund finalization arguments'; end if;
 select * into v_order from public.cyvanta_orders where id=p_order_id for update;
 if not found or v_order.user_id<>p_user_id or v_order.razorpay_payment_id<>p_payment_id then raise exception 'Refund does not match a paid Cyvanta order'; end if;
 if p_total_refunded_paise>v_order.amount_paise then raise exception 'Refund total exceeds original order amount'; end if;
 insert into public.cyvanta_refunds(refund_id,order_id,user_id,razorpay_payment_id,amount_paise) values(p_refund_id,p_order_id,p_user_id,p_payment_id,p_refund_amount_paise) on conflict(refund_id) do nothing;
 get diagnostics v_inserted=row_count;
 v_cumulative:=greatest(v_order.refunded_amount_paise,p_total_refunded_paise);
 update public.cyvanta_orders set refunded_amount_paise=v_cumulative,refund_status=case when v_cumulative=v_order.amount_paise then 'refunded' when v_cumulative>0 then 'partial' else 'none' end where id=p_order_id;
 -- Product policy: any processed refund, including partial, revokes all-access.
 update public.cyvanta_entitlements set active=false where user_id=p_user_id and source_order_id=p_order_id and active=true;
 v_revoked:=found;
 update public.cyvanta_commissions c set status='reversed' from public.cyvanta_referral_conversions x
 where c.conversion_id=x.id and x.order_id=p_order_id and c.status in ('pending','approved');
 return jsonb_build_object('success',true,'duplicate_refund',v_inserted=0,'full_refund',v_cumulative=v_order.amount_paise,'access_revoked',v_revoked);
end $$;
revoke all on function public.cyvanta_finalize_refund(uuid,uuid,text,text,integer,integer) from public,anon,authenticated;
grant execute on function public.cyvanta_finalize_refund(uuid,uuid,text,text,integer,integer) to service_role;
