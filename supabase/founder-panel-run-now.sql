-- WorkGraph founder panel: run-now bundle.
--
-- BEFORE YOU RUN THIS: export your data first (see docs/ops/founder-panel-runbook.md).
-- The Supabase free plan has no backups. Do not skip the export.
--
-- Safe to run twice: every statement is idempotent. It runs as one transaction, so
-- if any statement fails nothing is changed.
--
-- Each phase appends its migration below, in order. Phase 1 adds the founder roles and access tables; phase 2 adds AI limits and cost tracking.

begin;

-- ===== PHASE MIGRATIONS (appended in order by each phase) =====

-- ---- 20261220120000_founder_roles_and_access.sql (phase 1) ----

-- Rollback (run by hand, only if you must undo this; it removes role, grant and audit data):
--   drop table if exists public.admin_audit_log;
--   drop table if exists public.access_grants;
--   drop table if exists public.account_status;
--   drop table if exists public.features;
--   drop table if exists public.staff_roles;
--   drop function if exists public.guard_last_founder();
--   drop function if exists public.block_audit_log_changes();
--
-- Founder panel, phase 1: who is staff, who is suspended, which features exist,
-- manual access grants and an append-only audit log.
--
-- Additive only. Safe to run twice. Nothing here changes an existing table.
--
-- Write access: every table below has row level security on and NO policy for
-- anon or authenticated, and all privileges are revoked from them, so only
-- service_role (the server) and the database owner (the SQL editor) can write.
-- Roles are never a column on profiles because users can edit their own profile.

-- ---------------------------------------------------------------- staff_roles
create table if not exists public.staff_roles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('founder', 'admin', 'support')),
  granted_by uuid,
  created_at timestamptz not null default now()
);

-- The last founder cannot be deleted or demoted. AFTER row trigger: it runs once
-- the whole statement has applied, so removing every founder in one statement fails too.
create or replace function public.guard_last_founder()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.role = 'founder'
     and (tg_op = 'DELETE' or new.role is distinct from 'founder')
     and not exists (select 1 from public.staff_roles where role = 'founder') then
    raise exception 'last_founder_locked'
      using errcode = 'P0001',
            hint = 'There must always be at least one founder. Add another founder first.';
  end if;
  return null;
end;
$$;

drop trigger if exists staff_roles_guard_last_founder on public.staff_roles;
create trigger staff_roles_guard_last_founder
  after update or delete on public.staff_roles
  for each row execute function public.guard_last_founder();

-- One cheap lookup is needed on every check: "is there any founder".
create index if not exists staff_roles_founder_idx
  on public.staff_roles (role) where role = 'founder';

-- ------------------------------------------------------------- account_status
create table if not exists public.account_status (
  user_id uuid primary key references auth.users (id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'suspended')),
  reason text check (reason is null or char_length(reason) <= 500),
  updated_by uuid,
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------------- features
create table if not exists public.features (
  key text primary key check (key ~ '^[a-z][a-z0-9_]{1,63}$'),
  name text not null,
  description text not null default '',
  enabled boolean not null default true,
  ai_credit_cost integer not null default 0 check (ai_credit_cost >= 0),
  created_at timestamptz not null default now()
);

insert into public.features (key, name, description) values
  ('cover_letter', 'Cover letters', 'Generate a cover letter from your resume.'),
  ('tailoring', 'Resume tailoring', 'Tailor your resume to one job.'),
  ('resume_report', 'Resume match report', 'Check your resume against a job posting.'),
  ('ats_score', 'ATS score', 'Score a resume for applicant tracking systems.'),
  ('talent_intelligence', 'Talent intelligence', 'Hidden-opportunity and talent insights.')
on conflict (key) do nothing;

-- ---------------------------------------------------------------- access_grants
create table if not exists public.access_grants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('allow', 'deny')),
  scope_type text not null check (scope_type in ('feature', 'plan')),
  scope_key text not null check (char_length(scope_key) between 1 and 64),
  expires_at timestamptz,
  reason text check (reason is null or char_length(reason) <= 500),
  granted_by uuid,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create index if not exists access_grants_user_active_idx
  on public.access_grants (user_id) where revoked_at is null;

