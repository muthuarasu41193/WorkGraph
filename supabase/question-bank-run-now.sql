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

-- Interview question bank, phase 2 (Contribute). Additive and safe to run again.
-- Needs the phase 1 migration (20261229120000_question_bank.sql) first.
--
-- Everything a person sends stays private: no visitor or signed-in user has any access to these
-- tables. Only the server (service_role) reads and writes them. Nothing reaches the public
-- questions table except through approve_debrief() or review_sightings(), which staff trigger.
--
-- To undo:
--   drop function if exists public.submit_debrief(uuid, jsonb, integer, integer),
--     public.approve_debrief(uuid, uuid, text, text, text, jsonb, integer), public.reject_debrief(uuid, uuid, text),
--     public.record_sighting(uuid, uuid, integer), public.review_sightings(uuid, uuid, boolean),
--     public.request_company(uuid, text, text, integer), public.file_takedown(uuid, uuid, text, text, text, integer);
--   drop table if exists public.takedown_requests, public.question_company_requests,
--     public.question_sightings, public.question_rewards, public.question_submissions;
--   (then run the phase 1 file again to restore the older unlock_question)

-- ------------------------------------------------------------------ submissions
create table if not exists public.question_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  company_name text not null check (char_length(company_name) between 1 and 80),
  role text not null check (char_length(role) between 2 and 80),
  interview_month date not null,
  experience_level text not null default 'any' check (experience_level in ('fresher', 'experienced', 'any')),
  drive_type text not null default 'any' check (drive_type in ('campus', 'off_campus', 'any')),
  result text check (result is null or result in ('offer', 'no_offer', 'waiting', 'withdrew')),
  -- What the person wrote, with emails, phone numbers and links already removed.
  items jsonb not null check (jsonb_typeof(items) = 'array' and octet_length(items::text) <= 60000),
  -- The tidied suggestion staff start from. Never published on its own.
  tidied jsonb not null check (jsonb_typeof(tidied) = 'array' and octet_length(tidied::text) <= 80000),
  risk_flags text[] not null default '{}' check (cardinality(risk_flags) <= 20),
  attestation_version text not null check (char_length(attestation_version) between 1 and 60),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  review_note text check (review_note is null or char_length(review_note) <= 500),
  reviewed_at timestamptz,
  reviewed_by uuid,
  created_at timestamptz not null default now()
);

create index if not exists question_submissions_queue_idx on public.question_submissions (status, created_at);
create index if not exists question_submissions_user_idx on public.question_submissions (user_id, created_at);

-- One row per reward. The unique submission makes approval pay out at most once.
create table if not exists public.question_rewards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  submission_id uuid unique references public.question_submissions (id) on delete set null,
  kind text not null check (kind in ('pass_days', 'unlocks')),
  amount integer not null check (amount between 1 and 100),
  created_at timestamptz not null default now()
);

create index if not exists question_rewards_user_idx on public.question_rewards (user_id, created_at);

-- "I got this too". Counts only after a staff member approves it.
create table if not exists public.question_sightings (
  user_id uuid not null references auth.users (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  primary key (user_id, question_id)
);

create table if not exists public.question_company_requests (
  user_id uuid not null references auth.users (id) on delete cascade,
  company_key text not null check (char_length(company_key) between 1 and 80),
  company_name text not null check (char_length(company_name) between 1 and 80),
  created_at timestamptz not null default now(),
  primary key (user_id, company_key)
);

create table if not exists public.takedown_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  question_id uuid references public.questions (id) on delete set null,
  reason text not null check (reason in ('confidential', 'personal_data', 'copyright', 'wrong', 'other')),
  details text not null check (char_length(details) between 10 and 4000),
  contact_email text not null check (char_length(contact_email) between 3 and 200),
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  resolution_note text check (resolution_note is null or char_length(resolution_note) <= 500),
  resolved_at timestamptz,
  resolved_by uuid,
  created_at timestamptz not null default now()
);

create index if not exists takedown_requests_open_idx on public.takedown_requests (status, created_at);

-- A published question can now come from a candidate's debrief.
alter table public.questions drop constraint if exists questions_origin_check;
alter table public.questions add constraint questions_origin_check check (origin in ('admin', 'seed', 'debrief'));

-- Which allowance paid for an unlock: the free month, or one earned by contributing.
alter table public.question_unlocks add column if not exists source text not null default 'free';
alter table public.question_unlocks drop constraint if exists question_unlocks_source_check;
alter table public.question_unlocks add constraint question_unlocks_source_check check (source in ('free', 'bonus'));

