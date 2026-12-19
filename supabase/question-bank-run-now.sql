-- Interview question bank and creator marketplace: database changes to run by hand.
--
-- How to use
--   1. Take a backup first: scripts/backup-database.ps1 (see docs/ops/database-backup.md).
--   2. Run supabase/verify-live-schema.sql (read-only). Any "vault ..." row marked
--      "missing" means an Interview Vault migration is not applied yet: run
--      supabase/migrations/20261213120000_vault_lock_paid_body.sql and then
--      supabase/migrations/20261228120000_vault_protect_columns.sql.
--   3. Paste this whole file into the Supabase SQL editor and run it.
--
-- Each build phase appends its migration below, oldest first. Every block is
-- additive and safe to run again. The app keeps its old behaviour until the
-- tables exist. The database is on the free plan: check its size before running.

-- Interview question bank, phase 1 (Explore). Additive and safe to run again.
--
-- Titles and tags of published questions are public. The answer text and checklist live in
-- question_content, which visitors and signed-in users cannot read at all: only the server
-- (service_role) reads it, after checking the free monthly limit with unlock_question().
--
-- To undo (removes every question and unlock):
--   drop function if exists public.unlock_question(uuid, uuid, integer);
--   drop table if exists public.question_unlocks, public.question_content, public.questions, public.question_companies;

create table if not exists public.question_companies (
  slug text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  name text not null check (char_length(name) between 1 and 80),
  -- Values of jobs.company_key whose open jobs belong on this company's page.
  job_keys text[] not null default '{}' check (cardinality(job_keys) <= 20),
  created_at timestamptz not null default now()
);

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  company_slug text not null references public.question_companies (slug) on delete cascade,
  title text not null check (char_length(title) between 8 and 200),
  role text not null check (char_length(role) between 2 and 80),
  round text not null check (round in ('aptitude', 'coding', 'technical', 'system_design', 'managerial', 'hr')),
  topic text not null check (char_length(topic) between 2 and 60),
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard')),
  experience_level text not null default 'any' check (experience_level in ('fresher', 'experienced', 'any')),
  drive_type text not null default 'any' check (drive_type in ('campus', 'off_campus', 'any')),
  location text check (location is null or char_length(location) between 2 and 80),
  -- 'reported': a candidate was asked this. 'practice': written by WorkGraph. Never mixed.
  label text not null default 'practice' check (label in ('reported', 'practice')),
  status text not null default 'draft' check (status in ('draft', 'published')),
  origin text not null default 'admin' check (origin in ('admin', 'seed')),
  last_reported_on date,
  -- Set only when a person on staff marks the item reviewed.
  reviewed_at timestamptz,
  reviewed_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_slug, role, title),
  constraint questions_practice_never_reported check (label = 'reported' or last_reported_on is null)
);

create index if not exists questions_published_company_idx
  on public.questions (company_slug, role) where status = 'published';

create table if not exists public.question_content (
  question_id uuid primary key references public.questions (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 8000),
  checklist text[] not null default '{}' check (cardinality(checklist) <= 20),
  updated_at timestamptz not null default now()
);

-- One row per question a person opened on their free allowance. Also the monthly count.
create table if not exists public.question_unlocks (
  user_id uuid not null references auth.users (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, question_id)
);

create index if not exists question_unlocks_month_idx on public.question_unlocks (user_id, created_at);

-- ---------------------------------------------------------------- access rules
alter table public.question_companies enable row level security;
alter table public.questions enable row level security;
alter table public.question_content enable row level security;
alter table public.question_unlocks enable row level security;

revoke all on table public.question_companies from public, anon, authenticated;
revoke all on table public.questions from public, anon, authenticated;
revoke all on table public.question_content from public, anon, authenticated;
revoke all on table public.question_unlocks from public, anon, authenticated;

grant select on table public.question_companies to anon, authenticated;
-- Public columns only: not who reviewed it or where it came from.
grant select (
  id, company_slug, title, role, round, topic, difficulty, experience_level, drive_type,
  location, label, status, last_reported_on, created_at, updated_at
) on public.questions to anon, authenticated;
grant select on table public.question_unlocks to authenticated;

grant select, insert, update, delete on table public.question_companies to service_role;
grant select, insert, update, delete on table public.questions to service_role;
grant select, insert, update, delete on table public.question_content to service_role;
grant select, insert, update, delete on table public.question_unlocks to service_role;

drop policy if exists question_companies_public_read on public.question_companies;
create policy question_companies_public_read on public.question_companies
  for select to anon, authenticated using (true);

drop policy if exists questions_public_read on public.questions;
create policy questions_public_read on public.questions
  for select to anon, authenticated using (status = 'published');

-- question_content has no policy on purpose: nobody but the server reads it.

drop policy if exists question_unlocks_own_read on public.question_unlocks;
create policy question_unlocks_own_read on public.question_unlocks
  for select to authenticated using (user_id = auth.uid());

-- ------------------------------------------------------------- the free limit
/**
 * Records one unlock if the month's allowance has room. p_limit is the cap the server worked
 * out for this person (-1 unlimited, which records nothing so a Pass leaves no unlocks behind).
 * The per-user lock stops two requests at once from both taking the last place.
 */
create or replace function public.unlock_question(p_user uuid, p_question uuid, p_limit integer)
returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_month_start timestamptz := date_trunc('month', now() at time zone 'utc') at time zone 'utc';
  v_used integer;
begin
  if p_user is null or p_question is null or p_limit is null then
    return jsonb_build_object('status', 'not_found', 'used', 0);
  end if;
  if not exists (select 1 from public.questions q where q.id = p_question and q.status = 'published') then
    return jsonb_build_object('status', 'not_found', 'used', 0);
  end if;

  perform pg_advisory_xact_lock(hashtextextended('question_unlock:' || p_user::text, 0));

  select count(*) into v_used from public.question_unlocks u
   where u.user_id = p_user and u.created_at >= v_month_start;

  if exists (select 1 from public.question_unlocks u where u.user_id = p_user and u.question_id = p_question) then
    return jsonb_build_object('status', 'already', 'used', v_used);
  end if;
  if p_limit < 0 then
    return jsonb_build_object('status', 'unlimited', 'used', v_used);
  end if;
  if v_used >= p_limit then
    return jsonb_build_object('status', 'limit', 'used', v_used);
  end if;

  insert into public.question_unlocks (user_id, question_id) values (p_user, p_question);
  return jsonb_build_object('status', 'unlocked', 'used', v_used + 1);
end
$$;

revoke all on function public.unlock_question(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.unlock_question(uuid, uuid, integer) to service_role;

-- --------------------------------------- editable limit, when the plan tables exist
do $$
begin
  if to_regclass('public.features') is not null then
    insert into public.features (key, name, description) values
      ('question_unlock', 'Interview questions', 'Open the full text and checklist of a question.')
    on conflict (key) do nothing;
  end if;
  if to_regclass('public.plan_features') is not null then
    insert into public.plan_features (plan_key, feature_key, limit_value, period)
    select v.plan_key, 'question_unlock', v.limit_value, 'month'
      from (values ('free', 5), ('pass_30', -1), ('pass_90', -1), ('pro', -1)) as v(plan_key, limit_value)
      join public.plans p on p.key = v.plan_key
    on conflict (plan_key, feature_key) do nothing;
  end if;
end
$$;