-- ------------------------------------------------------------ admin_audit_log
create table if not exists public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null,
  action text not null check (char_length(action) between 1 and 80),
  target_user_id uuid,
  -- Metadata only. Never resume text, documents or prompts.
  details jsonb not null default '{}'::jsonb
    check (jsonb_typeof(details) = 'object' and octet_length(details::text) <= 8000),
  created_at timestamptz not null default now()
);

create index if not exists admin_audit_log_created_idx
  on public.admin_audit_log (created_at desc);
create index if not exists admin_audit_log_target_idx
  on public.admin_audit_log (target_user_id, created_at desc);

-- Append-only: nobody edits or removes history, not even the service role.
create or replace function public.block_audit_log_changes()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'audit_log_append_only'
    using errcode = 'P0001';
end;
$$;

drop trigger if exists admin_audit_log_no_row_change on public.admin_audit_log;
create trigger admin_audit_log_no_row_change
  before update or delete on public.admin_audit_log
  for each row execute function public.block_audit_log_changes();

drop trigger if exists admin_audit_log_no_truncate on public.admin_audit_log;
create trigger admin_audit_log_no_truncate
  before truncate on public.admin_audit_log
  for each statement execute function public.block_audit_log_changes();

-- ------------------------------------------------- row level security, no policies
alter table public.staff_roles enable row level security;
alter table public.account_status enable row level security;
alter table public.features enable row level security;
alter table public.access_grants enable row level security;
alter table public.admin_audit_log enable row level security;

revoke all on table public.staff_roles from anon, authenticated;
revoke all on table public.account_status from anon, authenticated;
revoke all on table public.features from anon, authenticated;
revoke all on table public.access_grants from anon, authenticated;
revoke all on table public.admin_audit_log from anon, authenticated;

grant select, insert, update, delete on table public.staff_roles to service_role;
grant select, insert, update, delete on table public.account_status to service_role;
grant select, insert, update, delete on table public.features to service_role;
grant select, insert, update, delete on table public.access_grants to service_role;
grant select, insert on table public.admin_audit_log to service_role;

-- ---- 20261221120000_ai_limits_and_cost.sql (phase 2) ----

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

-- ===== Phase 3: 20261222120000_admin_panel_v1.sql =====

-- Rollback (run by hand, only if you must undo this; it removes the internal notes):
--   drop table if exists public.admin_notes;
--   drop index if exists public.profiles_created_at_idx;
--   drop index if exists public.admin_audit_log_actor_idx;
--   drop index if exists public.admin_audit_log_action_idx;
--   drop index if exists public.access_grants_active_plan_idx;
--   drop index if exists public.account_status_suspended_idx;
--
-- Founder panel, phase 3: internal notes about a user, plus the indexes the admin
-- screens need so searches and counts stay cheap on the free database.
--
-- Additive only. Safe to run twice. Nothing here changes existing rows.
-- Needs the phase 1 migration first (admin_audit_log, access_grants, account_status).
--
-- Write access: admin_notes has row level security on and NO policy for anon or
-- authenticated, and all privileges are revoked from them, so only service_role
-- (the server) and the database owner (the SQL editor) can read or write it.

-- ---------------------------------------------------------------- admin_notes
create table if not exists public.admin_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  author_id uuid not null,
  -- Internal note typed by staff. The admin screen warns against pasting resume text.
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists admin_notes_user_idx
  on public.admin_notes (user_id, created_at desc);

alter table public.admin_notes enable row level security;
revoke all on table public.admin_notes from anon, authenticated;
grant select, insert on table public.admin_notes to service_role;

-- --------------------------------------------------------------------- indexes
-- Signups in the last 7 and 30 days, and newest-first user lists.
create index if not exists profiles_created_at_idx
  on public.profiles (created_at desc);

-- Audit log filters by actor and by action.
create index if not exists admin_audit_log_actor_idx
  on public.admin_audit_log (actor_id, created_at desc);