-- ---------------------------------------------------------------- access rules
alter table public.question_submissions enable row level security;
alter table public.question_rewards enable row level security;
alter table public.question_sightings enable row level security;
alter table public.question_company_requests enable row level security;
alter table public.takedown_requests enable row level security;

-- No policies on purpose: only the server reads these.
revoke all on table public.question_submissions from public, anon, authenticated;
revoke all on table public.question_rewards from public, anon, authenticated;
revoke all on table public.question_sightings from public, anon, authenticated;
revoke all on table public.question_company_requests from public, anon, authenticated;
revoke all on table public.takedown_requests from public, anon, authenticated;

grant select, insert, update, delete on table public.question_submissions to service_role;
grant select, insert, update, delete on table public.question_rewards to service_role;
grant select, insert, update, delete on table public.question_sightings to service_role;
grant select, insert, update, delete on table public.question_company_requests to service_role;
grant select, insert, update, delete on table public.takedown_requests to service_role;

-- ------------------------------------------------------ unlocks, with earned ones
/** Same as phase 1, plus: past the free limit, an unlock earned by contributing is used. */
create or replace function public.unlock_question(p_user uuid, p_question uuid, p_limit integer)
returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_month_start timestamptz := date_trunc('month', now() at time zone 'utc') at time zone 'utc';
  v_used integer;
  v_bonus integer;
  v_source text := 'free';
begin
  if p_user is null or p_question is null or p_limit is null then
    return jsonb_build_object('status', 'not_found', 'used', 0);
  end if;
  if not exists (select 1 from public.questions q where q.id = p_question and q.status = 'published') then
    return jsonb_build_object('status', 'not_found', 'used', 0);
  end if;

  perform pg_advisory_xact_lock(hashtextextended('question_unlock:' || p_user::text, 0));

  select count(*) into v_used from public.question_unlocks u
   where u.user_id = p_user and u.created_at >= v_month_start and u.source = 'free';

  if exists (select 1 from public.question_unlocks u where u.user_id = p_user and u.question_id = p_question) then
    return jsonb_build_object('status', 'already', 'used', v_used);
  end if;
  if p_limit < 0 then
    return jsonb_build_object('status', 'unlimited', 'used', v_used);
  end if;
  if v_used >= p_limit then
    select coalesce((select sum(r.amount) from public.question_rewards r where r.user_id = p_user and r.kind = 'unlocks'), 0)
         - (select count(*) from public.question_unlocks u where u.user_id = p_user and u.source = 'bonus')
      into v_bonus;
    if v_bonus <= 0 then
      return jsonb_build_object('status', 'limit', 'used', v_used);
    end if;
    v_source := 'bonus';
  end if;

  insert into public.question_unlocks (user_id, question_id, source) values (p_user, p_question, v_source);
  return jsonb_build_object('status', 'unlocked', 'used', v_used + (v_source = 'free')::integer);
end
$$;

revoke all on function public.unlock_question(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.unlock_question(uuid, uuid, integer) to service_role;

-- --------------------------------------------------------------------- submitting
create or replace function public.submit_debrief(p_user uuid, p_row jsonb, p_pending_cap integer, p_daily_cap integer)
returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_id uuid;
begin
  if p_user is null then
    return jsonb_build_object('status', 'invalid');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('debrief:' || p_user::text, 0));
  if (select count(*) from public.question_submissions s where s.user_id = p_user and s.status = 'pending') >= p_pending_cap
     or (select count(*) from public.question_submissions s
          where s.user_id = p_user and s.created_at > now() - interval '24 hours') >= p_daily_cap
     or (select count(*) from public.question_submissions s where s.created_at > now() - interval '24 hours') >= 200 then
    return jsonb_build_object('status', 'too_many');
  end if;
  -- No row: only asking whether there is room, before any AI cost is spent.
  if p_row is null then
    return jsonb_build_object('status', 'ok');
  end if;

  insert into public.question_submissions (
    user_id, company_name, role, interview_month, experience_level, drive_type, result,
    items, tidied, risk_flags, attestation_version
  ) values (
    p_user,
    p_row->>'company_name',
    p_row->>'role',
    (p_row->>'interview_month')::date,
    p_row->>'experience_level',
    p_row->>'drive_type',
    p_row->>'result',
    p_row->'items',
    p_row->'tidied',
    array(select jsonb_array_elements_text(coalesce(p_row->'risk_flags', '[]'::jsonb))),
    p_row->>'attestation_version'
  ) returning id into v_id;

  return jsonb_build_object('status', 'ok', 'id', v_id);
