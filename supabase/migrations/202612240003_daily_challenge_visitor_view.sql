begin;

create or replace function public.cyvanta_daily_challenge_preview()
returns jsonb language sql stable security definer set search_path = '' as $$
  with schedule as (
    select starts_on, (statement_timestamp() at time zone 'Asia/Kolkata')::date as today
    from cyvanta_challenge.schedule where singleton
  ), current_round as (
    select starts_on, today, today-starts_on+1 as round_day from schedule
  )
  select jsonb_build_object(
    'status',case when round_day is null or round_day<1 then 'scheduled'
      when round_day>30 then 'closed' else 'open' end,
    'day',case when round_day between 1 and 30 then round_day end,
    'available_rounds',greatest(0,least(30,coalesce(round_day,0))),
    'next_at',case
      when round_day between 1 and 30 then ((today+1)::timestamp at time zone 'Asia/Kolkata')
      when round_day<1 then (starts_on::timestamp at time zone 'Asia/Kolkata')
    end,
    'server_time',statement_timestamp(),
    'questions',coalesce((
      select jsonb_agg(jsonb_build_object(
        'number',q.number,'prompt',q.prompt,'options',q.options,
        'illustration',q.illustration,'illustration_alt',q.illustration_alt,
        'illustration_credit',q.illustration_credit
      ) order by q.number)
      from cyvanta_challenge.questions q where round_day between 1 and 30 and q.day=round_day
    ),'[]'::jsonb)
  ) from current_round;
$$;

create function public.cyvanta_daily_challenge_board(round_day smallint default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  first_day date;
  latest integer;
  target smallint;
  cutoff timestamptz;
  board jsonb;
begin
  select starts_on into first_day from cyvanta_challenge.schedule where singleton;
  latest := greatest(0,least(30,coalesce((statement_timestamp() at time zone 'Asia/Kolkata')::date-first_day+1,0)));
  if latest=0 then return jsonb_build_object('leaderboard','[]'::jsonb); end if;
  target:=coalesce(round_day,latest::smallint);
  if target not between 1 and latest then raise exception 'That leaderboard is unavailable.'; end if;
  cutoff:=((first_day+target)::timestamp at time zone 'Asia/Kolkata');
  if clock_timestamp()>=cutoff and exists(select 1 from cyvanta_challenge.rounds where day=target and not settled) then
    perform cyvanta_challenge.settle(target,cutoff);
  end if;
  with ranked as (
    select a.*, row_number() over (order by a.score desc,a.correct_ms,a.finished_at,a.alias) as place
    from cyvanta_challenge.attempts a where a.day=target and a.finished_at is not null
      and coalesce(a.qualified,cyvanta_challenge.eligible(a.user_id))
  )
  select coalesce(jsonb_agg(jsonb_build_object('rank',r.place,'alias',replace(left(r.alias::text,13),'-',''),
    'score',r.score,'time_ms',r.correct_ms,'is_you',coalesce(r.user_id=auth.uid(),false),
    'prize_paise',r.prize_paise,'paid',r.paid_at is not null) order by r.place),'[]'::jsonb)
    into board from ranked r;
  return jsonb_build_object('day',target,'leaderboard',board);
end;
$$;

revoke all on function public.cyvanta_daily_challenge_board(smallint) from public, anon, authenticated;
grant execute on function public.cyvanta_daily_challenge_board(smallint) to anon, authenticated;

commit;
