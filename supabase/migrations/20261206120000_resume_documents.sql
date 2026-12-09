-- Editable resume documents (Resume Studio). Idempotent.
-- content is the ResumeDocument JSON from lib/resume-studio/schema.ts.
-- version is an optimistic-concurrency counter: a save names the version it read.
-- One base resume per user; copies for a target job use the target_* columns later.
-- Owner-only RLS.

create table if not exists public.resume_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  is_base boolean not null default false,
  target_job_id text,
  target_job_title text,
  target_company text,
  target_job_text text,
  content jsonb not null,
  template_id text not null default 'plain',
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.resume_documents drop constraint if exists resume_documents_content_object;
alter table public.resume_documents
  add constraint resume_documents_content_object
  check (jsonb_typeof(content) = 'object');

alter table public.resume_documents drop constraint if exists resume_documents_content_size;
alter table public.resume_documents
  add constraint resume_documents_content_size
  check (pg_column_size(content) <= 262144);

alter table public.resume_documents drop constraint if exists resume_documents_template;
alter table public.resume_documents
  add constraint resume_documents_template
  check (template_id in ('plain', 'compact'));

alter table public.resume_documents drop constraint if exists resume_documents_target_text_size;
alter table public.resume_documents
  add constraint resume_documents_target_text_size
  check (target_job_text is null or char_length(target_job_text) <= 20000);

alter table public.resume_documents drop constraint if exists resume_documents_title_length;
alter table public.resume_documents
  add constraint resume_documents_title_length
  check (char_length(title) between 1 and 120);

create unique index if not exists resume_documents_one_base on public.resume_documents (user_id) where is_base;

create index if not exists resume_documents_user_updated on public.resume_documents (user_id, updated_at desc);

comment on table public.resume_documents is
  'Resume documents a user edits in Resume Studio: one base resume per user, plus copies for a target job.';

alter table public.resume_documents enable row level security;

drop policy if exists resume_documents_select_own on public.resume_documents;
create policy resume_documents_select_own
  on public.resume_documents for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists resume_documents_insert_own on public.resume_documents;
create policy resume_documents_insert_own
  on public.resume_documents for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists resume_documents_update_own on public.resume_documents;
create policy resume_documents_update_own
  on public.resume_documents for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists resume_documents_delete_own on public.resume_documents;
create policy resume_documents_delete_own
  on public.resume_documents for delete
  to authenticated
  using (auth.uid() = user_id);

revoke all on table public.resume_documents from public, anon;
grant select, insert, update, delete on table public.resume_documents to authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete on table public.resume_documents to service_role;
  end if;
end $$;