end
$$;

-- --------------------------------------------------------------------- reviewing
/**
 * The only way a debrief becomes public. p_items is what the staff member approved:
 * [{title, body, round, topic, difficulty}]. A title that matches a published Reported
 * question of the same company and role counts as another report of it.
 * The first reward is 7 days of Pass, each later one 10 unlocks, at most p_reward_cap a month.
 */
create or replace function public.approve_debrief(
  p_submission uuid,
  p_reviewer uuid,
  p_company_slug text,
  p_company_name text,
  p_role text,
  p_items jsonb,
  p_reward_cap integer
)
returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_sub public.question_submissions%rowtype;
  v_item jsonb;
  v_existing uuid;
  v_id uuid;
  v_ids uuid[] := '{}';
  v_month date;
  v_reward text := 'none';
  v_paid boolean := false;
begin
  if p_submission is null or p_reviewer is null or p_items is null or p_role is null
     or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 15 then
    return jsonb_build_object('status', 'invalid');
  end if;

  select * into v_sub from public.question_submissions s where s.id = p_submission for update;
  if not found then
    return jsonb_build_object('status', 'not_found');
  end if;
  if v_sub.status <> 'pending' then
    return jsonb_build_object('status', 'already');
  end if;
  v_month := date_trunc('month', v_sub.interview_month)::date;

  -- Refuse before writing anything: these titles belong to a draft or a Practice question.
  if exists (
    select 1 from jsonb_array_elements(p_items) i
      join public.questions q
        on q.company_slug = p_company_slug and lower(q.role) = lower(p_role)
       and lower(q.title) = lower(i->>'title')
     where q.label <> 'reported' or q.status <> 'published'
  ) then
    return jsonb_build_object('status', 'duplicate_title');
  end if;

  insert into public.question_companies (slug, name) values (p_company_slug, p_company_name)
    on conflict (slug) do nothing;

  for v_item in select * from jsonb_array_elements(p_items) loop
    select q.id into v_existing from public.questions q
     where q.company_slug = p_company_slug and lower(q.role) = lower(p_role)
       and lower(q.title) = lower(v_item->>'title')
     limit 1;
    if found then
      update public.questions
         set last_reported_on = greatest(coalesce(last_reported_on, v_month), v_month), updated_at = now()
       where id = v_existing;
      v_ids := v_ids || v_existing;
    else
      insert into public.questions (
        company_slug, title, role, round, topic, difficulty, experience_level, drive_type,
        label, status, origin, last_reported_on, reviewed_at, reviewed_by
      ) values (
        p_company_slug, v_item->>'title', p_role, v_item->>'round', v_item->>'topic', v_item->>'difficulty',
        v_sub.experience_level, v_sub.drive_type, 'reported', 'published', 'debrief', v_month, now(), p_reviewer
      ) returning id into v_id;
      insert into public.question_content (question_id, body) values (v_id, v_item->>'body');
      v_ids := v_ids || v_id;
    end if;
  end loop;

  update public.question_submissions
     set status = 'approved', reviewed_at = now(), reviewed_by = p_reviewer
   where id = p_submission;

  perform pg_advisory_xact_lock(hashtextextended('question_reward:' || v_sub.user_id::text, 0));
  if (select count(*) from public.question_rewards r
       where r.user_id = v_sub.user_id
         and r.created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc') < p_reward_cap then
    -- Someone already on a paid Pass gets unlocks to keep: a 7 day Pass would add nothing.
    if to_regclass('public.profiles') is not null then
      begin
        execute 'select exists (select 1 from public.profiles p where p.id = $1
                   and p.subscription_tier in (''premium'', ''pro'')
                   and (p.subscription_expires_at is null or p.subscription_expires_at > now()))'
          into v_paid using v_sub.user_id;
      exception when undefined_column then
        v_paid := false;
      end;
    end if;
    if v_paid or to_regclass('public.access_grants') is null
       or exists (select 1 from public.question_rewards r where r.user_id = v_sub.user_id) then
      v_reward := 'unlocks';
      insert into public.question_rewards (user_id, submission_id, kind, amount)
        values (v_sub.user_id, p_submission, 'unlocks', 10);
    else
      v_reward := 'pass_days';
      insert into public.question_rewards (user_id, submission_id, kind, amount)
        values (v_sub.user_id, p_submission, 'pass_days', 7);
      insert into public.access_grants (user_id, kind, scope_type, scope_key, expires_at, reason, granted_by)
        values (v_sub.user_id, 'allow', 'plan', 'premium', now() + interval '7 days',
                'First approved interview report', p_reviewer);
    end if;
  end if;

  return jsonb_build_object('status', 'approved', 'question_ids', to_jsonb(v_ids), 'reward', v_reward);
