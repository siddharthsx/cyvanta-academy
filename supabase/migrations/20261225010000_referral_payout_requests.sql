create schema cyvanta_payout;
revoke all on schema cyvanta_payout from public, anon, authenticated;

create table cyvanta_payout.requests (
  id uuid primary key default gen_random_uuid(),
  promoter_id uuid not null references auth.users(id) on delete cascade,
  amount_paise bigint not null check (amount_paise > 0),
  upi_id text,
  status text not null default 'requested' check (status in ('requested', 'paid', 'declined')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  owner_seen_at timestamptz,
  check ((status = 'requested') = (upi_id is not null))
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
    select q.id, q.amount_paise, q.status, q.created_at,
      case when p_owner then f.display_name end as promoter,
      case when p_owner then u.email end as promoter_email,
      case when p_owner then f.referral_code end as referral_code,
      case when p_owner then q.upi_id end as upi_id,
      case when p_owner then q.owner_seen_at end as owner_seen_at,
      case when p_owner and q.status = 'requested' then
        q.amount_paise = (select coalesce(sum(c.amount_paise), 0) from public.cyvanta_commissions c
                          where c.payout_request_id = q.id and c.status = 'approved' and c.available_at <= now())
      end as payable
    from cyvanta_payout.requests q
    left join public.cyvanta_referrals f on f.user_id = q.promoter_id
    left join auth.users u on u.id = q.promoter_id
    where p_owner or q.promoter_id = account
    order by (q.status = 'requested') desc, q.created_at desc
  ) r;
  return jsonb_build_object('available_paise', available, 'requests', items);
end;
$$;

create function public.cyvanta_submit_payout(p_upi text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  account uuid := auth.uid();
  ids uuid[];
  total bigint;
  request_id uuid;
begin
  if account is null then raise exception 'Sign in to request a payout.' using errcode = '42501'; end if;
  perform 1 from public.cyvanta_referrals where user_id = account and is_active for update;
  if not found then raise exception 'An active referral profile is required.'; end if;
  if exists (select 1 from cyvanta_payout.requests where promoter_id = account and status = 'requested') then
    raise exception 'You already have a payout request awaiting review.';
  end if;

  if coalesce(trim(p_upi), '') !~ '^([a-zA-Z0-9._-]{2,120}@[a-zA-Z0-9.-]{2,64}|[0-9]{8,10})$' then
    raise exception 'Enter a valid UPI ID or UPI number.';
  end if;

  select array_agg(id), sum(amount_paise) into ids, total
  from (
    select id, amount_paise from public.cyvanta_commissions
    where promoter_user_id = account and status = 'approved' and available_at <= now() and payout_request_id is null
    order by id for update
  ) eligible;
  if coalesce(total, 0) < 20000 then raise exception 'At least ₹200 in approved commission is required.'; end if;

  insert into cyvanta_payout.requests (promoter_id, amount_paise, upi_id)
    values (account, total, trim(p_upi)) returning id into request_id;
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
    upi_id = null, owner_seen_at = coalesce(owner_seen_at, now()), resolved_at = now() where id = p_id;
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

create function public.cyvanta_acknowledge_payout(p_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not cyvanta_payout.is_owner() then raise exception 'Owner access required.' using errcode = '42501'; end if;
  update cyvanta_payout.requests set owner_seen_at = now()
  where id = p_id and status = 'requested' and owner_seen_at is null;
end;
$$;

revoke all on function public.cyvanta_acknowledge_payout(uuid) from public, anon;
grant execute on function public.cyvanta_acknowledge_payout(uuid) to authenticated;
revoke all on function public.cyvanta_payout_accounts(boolean) from public, anon;
revoke all on function public.cyvanta_submit_payout(text) from public, anon;
revoke all on function public.cyvanta_resolve_payout(uuid,boolean,text) from public, anon;
grant execute on function public.cyvanta_payout_accounts(boolean), public.cyvanta_submit_payout(text),
  public.cyvanta_resolve_payout(uuid,boolean,text) to authenticated;

