-- Cyvanta SOC Arena: durable, user-scoped attempt storage.
-- Apply after the existing academy migrations. The browser is not trusted for entitlement decisions.
create table if not exists public.cyvanta_soc_arena_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  incident_id text not null,
  template_ids text[] not null default '{}',
  seed text not null,
  difficulty text not null check (difficulty in ('BEGINNER','INTERMEDIATE','ADVANCED')),
  analyst_classification text not null,
  analyst_response text not null,
  analyst_notes text not null check (char_length(analyst_notes) between 40 and 12000),
  selected_evidence text[] not null default '{}',
  inspected_consoles text[] not null default '{}',
  client_score integer check (client_score between 0 and 100),
  submitted_at timestamptz not null default now(),
  unique(user_id, incident_id)
);
create index if not exists cyvanta_soc_arena_attempts_user_time_idx
  on public.cyvanta_soc_arena_attempts(user_id, submitted_at desc);
alter table public.cyvanta_soc_arena_attempts enable row level security;
drop policy if exists "read own SOC Arena attempts" on public.cyvanta_soc_arena_attempts;
create policy "read own SOC Arena attempts" on public.cyvanta_soc_arena_attempts
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "insert own SOC Arena attempts" on public.cyvanta_soc_arena_attempts;
create policy "insert own SOC Arena attempts" on public.cyvanta_soc_arena_attempts
  for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "update own SOC Arena attempts" on public.cyvanta_soc_arena_attempts;
create policy "update own SOC Arena attempts" on public.cyvanta_soc_arena_attempts
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
revoke all on public.cyvanta_soc_arena_attempts from anon;
grant select, insert, update on public.cyvanta_soc_arena_attempts to authenticated;
comment on column public.cyvanta_soc_arena_attempts.client_score is 'Untrusted client-side training score; do not use for certification, payments, entitlements or high-stakes decisions.';
