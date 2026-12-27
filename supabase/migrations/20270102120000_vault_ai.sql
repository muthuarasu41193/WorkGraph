-- Interview Vault, AI practice. Additive and safe to run again.
-- Needs the question bank (questions, practice_attempts) and the vault tables, which the live
-- database already has. There are no database backups: export the database before running this.
--
-- vault_ai_uses: one row per use of the monthly AI allowance, and whether the result was useful.
-- vault_mock_sessions: a mock interview's settings and which questions it asks.
-- vault_ai_results: points covered and missed for one answer. The answer itself is never stored.
-- A person reads their own rows only. Nothing writes from a browser: the server writes after
-- checking that the person can open the question.
--
-- It also replaces reserve_practice_attempt so that question bank feedback and the Vault AI
-- count against the same monthly number.
--
-- To undo (removes everyone's practice history; then re-run the question bank function):
--   drop function if exists public.reserve_vault_ai_use(uuid, text, integer);
--   drop table if exists public.vault_ai_results, public.vault_mock_sessions, public.vault_ai_uses;

create table if not exists public.vault_ai_uses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('feedback', 'coach', 'mock')),
  useful boolean,
  created_at timestamptz not null default now()
);

create table if not exists public.vault_mock_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  use_id uuid references public.vault_ai_uses (id) on delete set null,
  settings jsonb not null,
  -- Which questions, never their text.
  questions jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.vault_ai_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('bank', 'guide')),
  experience_id uuid references public.vault_experiences (id) on delete cascade,
  question_id text not null check (char_length(question_id) between 1 and 60),
  topic text not null default '' check (char_length(topic) <= 200),
  session_id uuid references public.vault_mock_sessions (id) on delete cascade,
  position integer check (position between 0 and 20),
  state text not null check (state in ('pending', 'done', 'skipped', 'failed')),
  covered jsonb not null default '[]',
  missed jsonb not null default '[]',
  created_at timestamptz not null default now(),
  constraint vault_ai_results_guide_matches_kind check ((kind = 'guide') = (experience_id is not null)),
  -- One answer per mock question, however many requests arrive at once.
  constraint vault_ai_results_one_per_position unique (session_id, position)
);

create index if not exists vault_ai_uses_month_idx on public.vault_ai_uses (user_id, created_at);
create index if not exists vault_mock_sessions_user_idx on public.vault_mock_sessions (user_id, created_at desc);
create index if not exists vault_ai_results_user_idx on public.vault_ai_results (user_id, created_at desc);

alter table public.vault_ai_uses enable row level security;
alter table public.vault_mock_sessions enable row level security;
alter table public.vault_ai_results enable row level security;

revoke all on table public.vault_ai_uses, public.vault_mock_sessions, public.vault_ai_results
  from public, anon, authenticated;
grant select on table public.vault_ai_uses, public.vault_mock_sessions, public.vault_ai_results to authenticated;
grant select, insert, update, delete on table public.vault_ai_uses, public.vault_mock_sessions, public.vault_ai_results
  to service_role;

drop policy if exists vault_ai_uses_own_read on public.vault_ai_uses;
create policy vault_ai_uses_own_read on public.vault_ai_uses
  for select to authenticated using (user_id = auth.uid());
drop policy if exists vault_mock_sessions_own_read on public.vault_mock_sessions;
create policy vault_mock_sessions_own_read on public.vault_mock_sessions
  for select to authenticated using (user_id = auth.uid());
drop policy if exists vault_ai_results_own_read on public.vault_ai_results;
create policy vault_ai_results_own_read on public.vault_ai_results
  for select to authenticated using (user_id = auth.uid());

-- Holds one use before the AI call. Null when this month's number is used up. -1 is no cap.
create or replace function public.reserve_vault_ai_use(p_user uuid, p_kind text, p_limit integer)
returns uuid
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_month_start timestamptz := date_trunc('month', now() at time zone 'utc') at time zone 'utc';
  v_used integer;
  v_id uuid;
begin
  if p_user is null or p_kind is null or p_limit is null then
    return null;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('practice:' || p_user::text, 0));
  select (select count(*) from public.vault_ai_uses u where u.user_id = p_user and u.created_at >= v_month_start)
       + (select count(*) from public.practice_attempts a
           where a.user_id = p_user and a.created_at >= v_month_start and a.source <> 'sprint')
    into v_used;
  if p_limit >= 0 and v_used >= p_limit then
    return null;
  end if;
  insert into public.vault_ai_uses (user_id, kind) values (p_user, p_kind) returning id into v_id;
  return v_id;
end
$$;

-- As in the question bank SQL, with free and Pass use now counting Vault AI uses too.
create or replace function public.reserve_practice_attempt(p_user uuid, p_question uuid, p_source text, p_limit integer)
returns uuid
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_month_start timestamptz := date_trunc('month', now() at time zone 'utc') at time zone 'utc';
  v_used integer;
  v_id uuid;
begin
  if p_user is null or p_question is null or p_source is null or p_limit is null then
    return null;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('practice:' || p_user::text, 0));
  if p_source = 'sprint' then
    -- Each company's Sprint has its own count, over the 30 days a Sprint lasts.
    select count(*) into v_used from public.practice_attempts a
      join public.questions q on q.id = a.question_id
     where a.user_id = p_user and a.source = 'sprint' and a.created_at >= now() - interval '30 days'
       and q.company_slug = (select company_slug from public.questions where id = p_question);
  else
    select (select count(*) from public.practice_attempts a
             where a.user_id = p_user and a.created_at >= v_month_start and a.source <> 'sprint')
         + (select count(*) from public.vault_ai_uses u where u.user_id = p_user and u.created_at >= v_month_start)
      into v_used;
  end if;
  if p_limit >= 0 and v_used >= p_limit then
    return null;
  end if;
  insert into public.practice_attempts (user_id, question_id, source)
    values (p_user, p_question, p_source) returning id into v_id;
  return v_id;
end
$$;

revoke all on function public.reserve_vault_ai_use(uuid, text, integer) from public, anon, authenticated;
revoke all on function public.reserve_practice_attempt(uuid, uuid, text, integer) from public, anon, authenticated;
grant execute on function public.reserve_vault_ai_use(uuid, text, integer) to service_role;
grant execute on function public.reserve_practice_attempt(uuid, uuid, text, integer) to service_role;