create index if not exists admin_audit_log_action_idx
  on public.admin_audit_log (action, created_at desc);

-- Counting complimentary Pass grants and listing suspended accounts.
create index if not exists access_grants_active_plan_idx
  on public.access_grants (scope_type, kind) where revoked_at is null;
create index if not exists account_status_suspended_idx
  on public.account_status (user_id) where status = 'suspended';

-- ===== Phase 4: 20261223120000_plans_and_features.sql =====

-- Rollback (run by hand, only if you must undo this; it removes plan and limit edits):
--   drop table if exists public.plan_features;
--   drop table if exists public.plans;
--
-- Founder panel, phase 4: plans, prices and per-plan feature limits that the admin
-- panel can edit. The code keeps built-in defaults and uses them whenever these
-- tables are missing, so running this changes nothing until someone edits a row.
--
-- Additive only. Safe to run twice. Seeds copy today's built-in values:
--   free (limits from LIMITS), pass_30 ($3.99, 30 days), pass_90 ($8.99, 90 days),
--   pro (a profile flag, not purchasable).
-- Changing a plan never touches profiles.subscription_expires_at, so a plan edit
-- cannot shorten a Pass someone already paid for.
--
-- Write access: row level security on, NO policy for anon or authenticated, all
-- privileges revoked from them. Only service_role (the server) writes.
-- Needs the phase 1 and phase 2 migrations first (features).

-- ---------------------------------------------------------------------- plans
create table if not exists public.plans (
  key text primary key check (key ~ '^[a-z][a-z0-9_]{1,31}$'),
  name text not null check (char_length(name) between 1 and 80),
  description text not null default '' check (char_length(description) <= 500),
  -- free: no purchase. premium: a Pass bought through Razorpay. pro: profile flag only.
  tier text not null check (tier in ('free', 'premium', 'pro')),
  price_usd_cents integer not null default 0 check (price_usd_cents between 0 and 100000),
  duration_days integer check (duration_days is null or duration_days between 1 and 3650),
  visible boolean not null default true,
  active boolean not null default false,
  sort integer not null default 0 check (sort between -1000 and 1000),
  -- Rupee amounts this plan charged before a price edit, so open orders still verify.
  previous_amounts_paise integer[] not null default '{}'
    check (cardinality(previous_amounts_paise) <= 20),
  updated_by uuid,
  updated_at timestamptz not null default now(),
  -- A purchasable plan needs a real price and a length.
  constraint plans_purchasable_check check (
    not active or tier <> 'premium' or (price_usd_cents >= 100 and duration_days is not null)
  )
);

insert into public.plans
  (key, name, description, tier, price_usd_cents, duration_days, visible, active, sort, previous_amounts_paise)
values
  ('free', 'Free', 'Enough to search, track, and try the AI tools without a card.', 'free', 0, null, true, false, 0, '{}'),
  ('pass_30', 'WorkGraph Pass, 30 days', '30-day Pass, paid once.', 'premium', 399, 30, true, true, 10, '{29900}'),
  ('pass_90', 'WorkGraph Pass, 90 days', '90-day Pass, paid once.', 'premium', 899, 90, true, true, 20, '{69900}'),
  ('pro', 'Pro', 'A profile flag for people who need longer access. Not sold here.', 'pro', 0, null, true, false, 30, '{}')
on conflict (key) do nothing;

-- ---------------------------------------------------------------- plan_features
create table if not exists public.plan_features (
  plan_key text not null references public.plans (key) on delete cascade,
  feature_key text not null references public.features (key) on delete cascade,
  -- -1 unlimited, 0 not included, otherwise uses allowed per period.
  limit_value integer not null check (limit_value between -1 and 1000000),
  period text not null default 'month' check (period in ('month', 'day', 'none')),
  updated_by uuid,
  updated_at timestamptz not null default now(),
  primary key (plan_key, feature_key)
);

