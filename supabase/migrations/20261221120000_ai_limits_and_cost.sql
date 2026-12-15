-- Rollback (run by hand, only if you must undo this; it removes AI cost history):
--   drop function if exists public.reserve_feature_use(uuid, text, integer, timestamptz);
--   drop function if exists public.ai_spend_since(timestamptz);
--   drop table if exists public.ai_usage;
--   drop table if exists public.ai_pricing;
--   drop table if exists public.ai_settings;
--   delete from public.features where key in ('resume_parse', 'resume_analysis');
--   -- Put the old usage check back (run only if no resume_parse / resume_analysis rows exist):
--   alter table public.feature_usage drop constraint if exists feature_usage_feature_check;
--   alter table public.feature_usage add constraint feature_usage_feature_check
--     check (feature in ('cover_letter', 'tailoring', 'talent_intelligence', 'ats_score', 'resume_report'));
--
-- Founder panel, phase 2: AI limits and cost tracking.
--
-- Additive only. Safe to run twice. Needs the phase 1 migration (the features table) first.
--   * feature_usage may now hold resume_parse and resume_analysis (the check list grows).
--   * ai_usage: one row per AI call: tokens, estimated cost, ok or error. NEVER prompts or resume text.
--   * ai_pricing: price per million tokens, so cost maths is a setting, not code.
--   * ai_settings: one row with the monthly budget, the per-user daily ceiling and the alert level.
--   * reserve_feature_use(): counts and records a use in one step, so two requests at the same
--     moment cannot both pass the limit.
-- Write access: row level security on, NO policy for anon or authenticated, privileges revoked,
-- so only service_role (the server) and the database owner (the SQL editor) can read or write.

-- --------------------------------------------------- feature_usage: new feature keys
alter table public.feature_usage drop constraint if exists feature_usage_feature_check;
alter table public.feature_usage
  add constraint feature_usage_feature_check
  check (feature in (
    'cover_letter', 'tailoring', 'talent_intelligence', 'ats_score', 'resume_report',
    'resume_parse', 'resume_analysis'
  ));

insert into public.features (key, name, description) values
  ('resume_parse', 'Resume parsing', 'Read an uploaded resume into your profile.'),
  ('resume_analysis', 'Resume analysis', 'Advisory feedback on a resume for applicant tracking systems.')
on conflict (key) do nothing;

-- ------------------------------------------------------------------ ai_pricing
create table if not exists public.ai_pricing (
  provider text not null check (char_length(provider) between 1 and 40),
  model text not null check (char_length(model) between 1 and 120),
  input_usd_per_mtok numeric(12, 6) not null check (input_usd_per_mtok >= 0),
  output_usd_per_mtok numeric(12, 6) not null check (output_usd_per_mtok >= 0),
  note text not null default '',
  updated_at timestamptz not null default now(),
  primary key (provider, model)
);

-- Seed price. The owner must confirm current Groq prices at groq.com and edit this row.
insert into public.ai_pricing (provider, model, input_usd_per_mtok, output_usd_per_mtok, note) values
  ('groq', 'openai/gpt-oss-120b', 0.15, 0.60,
   'Starting estimate. Confirm the current price at groq.com/pricing and update this row.')
on conflict (provider, model) do nothing;

-- ----------------------------------------------------------------- ai_settings
create table if not exists public.ai_settings (
  id boolean primary key default true check (id),
  monthly_budget_usd numeric(12, 2) not null default 25 check (monthly_budget_usd >= 0),
  per_user_daily_ceiling integer not null default 150 check (per_user_daily_ceiling >= 1),
  alert_threshold_pct integer not null default 80 check (alert_threshold_pct between 1 and 100),
  updated_at timestamptz not null default now()
);

insert into public.ai_settings (id) values (true) on conflict (id) do nothing;

-- -------------------------------------------------------------------- ai_usage
create table if not exists public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  -- Kept (as null) if the account is deleted, so cost history stays without a person attached.
  user_id uuid references auth.users (id) on delete set null,
  feature text not null check (char_length(feature) between 1 and 64),
  provider text not null default 'groq' check (char_length(provider) between 1 and 40),
  model text not null check (char_length(model) between 1 and 120),
  input_tokens integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  estimated_cost_usd numeric(14, 8) not null default 0 check (estimated_cost_usd >= 0),
  cost_is_estimate boolean not null default true,
  status text not null check (status in ('ok', 'error')),
  error_code text check (error_code is null or char_length(error_code) <= 40),
  created_at timestamptz not null default now()
);

create index if not exists ai_usage_user_idx on public.ai_usage (user_id, created_at desc);
create index if not exists ai_usage_feature_idx on public.ai_usage (feature, created_at desc);
create index if not exists ai_usage_created_idx on public.ai_usage (created_at desc);

comment on table public.ai_usage is
  'One row per AI call. Token counts and cost only. Never store prompts, completions or resume text.';

-- ----------------------------------------------------------- reserve_feature_use
-- Counts this user's uses of a feature since p_since and records one more only if it is
-- still below p_limit. Returns the new row id, or null when the limit is already reached.
-- The advisory lock is per user and feature, so parallel requests line up one behind another.
create or replace function public.reserve_feature_use(
  p_user uuid,
  p_feature text,
  p_limit integer,
  p_since timestamptz
)
returns uuid
language plpgsql
set search_path = public
as $$
declare
  used integer;
  new_id uuid;
begin
  if p_limit is null or p_limit < 1 then
    return null;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_user::text || ':' || p_feature, 0));

  select count(*) into used
    from public.feature_usage
   where user_id = p_user and feature = p_feature and created_at >= p_since;

  if used >= p_limit then
    return null;
  end if;

  insert into public.feature_usage (user_id, feature) values (p_user, p_feature)
  returning id into new_id;
  return new_id;
end;
$$;

-- ---------------------------------------------------------------- ai_spend_since
create or replace function public.ai_spend_since(p_since timestamptz)
returns numeric
language sql
stable
set search_path = public
as $$
  select coalesce(sum(estimated_cost_usd), 0) from public.ai_usage where created_at >= p_since;
$$;

-- ------------------------------------------------- row level security, no policies
alter table public.ai_pricing enable row level security;
alter table public.ai_settings enable row level security;
alter table public.ai_usage enable row level security;

revoke all on table public.ai_pricing from anon, authenticated;
revoke all on table public.ai_settings from anon, authenticated;
revoke all on table public.ai_usage from anon, authenticated;

grant select, insert, update, delete on table public.ai_pricing to service_role;
grant select, insert, update, delete on table public.ai_settings to service_role;
grant select, insert, update, delete on table public.ai_usage to service_role;

revoke all on function public.reserve_feature_use(uuid, text, integer, timestamptz) from public, anon, authenticated;
revoke all on function public.ai_spend_since(timestamptz) from public, anon, authenticated;
grant execute on function public.reserve_feature_use(uuid, text, integer, timestamptz) to service_role;
grant execute on function public.ai_spend_since(timestamptz) to service_role;
