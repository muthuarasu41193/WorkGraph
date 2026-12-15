-- WorkGraph founder panel: run-now bundle.
--
-- BEFORE YOU RUN THIS: export your data first (see docs/ops/founder-panel-runbook.md).
-- The Supabase free plan has no backups. Do not skip the export.
--
-- Safe to run twice: every statement is idempotent. It runs as one transaction, so
-- if any statement fails nothing is changed.
--
-- Each phase appends its migration below, in order. Phase 1 adds the founder roles and access tables.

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
