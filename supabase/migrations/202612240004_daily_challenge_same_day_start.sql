begin;

-- Start is owner-controlled. Scheduling today opens Day 1 immediately and
-- keeps the existing midnight IST cutover. Leave enough time for entrants.
create function public.cyvanta_schedule_daily_challenge(launch_date date)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  today date := (clock_timestamp() at time zone 'Asia/Kolkata')::date;
  next_midnight timestamptz := ((today+1)::timestamp at time zone 'Asia/Kolkata');
begin
  if not exists(
    select 1 from auth.users where id=auth.uid() and email_confirmed_at is not null
      and lower(email)='siddharths0459@gmail.com'
  ) then
    raise exception 'Challenge admin access is required.' using errcode='42501';
  end if;
  if launch_date is null or launch_date<today or launch_date>today+365 then
    raise exception 'Choose today or a date within the next year (IST).';
  end if;
  if launch_date=today and clock_timestamp()>=next_midnight-interval '5 minutes' then
    raise exception 'Tonight’s round would close in less than five minutes. Choose tomorrow (IST).';
  end if;
  if (select count(*) from cyvanta_challenge.questions)<>300 then raise exception 'All 300 questions are required.'; end if;
  update cyvanta_challenge.schedule set starts_on=launch_date where singleton and starts_on is null;
  if not found then raise exception 'The season already has a start date.'; end if;
  return jsonb_build_object('start_date',launch_date);
end;
$$;

revoke all on function public.cyvanta_schedule_daily_challenge(date) from public, anon, authenticated;
grant execute on function public.cyvanta_schedule_daily_challenge(date) to authenticated;

commit;