insert into public.plan_features (plan_key, feature_key, limit_value, period) values
  ('free', 'cover_letter', 3, 'month'),
  ('free', 'tailoring', 2, 'month'),
  ('free', 'resume_report', 5, 'month'),
  ('free', 'resume_parse', 20, 'month'),
  ('free', 'resume_analysis', 20, 'month'),
  ('free', 'ats_score', 20, 'month'),
  ('free', 'talent_intelligence', 10, 'month'),
  ('pass_30', 'cover_letter', -1, 'month'),
  ('pass_30', 'tailoring', -1, 'month'),
  ('pass_30', 'resume_report', -1, 'month'),
  ('pass_30', 'resume_parse', -1, 'month'),
  ('pass_30', 'resume_analysis', -1, 'month'),
  ('pass_30', 'ats_score', -1, 'month'),
  ('pass_30', 'talent_intelligence', -1, 'month'),
  ('pass_90', 'cover_letter', -1, 'month'),
  ('pass_90', 'tailoring', -1, 'month'),
  ('pass_90', 'resume_report', -1, 'month'),
  ('pass_90', 'resume_parse', -1, 'month'),
  ('pass_90', 'resume_analysis', -1, 'month'),
  ('pass_90', 'ats_score', -1, 'month'),
  ('pass_90', 'talent_intelligence', -1, 'month'),
  ('pro', 'cover_letter', -1, 'month'),
  ('pro', 'tailoring', -1, 'month'),
  ('pro', 'resume_report', -1, 'month'),
  ('pro', 'resume_parse', -1, 'month'),
  ('pro', 'resume_analysis', -1, 'month'),
  ('pro', 'ats_score', -1, 'month'),
  ('pro', 'talent_intelligence', -1, 'month')
on conflict (plan_key, feature_key) do nothing;

-- ------------------------------------------------- row level security, no policies
alter table public.plans enable row level security;
alter table public.plan_features enable row level security;

revoke all on table public.plans from anon, authenticated;
revoke all on table public.plan_features from anon, authenticated;

grant select, insert, update on table public.plans to service_role;
grant select, insert, update on table public.plan_features to service_role;

-- ===== Phase 5: 20261224120000_payment_webhook_events_and_refunds.sql =====

-- Rollback (run by hand, only if you must undo this; it removes the webhook event log and refund records):
--   drop table if exists public.payment_webhook_events;
--   alter table public.payments drop column if exists refunded_at;
--   alter table public.payments drop column if exists refund_amount_paise;
--   alter table public.payments drop constraint if exists payments_status_check;
--   alter table public.payments add constraint payments_status_check check (status in ('created', 'paid', 'failed'));
--   (the last line fails if a row already has the status 'refunded'; fix those rows first)
--
-- Founder panel, phase 5: a log of Razorpay webhook events (each event id once), refund
-- bookkeeping on payments, and the new payment status 'refunded'.
--
-- Additive only. Safe to run twice. Nothing is updated or deleted. The code keeps working
-- before this runs: while payment_webhook_events is missing, the webhook behaves as before
-- (only successful payments are handled).
--
-- The log stores the event id, its type and a hash of the body. It never stores the body,
-- so no card, UPI, email or phone data lands here.
-- Write access: row level security on, NO policy for anon or authenticated, all privileges
-- revoked from them. Only service_role (the server) reads and writes.

create table if not exists public.payment_webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'razorpay' check (provider in ('razorpay')),
  event_id text not null check (char_length(event_id) between 1 and 200),
  event_type text not null check (char_length(event_type) between 1 and 100),
  payload_hash text not null check (payload_hash ~ '^[0-9a-f]{64}$'),
  -- received: seen, not finished (also set again while a retry is processed)
  -- processed: acted on. ignored: nothing to do. failed: we answered 500, the provider retries.
  status text not null default 'received' check (status in ('received', 'processed', 'ignored', 'failed')),
  received_at timestamptz not null default now(),
  processed_at timestamptz
);

create unique index if not exists payment_webhook_events_provider_event_key
  on public.payment_webhook_events (provider, event_id);