end
$$;

create or replace function public.reject_debrief(p_submission uuid, p_reviewer uuid, p_note text)
returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
begin
  update public.question_submissions
     set status = 'rejected', items = '[]', tidied = '[]', review_note = p_note,
         reviewed_at = now(), reviewed_by = p_reviewer
   where id = p_submission and status = 'pending';
  return jsonb_build_object('status', case when found then 'rejected' else 'not_found' end);
end
$$;

-- ----------------------------------------------------------------- "I got this too"
create or replace function public.record_sighting(p_user uuid, p_question uuid, p_daily_cap integer)
returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if p_user is null or not exists (
    select 1 from public.questions q where q.id = p_question and q.status = 'published' and q.label = 'reported'
  ) then
    return jsonb_build_object('status', 'not_found');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('sighting:' || p_user::text, 0));
  if exists (select 1 from public.question_sightings s where s.user_id = p_user and s.question_id = p_question) then
    return jsonb_build_object('status', 'already');
  end if;
  if (select count(*) from public.question_sightings s
       where s.user_id = p_user and s.created_at > now() - interval '24 hours') >= p_daily_cap then
    return jsonb_build_object('status', 'too_many');
  end if;
  insert into public.question_sightings (user_id, question_id) values (p_user, p_question);
  return jsonb_build_object('status', 'ok');
end
$$;

/** Staff accept or refuse every waiting tap on one question. The date moves to the newest month tapped. */
create or replace function public.review_sightings(p_question uuid, p_reviewer uuid, p_approve boolean)
returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_latest date;
  v_count integer;
begin
  if p_reviewer is null or p_approve is null then
    return jsonb_build_object('status', 'invalid');
  end if;
  with changed as (
    update public.question_sightings
       set status = case when p_approve then 'approved' else 'rejected' end
     where question_id = p_question and status = 'pending'
    returning created_at
  )
  select date_trunc('month', max(created_at) at time zone 'utc')::date, count(*) into v_latest, v_count from changed;
  if v_count = 0 then
    return jsonb_build_object('status', 'not_found');
  end if;
  if p_approve then
    update public.questions
       set last_reported_on = greatest(coalesce(last_reported_on, v_latest), v_latest), updated_at = now()
     where id = p_question and label = 'reported';
  end if;
  return jsonb_build_object('status', 'ok', 'count', v_count);
end
$$;

-- ----------------------------------------------------- company requests, takedowns
create or replace function public.request_company(p_user uuid, p_key text, p_name text, p_daily_cap integer)
returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if p_user is null then
    return jsonb_build_object('status', 'invalid');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('company_request:' || p_user::text, 0));
  if exists (select 1 from public.question_company_requests r where r.user_id = p_user and r.company_key = p_key) then
    return jsonb_build_object('status', 'already');
  end if;
  if (select count(*) from public.question_company_requests r
       where r.user_id = p_user and r.created_at > now() - interval '24 hours') >= p_daily_cap
     or (select count(*) from public.question_company_requests r
          where r.created_at > now() - interval '24 hours') >= 500 then
    return jsonb_build_object('status', 'too_many');
  end if;
  insert into public.question_company_requests (user_id, company_key, company_name) values (p_user, p_key, p_name);
  return jsonb_build_object('status', 'ok');
end
$$;

/**
 * Anyone may file. An unknown question id is kept as no id, so the complaint is never lost.
 * At most 200 a day from people with no account, so a flood cannot fill the database;
 * signed-in people are not counted against it, and the page also gives an email.
 */
