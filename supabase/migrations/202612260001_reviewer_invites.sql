create schema cyvanta_review;
revoke all on schema cyvanta_review from public, anon, authenticated;

create table cyvanta_review.invites (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  token_digest bytea unique not null,
  created_at timestamptz not null default now(),
  claim_by timestamptz not null default now() + interval '30 days',
  claimed_by uuid references auth.users(id) on delete set null,
  claimed_at timestamptz,
  access_until timestamptz,
  revoked_at timestamptz
);
alter table cyvanta_review.invites enable row level security;
revoke all on cyvanta_review.invites from public, anon, authenticated;

create index cyvanta_review_invites_email on cyvanta_review.invites(email);
create index cyvanta_review_invites_account on cyvanta_review.invites(claimed_by)
  where revoked_at is null;

create function cyvanta_review.require_owner()
returns void language plpgsql stable set search_path = ''
as $$
begin
  if not exists (
    select 1 from auth.users
    where id = auth.uid() and email_confirmed_at is not null
      and lower(email) = 'siddharths0459@gmail.com'
  ) then
    raise exception 'Owner access required.' using errcode = '42501';
  end if;
end;
$$;

create function public.cyvanta_create_review_invite(p_email text)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  recipient text := lower(trim(p_email));
  token text;
begin
  perform cyvanta_review.require_owner();
  if recipient is null or length(recipient) > 254 or recipient !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Enter a valid email address.';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('cyvanta-review:' || recipient, 0));
  if exists (
    select 1 from cyvanta_review.invites where email = recipient and revoked_at is null
    and ((claimed_at is null and claim_by > now()) or access_until > now())
  ) then
    raise exception 'This email already has a pending invite or active review access.';
  end if;
  token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into cyvanta_review.invites(email, token_digest)
    values (recipient, extensions.digest(token, 'sha256'));
  return token;
end;
$$;

create function public.cyvanta_list_review_invites()
returns table (id uuid, email text, created_at timestamptz, claim_by timestamptz,
               access_until timestamptz, status text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform cyvanta_review.require_owner();
  return query
  select i.id, i.email, i.created_at, i.claim_by, i.access_until,
    case when i.revoked_at is not null then 'Revoked'
         when i.claimed_at is not null and i.claimed_by is null then 'Closed'
         when i.access_until > now() then 'Active'
         when i.claimed_at is not null or i.claim_by <= now() then 'Expired'
         else 'Pending' end
  from cyvanta_review.invites i
  order by i.created_at desc, i.id;
end;
$$;

create function public.cyvanta_revoke_review_invite(p_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform cyvanta_review.require_owner();
  update cyvanta_review.invites set revoked_at = now() where id = p_id and revoked_at is null;
end;
$$;

create function public.cyvanta_accept_review_invite(p_token text)
returns timestamptz language plpgsql security definer set search_path = ''
as $$
declare
  account uuid := auth.uid();
  recipient auth.users%rowtype;
  invite cyvanta_review.invites%rowtype;
  until_date timestamptz := now() + interval '30 days';
begin
  select * into recipient from auth.users where id = account and email_confirmed_at is not null;
  if not found then raise exception 'Sign in with your verified email to accept this invite.' using errcode = '42501'; end if;

  if p_token is null or p_token !~ '^[a-f0-9]{64}$' then raise exception 'This invitation is invalid.'; end if;
  select * into invite from cyvanta_review.invites
    where token_digest = extensions.digest(p_token, 'sha256') for update;
  if not found or invite.revoked_at is not null or invite.email is distinct from lower(recipient.email) then
    raise exception 'This invitation is unavailable for this email.' using errcode = '42501';
  end if;
  if invite.claimed_at is not null then
    if invite.claimed_by = account and invite.access_until > now() then return invite.access_until; end if;
    raise exception 'This invitation has already been used.';
  end if;
  if invite.claim_by <= now() then raise exception 'This invitation has expired.'; end if;

  perform public.cyvanta_register_referral(recipient.raw_user_meta_data->>'full_name');
  update cyvanta_review.invites set claimed_by = account, claimed_at = now(), access_until = until_date
    where id = invite.id;
  return until_date;
end;
$$;

create function public.cyvanta_review_access_until()
returns timestamptz language sql stable security definer set search_path = ''
as $$
  select max(access_until) from cyvanta_review.invites
  where claimed_by = auth.uid() and revoked_at is null and access_until > now();
$$;

revoke all on function public.cyvanta_create_review_invite(text), public.cyvanta_list_review_invites(),
  public.cyvanta_revoke_review_invite(uuid), public.cyvanta_accept_review_invite(text),
  public.cyvanta_review_access_until() from public, anon;
grant execute on function public.cyvanta_create_review_invite(text), public.cyvanta_list_review_invites(),
  public.cyvanta_revoke_review_invite(uuid), public.cyvanta_accept_review_invite(text),
  public.cyvanta_review_access_until() to authenticated;
