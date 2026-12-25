create schema cyvanta_payout;
revoke all on schema cyvanta_payout from public, anon, authenticated;

create table cyvanta_payout.requests (
  id uuid primary key default gen_random_uuid(),
  promoter_id uuid not null references auth.users(id) on delete cascade,
  amount_paise bigint not null check (amount_paise > 0),
  method text not null check (method in ('upi', 'bank')),
  destination jsonb,
  status text not null default 'requested' check (status in ('requested', 'paid', 'declined')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  email_sent_at timestamptz,
  email_request_id bigint,
  email_attempts integer not null default 0,
  email_attempted_at timestamptz,
  check ((status = 'requested') = (destination is not null))
);

create unique index cyvanta_one_open_payout
  on cyvanta_payout.requests(promoter_id) where status = 'requested';
alter table cyvanta_payout.requests enable row level security;
revoke all on cyvanta_payout.requests from public, anon, authenticated;

alter table public.cyvanta_commissions add column payout_request_id uuid
  references cyvanta_payout.requests(id) on delete set null;
create index cyvanta_commission_payout_request on public.cyvanta_commissions(payout_request_id)
  where payout_request_id is not null;

create function cyvanta_payout.is_owner()
returns boolean language sql stable set search_path = ''
as $$
  select exists (
    select 1 from auth.users
    where id = auth.uid() and email_confirmed_at is not null
      and lower(email) = 'siddharths0459@gmail.com'
  );
$$;

create function public.cyvanta_payout_accounts(p_owner boolean default false)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  account uuid := auth.uid();
  items jsonb;
  available bigint := 0;
begin
  if account is null or (p_owner and not cyvanta_payout.is_owner()) then
    raise exception 'Access denied.' using errcode = '42501';
  end if;
  if not p_owner then
    select coalesce(sum(amount_paise), 0) into available
    from public.cyvanta_commissions
    where promoter_user_id = account and status = 'approved'
      and available_at <= now() and payout_request_id is null;
  end if;
  select coalesce(jsonb_agg(to_jsonb(r) order by (r.status = 'requested') desc, r.created_at desc), '[]'::jsonb)
  into items
  from (
    select q.id, q.amount_paise, q.method, q.status, q.created_at,
      case when p_owner then f.display_name end as promoter,
      case when p_owner then q.destination end as destination,
      case when p_owner then q.email_sent_at end as email_sent_at,
      case when p_owner and q.status = 'requested' then
        q.amount_paise = (select coalesce(sum(c.amount_paise), 0) from public.cyvanta_commissions c
                          where c.payout_request_id = q.id and c.status = 'approved' and c.available_at <= now())
      end as payable
    from cyvanta_payout.requests q
    left join public.cyvanta_referrals f on f.user_id = q.promoter_id
    where p_owner or q.promoter_id = account
    order by (q.status = 'requested') desc, q.created_at desc
  ) r;
  return jsonb_build_object('available_paise', available, 'requests', items);
end;
$$;

create function public.cyvanta_submit_payout(p_method text, p_upi text, p_holder text, p_account text, p_ifsc text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  account uuid := auth.uid();
  ids uuid[];
  total bigint;
  request_id uuid;
  destination jsonb;
begin
  if account is null then raise exception 'Sign in to request a payout.' using errcode = '42501'; end if;
  perform 1 from public.cyvanta_referrals where user_id = account and is_active for update;
  if not found then raise exception 'An active referral profile is required.'; end if;
  if exists (select 1 from cyvanta_payout.requests where promoter_id = account and status = 'requested') then
    raise exception 'You already have a payout request awaiting review.';
  end if;

  if p_method = 'upi' and coalesce(trim(p_upi), '') ~ '^[a-zA-Z0-9._-]{2,120}@[a-zA-Z0-9.-]{2,64}$' then
    destination := jsonb_build_object('upi', trim(p_upi));
  elsif p_method = 'bank'
    and length(coalesce(trim(p_holder), '')) between 2 and 100
    and coalesce(trim(p_account), '') ~ '^[0-9]{6,20}$'
    and upper(coalesce(trim(p_ifsc), '')) ~ '^[A-Z]{4}0[A-Z0-9]{6}$' then
    destination := jsonb_build_object('holder', trim(p_holder), 'account', trim(p_account), 'ifsc', upper(trim(p_ifsc)));
  else
    raise exception 'Enter valid UPI or bank details.';
  end if;

  select array_agg(id), sum(amount_paise) into ids, total
  from (
    select id, amount_paise from public.cyvanta_commissions
    where promoter_user_id = account and status = 'approved' and available_at <= now() and payout_request_id is null
    order by id for update
  ) eligible;
  if coalesce(total, 0) <= 0 then raise exception 'There are no approved commissions available for payout.'; end if;

  insert into cyvanta_payout.requests (promoter_id, amount_paise, method, destination)
    values (account, total, p_method, destination) returning id into request_id;
  update public.cyvanta_commissions set payout_request_id = request_id where id = any(ids);
  return request_id;
end;
$$;

create function public.cyvanta_resolve_payout(p_id uuid, p_paid boolean, p_reference text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  request cyvanta_payout.requests%rowtype;
  total bigint;
begin
  if not cyvanta_payout.is_owner() then raise exception 'Owner access required.' using errcode = '42501'; end if;
  if p_paid is null then raise exception 'Choose a payout action.'; end if;
  select * into request from cyvanta_payout.requests where id = p_id and status = 'requested' for update;
  if not found then raise exception 'This payout request is no longer open.'; end if;

  if p_paid then
    if length(coalesce(trim(p_reference), '')) not between 3 and 120 then raise exception 'Enter the transfer reference.'; end if;
    select sum(amount_paise) into total from (
      select amount_paise from public.cyvanta_commissions
      where payout_request_id = p_id and status = 'approved' and available_at <= now()
      order by id for update
    ) approved;
    if total is distinct from request.amount_paise then raise exception 'The balance changed. Decline this request and ask the promoter to resubmit.'; end if;
    update public.cyvanta_commissions set status = 'paid', paid_at = now(), payout_reference = trim(p_reference)
      where payout_request_id = p_id and status = 'approved' and available_at <= now();
  else
    update public.cyvanta_commissions set payout_request_id = null where payout_request_id = p_id;
  end if;

  update cyvanta_payout.requests set status = case when p_paid then 'paid' else 'declined' end,
    destination = null, resolved_at = now() where id = p_id;
end;
$$;

create or replace function public.cyvanta_admin_mark_commission_paid(p_commission_id uuid, p_payout_reference text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
begin
  if not cyvanta_payout.is_owner() then raise exception 'Owner access required'; end if;
  if length(coalesce(trim(p_payout_reference), '')) not between 3 and 120 then
    raise exception 'Enter a valid UPI/bank transfer reference';
  end if;
  update public.cyvanta_commissions set status = 'paid', paid_at = now(), payout_reference = trim(p_payout_reference)
  where id = p_commission_id and status = 'approved' and available_at <= now() and payout_request_id is null;
  if not found then raise exception 'Commission is unavailable for individual payout. Check the payout requests.'; end if;
  return jsonb_build_object('success', true, 'commission_id', p_commission_id);
end;
$$;

revoke all on function public.cyvanta_payout_accounts(boolean) from public, anon;
revoke all on function public.cyvanta_submit_payout(text,text,text,text,text) from public, anon;
revoke all on function public.cyvanta_resolve_payout(uuid,boolean,text) from public, anon;
grant execute on function public.cyvanta_payout_accounts(boolean), public.cyvanta_submit_payout(text,text,text,text,text),
  public.cyvanta_resolve_payout(uuid,boolean,text) to authenticated;

-- Configure Vault secrets payout_resend_api_key and payout_email_from (verified Resend sender).
-- Requests remain visible in-app while email is waiting for configuration.
create extension if not exists pg_net;
create extension if not exists pg_cron;

create function cyvanta_payout.send_notices()
returns void language plpgsql set search_path = ''
as $$
declare
  api_key text;
  sender text;
  item record;
  queued_id bigint;
begin
  select decrypted_secret into api_key from vault.decrypted_secrets where name = 'payout_resend_api_key';
  select decrypted_secret into sender from vault.decrypted_secrets where name = 'payout_email_from';
  if nullif(api_key, '') is null or nullif(sender, '') is null then return; end if;

  update cyvanta_payout.requests r set email_sent_at = now()
    from net._http_response h where h.id = r.email_request_id and h.status_code between 200 and 299
    and r.email_sent_at is null;

  for item in
    select id, amount_paise from cyvanta_payout.requests
    where status = 'requested' and email_sent_at is null and email_attempts < 8
      and (email_attempted_at is null or email_attempted_at < now() - interval '10 minutes')
    order by created_at limit 25 for update skip locked
  loop
    select net.http_post(
      url := 'https://api.resend.com/emails',
      headers := jsonb_build_object('Authorization', 'Bearer ' || api_key, 'Content-Type', 'application/json',
         'Idempotency-Key', 'cyvanta-payout-' || item.id::text),
      body := jsonb_build_object('from', sender, 'to', jsonb_build_array('siddharths0459@gmail.com'),
        'subject', 'Cyvanta Academy payout request',
        'text', 'A referral payout of INR ' || (item.amount_paise::numeric / 100)::numeric(12,2)
          || ' has been requested. Sign in and open Refer & earn > Payout requests to review. '
          || 'https://cyvanta-academy.pages.dev/'))
    into queued_id;
    update cyvanta_payout.requests set email_request_id = queued_id,
      email_attempts = email_attempts + 1, email_attempted_at = now() where id = item.id;
  end loop;
end;
$$;

revoke all on function cyvanta_payout.send_notices() from public, anon, authenticated;
select cron.schedule('cyvanta-referral-payout-notices', '* * * * *', 'select cyvanta_payout.send_notices()');
