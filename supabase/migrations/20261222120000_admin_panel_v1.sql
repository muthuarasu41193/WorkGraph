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
