-- Links a tracker row to the catalog job it came from and to the tailored resume copy used for it,
-- and allows only one tailored copy per user and job. Idempotent, non-destructive.

alter table public.applications
  add column if not exists job_id text,
  add column if not exists resume_document_id uuid references public.resume_documents (id) on delete set null;

alter table public.applications drop constraint if exists applications_job_id_length;
alter table public.applications
  add constraint applications_job_id_length
  check (job_id is null or char_length(job_id) between 1 and 200);

-- One tracker row per user and job. Saving a job twice, or importing the same list twice, is a no-op.
create unique index if not exists applications_one_per_job
  on public.applications (user_id, job_id)
  where job_id is not null;

-- One tailored resume copy per user and job, so "Tailor resume" opens the same copy every time.
create unique index if not exists resume_documents_one_per_job
  on public.resume_documents (user_id, target_job_id)
  where target_job_id is not null;
