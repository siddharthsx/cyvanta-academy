begin;

create schema cyvanta_challenge;
revoke all on schema cyvanta_challenge from public, anon, authenticated;

create table cyvanta_challenge.schedule (
  singleton boolean primary key default true check (singleton),
  starts_on date
);
insert into cyvanta_challenge.schedule default values;

create table cyvanta_challenge.rounds (
  day smallint primary key check (day between 1 and 30),
  settled boolean not null default false
);
insert into cyvanta_challenge.rounds (day) select generate_series(1,30);

create table cyvanta_challenge.questions (
  day smallint not null references cyvanta_challenge.rounds,
  number smallint not null check (number between 1 and 10),
  topic text not null,
  prompt text not null unique,
  options text[] not null check (array_length(options,1)=4 and array_position(options,null) is null),
  correct smallint not null check (correct between 1 and 4),
  explanation text not null,
  illustration text check (illustration ~ '^assets/images/challenge-[a-z0-9-]+[.]webp$'),
  illustration_alt text,
  illustration_credit text,
  primary key (day,number)
);

create table cyvanta_challenge.attempts (
  day smallint not null references cyvanta_challenge.rounds,
  user_id uuid not null references auth.users,
  alias uuid not null default gen_random_uuid(),
  current_number smallint not null default 1 check (current_number between 1 and 10),
  issued_at timestamptz not null default clock_timestamp(),
  score smallint not null default 0,
  correct_ms integer not null default 0,
  finished_at timestamptz,
  qualified boolean,
  prize_paise integer not null default 0,
  paid_at timestamptz,
  payout_reference text,
  primary key (day,user_id),
  unique (day,alias)
);

create table cyvanta_challenge.answers (
  day smallint not null,
  user_id uuid not null,
  number smallint not null,
  choice smallint check (choice between 1 and 4),
  correct boolean not null,
  elapsed_ms integer not null check (elapsed_ms between 0 and 15000),
  primary key (day,user_id,number),
  foreign key (day,user_id) references cyvanta_challenge.attempts,
  foreign key (day,number) references cyvanta_challenge.questions
);

revoke all on all tables in schema cyvanta_challenge from public, anon, authenticated;
alter table cyvanta_challenge.schedule enable row level security;
alter table cyvanta_challenge.rounds enable row level security;
alter table cyvanta_challenge.questions enable row level security;
alter table cyvanta_challenge.attempts enable row level security;
alter table cyvanta_challenge.answers enable row level security;

create function cyvanta_challenge.eligible(account uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.cyvanta_entitlements e join public.cyvanta_orders o on o.id=e.source_order_id
    where e.user_id=account and e.active and e.product_code='ACADEMY_ALL_ACCESS'
      and o.user_id=account and o.status='paid' and o.amount_paise=49900 and o.currency='INR'
      and o.refund_status='none' and o.razorpay_payment_id is not null and o.paid_at is not null
  );
$$;

-- The round row serializes finalization with submissions. Results are fixed on the
-- first read of a closed round, even if orders are refunded after that review.
create function cyvanta_challenge.settle(target smallint, closes_at timestamptz)
returns void language plpgsql set search_path = '' as $$
declare was_settled boolean;
begin
  if clock_timestamp() < closes_at then return; end if;
  select settled into was_settled from cyvanta_challenge.rounds where day=target for update;
  if was_settled then return; end if;
  update cyvanta_challenge.attempts
  set qualified = finished_at is not null and cyvanta_challenge.eligible(user_id)
  where day=target;
  with top_scores as (
    select user_id, row_number() over (order by correct_ms,finished_at,alias) as place,
      count(*) over () as winners
    from cyvanta_challenge.attempts
    where day=target and qualified and score=(
      select max(score) from cyvanta_challenge.attempts where day=target and qualified
    )
  )
  update cyvanta_challenge.attempts a
  set prize_paise=100000/t.winners + case when t.place<=100000%t.winners then 1 else 0 end
  from top_scores t where a.day=target and a.user_id=t.user_id;
  update cyvanta_challenge.rounds set settled=true where day=target;
end;
$$;