create index if not exists payment_webhook_events_received_idx
  on public.payment_webhook_events (received_at desc);

-- The payments table exists on the live site. If it somehow does not, this part is skipped
-- instead of failing the whole run (the webhook then keeps working in legacy mode).
do $$
begin
  if to_regclass('public.payments') is null then
    raise warning 'public.payments does not exist; refund columns were not added.';
    return;
  end if;

  alter table public.payments add column if not exists refunded_at timestamptz;
  alter table public.payments add column if not exists refund_amount_paise integer
    check (refund_amount_paise is null or refund_amount_paise >= 0);

  alter table public.payments drop constraint if exists payments_status_check;
  alter table public.payments
    add constraint payments_status_check
    check (status in ('created', 'paid', 'failed', 'refunded'));

  create index if not exists payments_status_created_idx
    on public.payments (status, created_at desc);
end $$;

alter table public.payment_webhook_events enable row level security;

revoke all on table public.payment_webhook_events from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update on table public.payment_webhook_events to service_role;
  end if;
end $$;

-- ===== Phase 6: 20261225120000_business_cost_assumptions.sql =====

-- Rollback (run by hand, only if you must undo this; it removes the saved cost assumptions):
--   drop table if exists public.business_cost_assumptions;
--   drop index if exists public.payments_status_created_idx;
--   drop index if exists public.feature_usage_created_idx;
--
-- Founder panel, phase 6: business dashboard settings.
--
-- Additive only. Safe to run twice. Nothing is updated or deleted.
--   * business_cost_assumptions: ONE row with the numbers the dashboard uses for ESTIMATES
--     (payment fee percent, fixed fee in rupees, USD to INR rate). Only the founder can edit it,
--     through the admin panel (audited). Until this runs, the dashboard uses built-in defaults.
--   * two indexes so the dashboard's date-window reads do not scan whole tables.
-- Write access: row level security on, NO policy for anon or authenticated, privileges revoked.
-- Only service_role (the server) reads and writes.

create table if not exists public.business_cost_assumptions (
  id boolean primary key default true check (id),
  payment_fee_percent numeric(6, 3) not null default 2.36 check (payment_fee_percent >= 0 and payment_fee_percent <= 20),
  payment_fixed_fee_inr numeric(10, 2) not null default 0 check (payment_fixed_fee_inr >= 0 and payment_fixed_fee_inr <= 1000),
  usd_inr_rate numeric(10, 4) not null default 95 check (usd_inr_rate >= 1 and usd_inr_rate <= 1000),
  -- Staff metadata, deliberately not a foreign key (it is not user-owned data).
  updated_by uuid,
  updated_at timestamptz not null default now()
);

insert into public.business_cost_assumptions (id) values (true) on conflict (id) do nothing;

alter table public.business_cost_assumptions enable row level security;
revoke all on table public.business_cost_assumptions from anon, authenticated;
grant select, insert, update on table public.business_cost_assumptions to service_role;

-- Date-window indexes (only when the table exists).
do $$
begin
  if to_regclass('public.payments') is not null then
    create index if not exists payments_status_created_idx on public.payments (status, created_at desc);
  end if;
  if to_regclass('public.feature_usage') is not null then
    create index if not exists feature_usage_created_idx on public.feature_usage (created_at desc);
  end if;
end $$;

-- ===== FOUNDER SEEDING (added in Phase 1; edit before running) =====

-- EDIT BEFORE RUNNING: replace YOUR_LOGIN_EMAIL with the email you log in with.
-- Adds you as founder. Safe to run twice. If the email matches no user, nothing is added
-- and a warning is shown.
insert into public.staff_roles (user_id, role, granted_by)
select id, 'founder', id from auth.users where email = 'YOUR_LOGIN_EMAIL'
on conflict (user_id) do nothing;

do $$
begin
  if not exists (select 1 from public.staff_roles where role = 'founder') then
    raise warning 'No founder was seeded. Replace YOUR_LOGIN_EMAIL with your login email and run again.';
  end if;
end $$;

commit;