create or replace function public.file_takedown(
  p_user uuid,
  p_question uuid,
  p_reason text,
  p_details text,
  p_email text,
  p_daily_cap integer
)
returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('takedown:' || lower(p_email), 0));
  if (select count(*) from public.takedown_requests t
       where lower(t.contact_email) = lower(p_email) and t.created_at > now() - interval '24 hours') >= p_daily_cap
     or (p_user is null and (select count(*) from public.takedown_requests t
          where t.user_id is null and t.created_at > now() - interval '24 hours') >= 200) then
    return jsonb_build_object('status', 'too_many');
  end if;
  insert into public.takedown_requests (user_id, question_id, reason, details, contact_email)
    values (p_user, (select q.id from public.questions q where q.id = p_question), p_reason, p_details, p_email);
  return jsonb_build_object('status', 'ok');
end
$$;

-- ------------------------------------------------------------------- retention
/** Removes what is no longer needed. The privacy page states these periods. */
create or replace function public.purge_question_bank()
returns void
language plpgsql
set search_path = public, pg_temp
as $$
begin
  delete from public.question_submissions
   where status = 'rejected' and reviewed_at < now() - interval '30 days';
  update public.question_submissions set items = '[]', tidied = '[]'
   where status = 'approved' and reviewed_at < now() - interval '180 days' and items <> '[]'::jsonb;
  delete from public.takedown_requests
   where status <> 'open' and resolved_at < now() - interval '1 year';
end
$$;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('question-bank-purge', '17 3 * * *', 'select public.purge_question_bank()');
  end if;
end
$$;

revoke all on function public.purge_question_bank() from public, anon, authenticated;
grant execute on function public.purge_question_bank() to service_role;
revoke all on function public.submit_debrief(uuid, jsonb, integer, integer) from public, anon, authenticated;
revoke all on function public.approve_debrief(uuid, uuid, text, text, text, jsonb, integer) from public, anon, authenticated;
revoke all on function public.reject_debrief(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.record_sighting(uuid, uuid, integer) from public, anon, authenticated;
revoke all on function public.review_sightings(uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function public.request_company(uuid, text, text, integer) from public, anon, authenticated;
revoke all on function public.file_takedown(uuid, uuid, text, text, text, integer) from public, anon, authenticated;
grant execute on function public.submit_debrief(uuid, jsonb, integer, integer) to service_role;
grant execute on function public.approve_debrief(uuid, uuid, text, text, text, jsonb, integer) to service_role;
grant execute on function public.reject_debrief(uuid, uuid, text) to service_role;
grant execute on function public.record_sighting(uuid, uuid, integer) to service_role;
grant execute on function public.review_sightings(uuid, uuid, boolean) to service_role;
grant execute on function public.request_company(uuid, text, text, integer) to service_role;
grant execute on function public.file_takedown(uuid, uuid, text, text, text, integer) to service_role;

-- Proof of what each Interview Vault seller accepted. Written only by the server;
-- a seller can read their own rows. The record outlives the guide and the account.
-- Additive and safe to run again.

create table if not exists public.vault_seller_agreements (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid references auth.users (id) on delete set null,
  seller_email text,
  guide_id uuid not null,
  terms_version text not null,
  attestation_version text not null,
  terms_text text not null,
  terms_sha256 text not null,
  accepted_at timestamptz not null default now(),
  ip_address text,
  user_agent text
);

create index if not exists vault_seller_agreements_seller_idx
  on public.vault_seller_agreements (seller_id, accepted_at desc);

alter table public.vault_seller_agreements enable row level security;

revoke all on public.vault_seller_agreements from public, anon, authenticated;
grant select on public.vault_seller_agreements to authenticated;
grant select, insert, update on public.vault_seller_agreements to service_role;

drop policy if exists vault_seller_agreements_select_own on public.vault_seller_agreements;
create policy vault_seller_agreements_select_own
  on public.vault_seller_agreements for select
  to authenticated
  using (auth.uid() = seller_id);

-- Interview question bank, phase 4 (Practice and pay). Additive and safe to run again.
-- Needs the phase 1 migration (20261229120000_question_bank.sql) first.
--
-- countdowns: which free Countdowns a person has used. practice_attempts: one row per answer
-- feedback, for the monthly cap. Neither stores the answer or the feedback. Company Sprint needs
-- no table: it is read from payments.
--
-- To undo:
--   drop function if exists public.claim_countdown(uuid, text, integer);
--   drop function if exists public.reserve_practice_attempt(uuid, uuid, text, integer);
--   drop table if exists public.countdowns, public.practice_attempts;

create table if not exists public.countdowns (
  user_id uuid not null references auth.users (id) on delete cascade,
  countdown_key text not null check (char_length(countdown_key) between 1 and 260),
  created_at timestamptz not null default now(),
  primary key (user_id, countdown_key)
);

create table if not exists public.practice_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  -- Which allowance paid for it: the free month, a Company Sprint, or a Pass.
  source text not null check (source in ('free', 'sprint', 'paid')),
  created_at timestamptz not null default now()
);

create index if not exists practice_attempts_month_idx on public.practice_attempts (user_id, created_at);

alter table public.countdowns enable row level security;
alter table public.practice_attempts enable row level security;

revoke all on table public.countdowns from public, anon, authenticated;
revoke all on table public.practice_attempts from public, anon, authenticated;
grant select on table public.countdowns to authenticated;
grant select on table public.practice_attempts to authenticated;
grant select, insert, update, delete on table public.countdowns to service_role;
grant select, insert, update, delete on table public.practice_attempts to service_role;

drop policy if exists countdowns_own_read on public.countdowns;
create policy countdowns_own_read on public.countdowns
  for select to authenticated using (user_id = auth.uid());

drop policy if exists practice_attempts_own_read on public.practice_attempts;
create policy practice_attempts_own_read on public.practice_attempts
  for select to authenticated using (user_id = auth.uid());

/** Takes one of this month's free Countdowns, once per key. p_limit -1 means no limit. */
create or replace function public.claim_countdown(p_user uuid, p_key text, p_limit integer)
returns text
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_month_start timestamptz := date_trunc('month', now() at time zone 'utc') at time zone 'utc';
  v_used integer;
begin
  if p_user is null or p_key is null or p_limit is null then
    return 'limit';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('countdown:' || p_user::text, 0));
  if exists (select 1 from public.countdowns c where c.user_id = p_user and c.countdown_key = p_key) then
    return 'already';
  end if;
  select count(*) into v_used from public.countdowns c
   where c.user_id = p_user and c.created_at >= v_month_start;
  if p_limit >= 0 and v_used >= p_limit then
    return 'limit';
  end if;
  insert into public.countdowns (user_id, countdown_key) values (p_user, p_key);
  return 'claimed';
