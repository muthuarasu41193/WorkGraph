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
