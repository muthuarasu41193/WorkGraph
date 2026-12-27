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
