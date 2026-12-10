-- Resume match engine (phase 4). Idempotent.
-- job_requirement_sets: items extracted from a catalog job posting, shared across users, no user data.
--   Pasted postings are never stored here. Server (service role) only.
-- match_reports: one stored result per user, resume and posting. The user may read and delete
--   their own; only the server writes, so a score cannot be forged from the browser.

create table if not exists public.job_requirement_sets (
  content_hash text primary key,
  items jsonb not null,
  model text not null,
  prompt_version text not null,
  created_at timestamptz not null default now()
);

alter table public.job_requirement_sets drop constraint if exists job_requirement_sets_items_array;
alter table public.job_requirement_sets
  add constraint job_requirement_sets_items_array
  check (jsonb_typeof(items) = 'array');

alter table public.job_requirement_sets drop constraint if exists job_requirement_sets_items_size;
alter table public.job_requirement_sets
  add constraint job_requirement_sets_items_size
  check (pg_column_size(items) <= 65536);

comment on table public.job_requirement_sets is
  'Items extracted from a catalog job posting, keyed by a hash of the normalised text. Shared, no user data.';

alter table public.job_requirement_sets enable row level security;

revoke all on table public.job_requirement_sets from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update on table public.job_requirement_sets to service_role;
  end if;
end $$;

create table if not exists public.match_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  resume_document_id uuid not null references public.resume_documents (id) on delete cascade,
  job_id text,
  requirement_hash text not null,
  resume_hash text not null,
  score integer not null,
  breakdown jsonb not null,
  scorer_version text not null,
  created_at timestamptz not null default now(),
  constraint match_reports_score_range check (score between 0 and 100),
  constraint match_reports_breakdown_object check (jsonb_typeof(breakdown) = 'object'),
  constraint match_reports_breakdown_size check (pg_column_size(breakdown) <= 65536),
  constraint match_reports_cache_key unique (user_id, resume_hash, requirement_hash, scorer_version)
);

create index if not exists match_reports_user_created on public.match_reports (user_id, created_at desc);

comment on table public.match_reports is
  'Resume match results a user has already received. Score and breakdown are computed by code.';

alter table public.match_reports enable row level security;

drop policy if exists match_reports_select_own on public.match_reports;
create policy match_reports_select_own
  on public.match_reports for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists match_reports_delete_own on public.match_reports;
create policy match_reports_delete_own
  on public.match_reports for delete
  to authenticated
  using (auth.uid() = user_id);

revoke all on table public.match_reports from public, anon;
grant select, delete on table public.match_reports to authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete on table public.match_reports to service_role;
  end if;
end $$;
