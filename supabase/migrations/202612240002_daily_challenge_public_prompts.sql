begin;

-- The live round's prompts are public. Answer choices, keys, future rounds
-- and all attempt data stay behind the existing authenticated RPCs.
create function public.cyvanta_daily_challenge_preview()
returns jsonb language sql stable security definer set search_path = '' as $$
  with schedule as (
    select starts_on, (statement_timestamp() at time zone 'Asia/Kolkata')::date as today
    from cyvanta_challenge.schedule
    where singleton
  ),
  current_round as (
    select starts_on, today, today-starts_on+1 as round_day
    from schedule
  )
  select jsonb_build_object(
    'status',case
      when round_day is null or round_day<1 then 'scheduled'
      when round_day>30 then 'closed'
      else 'open'
    end,
    'day',case when round_day between 1 and 30 then round_day end,
    'next_at',case
      when round_day between 1 and 30 then ((today+1)::timestamp at time zone 'Asia/Kolkata')
      when round_day<1 then (starts_on::timestamp at time zone 'Asia/Kolkata')
    end,
    'server_time',statement_timestamp(),
    'questions',coalesce((
      select jsonb_agg(jsonb_build_object('number',q.number,'prompt',q.prompt) order by q.number)
      from cyvanta_challenge.questions q
      where round_day between 1 and 30 and q.day=round_day
    ),'[]'::jsonb)
  )
  from current_round;
$$;

revoke all on function public.cyvanta_daily_challenge_preview() from public, anon, authenticated;
grant execute on function public.cyvanta_daily_challenge_preview() to anon, authenticated;

commit;
