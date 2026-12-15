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
