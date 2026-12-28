create table public.cyvanta_memberships (
  user_id uuid primary key references auth.users(id),
  provider_id text unique,
  checkout_expires_at timestamptz not null,
  first_charge_at timestamptz not null,
  trial_until timestamptz,
  paid_until timestamptz,
  cancelled boolean not null default false
);

alter table public.cyvanta_memberships enable row level security;
revoke all on public.cyvanta_memberships from anon, authenticated;
grant select, insert, update, delete on public.cyvanta_memberships to service_role;

create function public.cyvanta_has_membership()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.cyvanta_memberships
    where user_id = auth.uid()
      and greatest(trial_until, paid_until) > now()
  );
$$;
revoke all on function public.cyvanta_has_membership() from public;
grant execute on function public.cyvanta_has_membership() to authenticated;


create table public.cyvanta_membership_events (
  event_id text primary key,
  provider_id text not null,
  event_kind text not null,
  created_at timestamptz not null default now()
);
alter table public.cyvanta_membership_events enable row level security;
revoke all on public.cyvanta_membership_events from anon, authenticated;
grant all on public.cyvanta_membership_events to service_role;

create function public.cyvanta_record_membership_event(
  event_id text, subscription_id text, event_kind text,
  occurred_at timestamptz, access_until timestamptz
)
returns boolean language plpgsql security invoker set search_path = ''
as $$
declare
  member public.cyvanta_memberships%rowtype;
begin
  select * into member from public.cyvanta_memberships
  where provider_id = subscription_id for update;
  if not found then return false; end if;
  insert into public.cyvanta_membership_events(event_id, provider_id, event_kind)
    values (event_id, subscription_id, event_kind)
    on conflict do nothing;
  if not found then return true; end if;

  update public.cyvanta_memberships
  set trial_until = case
        when event_kind = 'subscription.authenticated' and not cancelled
        then least(coalesce(trial_until, occurred_at + interval '24 hours'),
                   occurred_at + interval '24 hours')
        else trial_until end,
      paid_until = case when event_kind = 'subscription.charged'
        then greatest(paid_until, access_until) else paid_until end,
      cancelled = cancelled or event_kind in
        ('subscription.cancelled', 'subscription.completed', 'subscription.expired')
  where provider_id = subscription_id;
  return true;
end;
$$;
revoke all on function public.cyvanta_record_membership_event(text,text,text,timestamptz,timestamptz) from public;
grant execute on function public.cyvanta_record_membership_event(text,text,text,timestamptz,timestamptz) to service_role;
