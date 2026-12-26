create schema cyvanta_careers;
revoke all on schema cyvanta_careers from public, anon, authenticated;

create table cyvanta_careers.jobs (
  id uuid primary key default gen_random_uuid(),
  url text not null unique check (url ~ '^https://[^[:space:]]+$' and char_length(url) <= 800),
  title text not null check (char_length(title) between 3 and 180),
  description text not null check (char_length(description) between 15 and 500),
  location text not null check (char_length(location) between 2 and 150),
  experience text not null check (char_length(experience) between 2 and 120),
  posted_on date not null,
  verified_on date not null default current_date,
  active boolean not null default true
);
alter table cyvanta_careers.jobs enable row level security;
revoke all on cyvanta_careers.jobs from public, anon, authenticated;

create table cyvanta_careers.interview_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  seen_at timestamptz,
  handled_at timestamptz
);
create unique index cyvanta_one_open_interview_request
  on cyvanta_careers.interview_requests(user_id) where handled_at is null;
alter table cyvanta_careers.interview_requests enable row level security;
revoke all on cyvanta_careers.interview_requests from public, anon, authenticated;

create function public.cyvanta_career_jobs(p_page integer default 1)
returns jsonb language sql stable security definer set search_path = ''
as $$
  with recent as materialized (
    select id, title, description, location, experience, posted_on
    from cyvanta_careers.jobs
    where active and posted_on between (now() at time zone 'Asia/Kolkata')::date - 29
                                and (now() at time zone 'Asia/Kolkata')::date
  ), bounds as (
    select count(*) as total,
      least(greatest(coalesce(p_page, 1), 1), greatest(1, ceil(count(*) / 8.0)::integer)) as page
    from recent
  )
  select jsonb_build_object('page', bounds.page, 'total', bounds.total, 'page_size', 8, 'jobs', (
    select coalesce(jsonb_agg(to_jsonb(j) order by j.posted_on desc, j.title, j.id), '[]'::jsonb)
    from (select * from recent order by posted_on desc, title, id
          limit 8 offset ((bounds.page - 1) * 8)) j
  )) from bounds;
$$;

create function public.cyvanta_career_apply(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  account uuid := auth.uid();
  today date := (now() at time zone 'Asia/Kolkata')::date;
  application_url text;
begin
  if account is null or not exists (
    select 1 from public.cyvanta_entitlements e
    join public.cyvanta_orders o on o.id = e.source_order_id and o.user_id = e.user_id
    where e.user_id = account and e.active and e.product_code = 'ACADEMY_ALL_ACCESS'
      and o.status = 'paid' and o.paid_at is not null and o.razorpay_payment_id is not null
      and coalesce(o.refunded_amount_paise, 0) < o.amount_paise
  ) then
    return jsonb_build_object('allowed', false);
  end if;
  select url into application_url from cyvanta_careers.jobs
  where id = p_id and active and posted_on between today - 29 and today;
  return jsonb_build_object('allowed', true, 'url', application_url);
end;
$$;

create function public.cyvanta_my_interview_request()
returns timestamptz language sql stable security definer set search_path = ''
as $$
  select r.created_at from cyvanta_careers.interview_requests r
  where r.user_id = auth.uid() and r.handled_at is null;
$$;

create function public.cyvanta_request_interview()
returns timestamptz language plpgsql security definer set search_path = ''
as $$
declare
  account uuid := auth.uid();
  requested_at timestamptz;
begin
  if account is null or not exists (
    select 1 from auth.users where id = account and email_confirmed_at is not null
      and nullif(trim(email), '') is not null
  ) then
    raise exception 'Sign in with a verified email to request a session.' using errcode = '42501';
  end if;

  insert into cyvanta_careers.interview_requests (user_id) values (account)
  on conflict (user_id) where handled_at is null do update set user_id = excluded.user_id
  returning created_at into requested_at;
  return requested_at;
end;
$$;

create function public.cyvanta_admin_interview_requests()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not cyvanta_payout.is_owner() then
    raise exception 'Owner access required.' using errcode = '42501';
  end if;
  return (
    select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc), '[]'::jsonb)
    from (
      select r.id, r.created_at, r.seen_at as owner_seen_at, u.email as requester_email
      from cyvanta_careers.interview_requests r
      join auth.users u on u.id = r.user_id
      where r.handled_at is null
    ) q
  );
end;
$$;

create function public.cyvanta_admin_update_interview(p_id uuid, p_handled boolean default false)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not cyvanta_payout.is_owner() then
    raise exception 'Owner access required.' using errcode = '42501';
  end if;
  update cyvanta_careers.interview_requests
  set seen_at = coalesce(seen_at, now()), handled_at = case when p_handled then now() end
  where id = p_id and handled_at is null;
end;
$$;

revoke all on function public.cyvanta_career_jobs(integer), public.cyvanta_career_apply(uuid), public.cyvanta_my_interview_request(),
  public.cyvanta_request_interview(), public.cyvanta_admin_interview_requests(),
  public.cyvanta_admin_update_interview(uuid, boolean) from public, anon, authenticated;

grant execute on function public.cyvanta_career_jobs(integer) to anon, authenticated;

grant execute on function public.cyvanta_career_apply(uuid), public.cyvanta_my_interview_request(),
  public.cyvanta_request_interview(), public.cyvanta_admin_interview_requests(),
  public.cyvanta_admin_update_interview(uuid, boolean) to authenticated;