end
$$;

/** Holds one answer-feedback slot before the AI call. Null when the month's cap is used up. */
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
    -- Free and Pass use share one count a month.
    select count(*) into v_used from public.practice_attempts a
     where a.user_id = p_user and a.created_at >= v_month_start and a.source <> 'sprint';
    -- Interview Vault AI practice, once installed, comes off the same monthly number.
    if to_regclass('public.vault_ai_uses') is not null then
      v_used := v_used + (select count(*) from public.vault_ai_uses u
        where u.user_id = p_user and u.created_at >= v_month_start);
    end if;
  end if;
  if p_limit >= 0 and v_used >= p_limit then
    return null;
  end if;
  insert into public.practice_attempts (user_id, question_id, source)
    values (p_user, p_question, p_source) returning id into v_id;
  return v_id;
end
$$;

revoke all on function public.claim_countdown(uuid, text, integer) from public, anon, authenticated;
revoke all on function public.reserve_practice_attempt(uuid, uuid, text, integer) from public, anon, authenticated;
grant execute on function public.claim_countdown(uuid, text, integer) to service_role;
grant execute on function public.reserve_practice_attempt(uuid, uuid, text, integer) to service_role;

-- --------------------------------------- editable limits, when the plan tables exist
do $$
begin
  if to_regclass('public.features') is not null then
    insert into public.features (key, name, description) values
      ('countdown', 'Interview countdown', 'Open a day-by-day interview plan.'),
      ('practice_feedback', 'Answer feedback', 'Get feedback on a typed practice answer.')
    on conflict (key) do nothing;
  end if;
  if to_regclass('public.plan_features') is not null then
    insert into public.plan_features (plan_key, feature_key, limit_value, period)
    select v.plan_key, v.feature_key, v.limit_value, 'month'
      from (values
        ('free', 'countdown', 1), ('pass_30', 'countdown', -1), ('pass_90', 'countdown', -1), ('pro', 'countdown', -1),
        ('free', 'practice_feedback', 2), ('pass_30', 'practice_feedback', 100),
        ('pass_90', 'practice_feedback', 100), ('pro', 'practice_feedback', 100)
      ) as v(plan_key, feature_key, limit_value)
      join public.plans p on p.key = v.plan_key
    on conflict (plan_key, feature_key) do nothing;
  end if;
end
$$;

