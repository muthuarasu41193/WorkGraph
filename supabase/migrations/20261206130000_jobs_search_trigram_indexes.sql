-- Free-text search on /jobs (`q=`) and the location / job-type filters run
-- `column ILIKE '%term%'` across title, company, location and description. With no
-- matching index each search scans every row and times out on the full catalogue
-- (about 33,000 listings). GIN trigram indexes let Postgres answer those
-- conditions, and their OR combinations, with a bitmap scan.
--
-- Not timed against production. This is a plain CREATE INDEX (migrations run in a
-- transaction, so not CONCURRENTLY): it blocks writes to public.jobs, including
-- ingest, until each build finishes.
--
-- Rollback: DROP INDEX IF EXISTS public.ix_jobs_title_trgm, public.ix_jobs_company_trgm,
--   public.ix_jobs_location_trgm, public.ix_jobs_description_trgm;

create extension if not exists pg_trgm with schema extensions;

-- Resolve the schema pg_trgm lives in (extensions on Supabase, public elsewhere),
-- so the operator class resolves even if the extension was installed earlier.
do $$
declare
  trgm_schema text;
  col text;
begin
  select n.nspname into trgm_schema
  from pg_extension e
  join pg_namespace n on n.oid = e.extnamespace
  where e.extname = 'pg_trgm';

  foreach col in array array['title', 'company', 'location', 'description'] loop
    execute format(
      'create index if not exists %I on public.jobs using gin (%I %I.gin_trgm_ops)',
      'ix_jobs_' || col || '_trgm', col, trgm_schema
    );
  end loop;
end
$$;
