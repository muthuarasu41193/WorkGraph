-- Allow resume match reports in the usage ledger. Idempotent.
-- The original constraint lives in 20261024183000_subscription_guard_and_usage.sql and is left as is.

alter table public.feature_usage drop constraint if exists feature_usage_feature_check;
alter table public.feature_usage
  add constraint feature_usage_feature_check
  check (feature in ('cover_letter', 'tailoring', 'talent_intelligence', 'ats_score', 'resume_report'));