-- Interview question bank, phase 5 (Grow). Additive and safe to run again.
-- Needs nothing from earlier phases except auth.users and public.applications.
--
-- reminder_prefs / reminder_sends: opt-in reminder emails, one row per consenting person and one row
--   per reminder sent (so none is sent twice).
-- ambassadors / ambassador_referrals: campus ambassador applications, and which sign-up came
--   through which ambassador's link. Nothing is paid out by this migration or by the app.
-- user_devices / register_device(): a short list of the browsers an account has used lately.
-- All of it is read and written by the server with the service role; nobody else has access.
--
-- To undo:
--   drop function if exists public.register_device(uuid, text, integer);
--   drop table if exists public.user_devices, public.ambassador_referrals, public.ambassadors,
--     public.reminder_sends, public.reminder_prefs;

create table if not exists public.reminder_prefs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  enabled boolean not null default false,
  consented_at timestamptz,
  -- Secret in the unsubscribe link. Long, random, never shown to anyone but its owner by email.
  unsubscribe_token text not null unique
    default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
  updated_at timestamptz not null default now()
);

create table if not exists public.reminder_sends (
  user_id uuid not null references auth.users (id) on delete cascade,
  application_id uuid not null,
  days_before integer not null check (days_before between 0 and 30),
  sent_at timestamptz not null default now(),
  primary key (user_id, application_id, days_before)
);

create table if not exists public.ambassadors (
  user_id uuid primary key references auth.users (id) on delete cascade,
  code text not null unique check (code ~ '^[A-Z0-9]{8}$'),
  college text not null check (char_length(college) between 2 and 120),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users (id) on delete set null
);

create table if not exists public.ambassador_referrals (
  referred_user_id uuid primary key references auth.users (id) on delete cascade,
  code text not null references public.ambassadors (code) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists ambassador_referrals_code_idx on public.ambassador_referrals (code);

create table if not exists public.user_devices (
  user_id uuid not null references auth.users (id) on delete cascade,
  device_hash text not null check (char_length(device_hash) between 16 and 128),
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  primary key (user_id, device_hash)
);

alter table public.reminder_prefs enable row level security;
alter table public.reminder_sends enable row level security;
alter table public.ambassadors enable row level security;
alter table public.ambassador_referrals enable row level security;
alter table public.user_devices enable row level security;

revoke all on table public.reminder_prefs, public.reminder_sends, public.ambassadors,
  public.ambassador_referrals, public.user_devices from public, anon, authenticated;
grant select, insert, update, delete on table public.reminder_prefs, public.reminder_sends,
  public.ambassadors, public.ambassador_referrals, public.user_devices to service_role;

/**
 * Notes this browser against the account. Browsers not seen for 30 days stop counting. Returns
 * 'ok' (seen before or room for one more) or 'limit'. p_limit below 1 means no limit.
 */
create or replace function public.register_device(p_user uuid, p_hash text, p_limit integer)
returns text
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_count integer;
begin
  if p_user is null or p_hash is null or p_limit is null then
    return 'limit';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('device:' || p_user::text, 0));
  update public.user_devices set last_seen = now() where user_id = p_user and device_hash = p_hash;
  if found then
    return 'ok';
  end if;
  delete from public.user_devices where user_id = p_user and last_seen < now() - interval '30 days';
  select count(*) into v_count from public.user_devices where user_id = p_user;
  if p_limit >= 1 and v_count >= p_limit then
    return 'limit';
  end if;
  insert into public.user_devices (user_id, device_hash) values (p_user, p_hash);
  return 'ok';
end
$$;

