-- Saved job preferences, one row per user. Idempotent.
-- The JSON is the stored part of careerPreferencesSchema; resume fields stay on profiles.
-- Owner-only RLS.

create table if not exists public.job_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  preferences jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.job_preferences drop constraint if exists job_preferences_object;
alter table public.job_preferences
  add constraint job_preferences_object
  check (jsonb_typeof(preferences) = 'object');

alter table public.job_preferences drop constraint if exists job_preferences_size;
alter table public.job_preferences
  add constraint job_preferences_size
  check (pg_column_size(preferences) <= 16384);

comment on table public.job_preferences is
  'Job preferences per user: target roles, locations, work mode, job types, experience level, minimum pay.';

alter table public.job_preferences enable row level security;

drop policy if exists job_preferences_select_own on public.job_preferences;
create policy job_preferences_select_own
  on public.job_preferences for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists job_preferences_insert_own on public.job_preferences;
create policy job_preferences_insert_own
  on public.job_preferences for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists job_preferences_update_own on public.job_preferences;
create policy job_preferences_update_own
  on public.job_preferences for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists job_preferences_delete_own on public.job_preferences;
create policy job_preferences_delete_own
  on public.job_preferences for delete
  to authenticated
  using (auth.uid() = user_id);

revoke all on table public.job_preferences from public, anon;
grant select, insert, update, delete on table public.job_preferences to authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete on table public.job_preferences to service_role;
  end if;
end $$;