create function public.cyvanta_daily_challenge(
  action text default 'view', round_day smallint default null, question_number smallint default null,
  selected_option smallint default null, launch_date date default null, winner_alias uuid default null,
  payment_reference text default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  account uuid := auth.uid();
  today date := (statement_timestamp() at time zone 'Asia/Kolkata')::date;
  first_day date;
  current_day integer;
  target smallint;
  closes_at timestamptz;
  is_admin boolean;
  eligible boolean;
  pending cyvanta_challenge.attempts%rowtype;
  item cyvanta_challenge.questions%rowtype;
  reply cyvanta_challenge.answers%rowtype;
  deadline timestamptz;
  received_at timestamptz := statement_timestamp();
  valid_choice smallint;
  correct_answer boolean;
  result jsonb;
  board jsonb;
begin
  if account is null then raise exception 'Sign in to continue.' using errcode='42501'; end if;
  select exists(select 1 from auth.users where id=account and email_confirmed_at is not null
    and lower(email)='siddharths0459@gmail.com') into is_admin;
  select starts_on into first_day from cyvanta_challenge.schedule;
  eligible := cyvanta_challenge.eligible(account);

  if action in ('admin','activate','paid') and not is_admin then
    raise exception 'Challenge admin access is required.' using errcode='42501';
  end if;
  if action='activate' then
    if launch_date is null or launch_date<=today or launch_date>today+365 then
      raise exception 'Choose a start date from tomorrow through the next year (IST).';
    end if;
    if (select count(*) from cyvanta_challenge.questions)<>300 then raise exception 'All 300 questions are required.'; end if;
    update cyvanta_challenge.schedule set starts_on=launch_date where singleton and starts_on is null;
    if not found then raise exception 'The season already has a start date.'; end if;
    first_day:=launch_date;
    action:='admin';
  end if;

  current_day:=case when first_day is null then null else today-first_day+1 end;
  if action='admin' then
    target:=coalesce(round_day,least(30,greatest(1,coalesce(current_day,1)))::smallint);
    if target not between 1 and 30 then raise exception 'Invalid challenge day.'; end if;
    if first_day is not null then
      closes_at:=((first_day+target)::timestamp at time zone 'Asia/Kolkata');
      perform cyvanta_challenge.settle(target,closes_at);
    end if;
    return jsonb_build_object('start_date',first_day,'day',target,'current_day',current_day,
      'question_count',(select count(*) from cyvanta_challenge.questions),
      'questions',(select coalesce(jsonb_agg(to_jsonb(q) order by q.number),'[]'::jsonb) from cyvanta_challenge.questions q where q.day=target),
      'attempts',(select count(*) from cyvanta_challenge.attempts where day=target),
      'finished',(select count(*) from cyvanta_challenge.attempts where day=target and finished_at is not null),
      'winners',(select coalesce(jsonb_agg(jsonb_build_object(
        'alias',a.alias,'email',u.email,'score',a.score,'time_ms',a.correct_ms,'prize_paise',a.prize_paise,
        'paid_at',a.paid_at,'payout_reference',a.payout_reference) order by a.correct_ms,a.finished_at,a.alias),'[]'::jsonb)
        from cyvanta_challenge.attempts a join auth.users u on u.id=a.user_id where a.day=target and a.prize_paise>0));
  end if;
  if action='paid' then
    if payment_reference is null or char_length(btrim(payment_reference)) not between 3 and 120 then
      raise exception 'Enter the completed payment reference.';
    end if;
    update cyvanta_challenge.attempts set paid_at=clock_timestamp(), payout_reference=btrim(payment_reference)
    where day=round_day and alias=winner_alias and prize_paise>0 and paid_at is null;
    if not found then raise exception 'There is no unpaid prize for that winner.'; end if;
    return jsonb_build_object('paid',true);
  end if;
  if action not in ('view','board','start','answer','next') or action is null then raise exception 'Invalid challenge action.'; end if;

  result:=jsonb_build_object('eligible',eligible,'is_admin',is_admin,'start_date',first_day,'current_day',current_day);
  if not eligible then return result || jsonb_build_object('status','ineligible'); end if;
  if first_day is null or current_day<1 then return result || jsonb_build_object('status','scheduled'); end if;

  target:=coalesce(round_day,least(30,current_day)::smallint);
  if target<1 or target>least(30,current_day) then raise exception 'That round is unavailable.'; end if;
  closes_at:=((first_day+target)::timestamp at time zone 'Asia/Kolkata');
  result:=result||jsonb_build_object('day',target,'closes_at',closes_at);
  if action in ('view','board') then
    perform cyvanta_challenge.settle(target,closes_at);
    with ranked as (
      select a.*, row_number() over (order by a.score desc,a.correct_ms,a.finished_at,a.alias) as display_rank
      from cyvanta_challenge.attempts a where a.day=target and a.finished_at is not null
        and coalesce(a.qualified,cyvanta_challenge.eligible(a.user_id))
    )
    select coalesce(jsonb_agg(jsonb_build_object('rank',r.display_rank,'alias',replace(left(r.alias::text,13),'-',''),
      'score',r.score,'time_ms',r.correct_ms,'is_you',r.user_id=account,'prize_paise',r.prize_paise,
      'paid',r.paid_at is not null) order by r.display_rank),'[]'::jsonb)
    into board from ranked r where r.display_rank<=30 or r.user_id=account or r.prize_paise>0;
    result:=result||jsonb_build_object('leaderboard',board);
    if action='board' or clock_timestamp()>=closes_at then
      return result||jsonb_build_object('status',case when clock_timestamp()>=closes_at then 'closed' else 'open' end);
    end if;
  end if;

  if action in ('start','answer','next') then
    perform 1 from cyvanta_challenge.rounds where day=target for share;
    if target<>current_day or clock_timestamp()>=closes_at then raise exception 'This round has closed.'; end if;
  end if;
  if action='start' then
    if closes_at-clock_timestamp()<interval '150 seconds' then raise exception 'The round is closing. Try tomorrow.'; end if;
    insert into cyvanta_challenge.attempts (day,user_id) values(target,account) on conflict do nothing;
  end if;

  select * into pending from cyvanta_challenge.attempts where day=target and user_id=account for update;
  if not found then
    if action='view' then return result||jsonb_build_object('status','ready'); end if;
    raise exception 'Start the round first.';
  end if;
  result:=result||jsonb_build_object('score',pending.score,'time_ms',pending.correct_ms);
  if action in ('answer','next') and question_number is distinct from pending.current_number then
    raise exception 'That question is no longer active. Refresh the round.';
  end if;

  select * into reply from cyvanta_challenge.answers
    where day=target and user_id=account and number=pending.current_number;
  if action='next' then
    if not found then raise exception 'Answer the current question first.'; end if;
    if pending.finished_at is not null then return result||jsonb_build_object('status','finished'); end if;
    update cyvanta_challenge.attempts set current_number=current_number+1,issued_at=clock_timestamp()
      where day=target and user_id=account returning * into pending;
    reply:=null;
  end if;
  select * into strict item from cyvanta_challenge.questions where day=target and number=pending.current_number;
  deadline:=least(pending.issued_at+interval '15 seconds',closes_at);

  if action='answer' and reply.number is null then
    if selected_option is not null and selected_option not between 1 and 4 then raise exception 'Choose one of the four answers.'; end if;
    if selected_option is null and received_at<deadline then raise exception 'There is still time to answer.'; end if;
    valid_choice:=case when received_at<deadline and received_at>=pending.issued_at then selected_option end;
    correct_answer:=coalesce(valid_choice=item.correct,false);
    insert into cyvanta_challenge.answers(day,user_id,number,choice,correct,elapsed_ms)
      values(target,account,pending.current_number,valid_choice,correct_answer,
        least(15000,greatest(0,floor(extract(epoch from (received_at-pending.issued_at))*1000)::integer)))
      returning * into reply;
    update cyvanta_challenge.attempts set score=score+correct_answer::integer,
      correct_ms=correct_ms+case when correct_answer then reply.elapsed_ms else 0 end,
      finished_at=case when current_number=10 then clock_timestamp() else null end
      where day=target and user_id=account returning * into pending;
  end if;

  result:=result||jsonb_build_object('number',item.number,'prompt',item.prompt,'options',item.options,
    'topic',item.topic,'illustration',item.illustration,'illustration_alt',item.illustration_alt,
    'illustration_credit',item.illustration_credit,'score',pending.score,'time_ms',pending.correct_ms,'finished',pending.finished_at is not null);
  if reply.number is not null then
    return result||jsonb_build_object('status','answered','choice',reply.choice,'correct_option',item.correct,
      'correct',reply.correct,'explanation',item.explanation);
  end if;
  return result||jsonb_build_object('status','question','remaining_ms',
    greatest(0,floor(extract(epoch from (deadline-clock_timestamp()))*1000)::integer));
end;
$$;

revoke all on all functions in schema cyvanta_challenge from public, anon, authenticated;
revoke all on function public.cyvanta_daily_challenge(text,smallint,smallint,smallint,date,uuid,text) from public, anon, authenticated;
grant execute on function public.cyvanta_daily_challenge(text,smallint,smallint,smallint,date,uuid,text) to authenticated;
commit;