revoke all on function public.register_device(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.register_device(uuid, text, integer) to service_role;

-- Guide studio: the guide type, the seller's free summary, and price bands held by
-- the database too (a seller can write price_inr through the Supabase API).
-- Guides already published keep their price: the check runs only when a guide is
-- created, its price or type changes, or it becomes published. The numbers match
-- lib/vault/price-bands.ts. Additive and safe to run again.
--
-- To undo: drop trigger if exists vault_experiences_price_band on public.vault_experiences;

alter table public.vault_experiences
  add column if not exists guide_type text not null default 'full_guide',
  add column if not exists preview_summary text not null default '';

alter table public.vault_experiences drop constraint if exists vault_experiences_guide_type_check;
alter table public.vault_experiences
  add constraint vault_experiences_guide_type_check check (guide_type in ('single_round', 'full_guide'));

alter table public.vault_experiences drop constraint if exists vault_experiences_preview_summary_check;
alter table public.vault_experiences
  add constraint vault_experiences_preview_summary_check check (char_length(preview_summary) <= 600);

grant select (guide_type, preview_summary) on public.vault_experiences to anon, authenticated;
grant insert (guide_type, preview_summary) on public.vault_experiences to authenticated;
grant update (guide_type, preview_summary) on public.vault_experiences to authenticated;

-- A buyer's update rights covered whole rows, so a review could be moved onto
-- another sale and a refund request onto another purchase. Only the fields the app
-- changes stay writable.
revoke update on public.vault_reviews from public, anon, authenticated;
grant update (rating, comment) on public.vault_reviews to authenticated;
revoke update on public.vault_refund_requests from public, anon, authenticated;
grant update (contributor_response, contributor_responded_at, updated_at)
  on public.vault_refund_requests to authenticated;

-- A seller can write the guide body directly; stop shapes and sizes that would
-- break or stall the public pages. Checked only when the body is written.
create or replace function public.vault_guard_body()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.rounds_data is not distinct from old.rounds_data
       and new.questions_html is not distinct from old.questions_html
       and new.tips_html is not distinct from old.tips_html then
      return new;
    end if;
  end if;
  if jsonb_typeof(new.rounds_data) <> 'array'
     or octet_length(new.rounds_data::text) > 2000000
     or octet_length(new.questions_html) > 500000
     or octet_length(new.tips_html) > 500000 then
    raise exception 'This guide is too long to save' using errcode = '23514';
  end if;
  return new;
end
$$;

drop trigger if exists vault_experiences_body_guard on public.vault_experiences;
create trigger vault_experiences_body_guard
  before insert or update on public.vault_experiences
  for each row execute function public.vault_guard_body();

-- Proven: 10 or more different paying buyers (refunds left out), and 5 or more of
-- their ratings averaging 4.5 or better.
create or replace function public.vault_seller_is_proven(p_seller uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_buyers integer;
  v_ratings integer;
  v_rating numeric;
begin
  with sales as (
    select p.id, p.buyer_id, p.experience_id
    from public.vault_purchases p
    join public.vault_experiences e on e.id = p.experience_id
    where e.seller_id = p_seller
      and p.payment_status = 'verified'
      and p.amount_inr > 0
      and not exists (
        select 1 from public.vault_refund_requests r
        where r.purchase_id = p.id and r.status in ('approved', 'refunded')
      )
      and not exists (
        select 1 from public.payments y
        where y.provider_payment_id = p.payment_reference and y.status = 'refunded'
      )
  ),
  rated as (
    select v.rating
    from public.vault_reviews v
    join sales s on s.id = v.purchase_id and s.buyer_id = v.user_id and s.experience_id = v.experience_id
    where v.hidden_at is null
  )
  select (select count(distinct buyer_id) from sales),
         (select count(*) from rated),
         (select avg(rating) from rated)
    into v_buyers, v_ratings, v_rating;
  return v_buyers >= 10 and v_ratings >= 5 and coalesce(v_rating, 0) >= 4.5;
end
$$;

revoke all on function public.vault_seller_is_proven(uuid) from public, anon, authenticated;
grant execute on function public.vault_seller_is_proven(uuid) to service_role;

create or replace function public.vault_guard_price_band()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_min integer := 199;
  v_max integer := 999;
begin
  if tg_op = 'UPDATE' then
    if old.status::text = 'published' and new.guide_type is distinct from old.guide_type then
      raise exception 'The type of a published guide cannot change' using errcode = '23514';
    end if;
    if new.price_inr is not distinct from old.price_inr
       and new.guide_type is not distinct from old.guide_type
       and not (new.status::text = 'published' and old.status::text <> 'published') then
      return new;
    end if;
  end if;

  if new.guide_type = 'single_round' then
    v_min := 99;
    v_max := 199;
  elsif new.price_inr > v_max then
    if public.vault_seller_is_proven(new.seller_id) then
      v_max := 1999;
    end if;
  end if;

  if new.price_inr < v_min or new.price_inr > v_max then
    raise exception 'The price for this guide type must be between % and % rupees', v_min, v_max
      using errcode = '23514';
  end if;
  return new;
end
$$;

drop trigger if exists vault_experiences_price_band on public.vault_experiences;
create trigger vault_experiences_price_band
  before insert or update on public.vault_experiences
  for each row execute function public.vault_guard_price_band();

notify pgrst, 'reload schema';
