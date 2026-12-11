-- Job search, step 2: fill in the rows that existed before 20261215120000_job_search.sql.
-- Run this file on its own. It saves every 1,000 rows, so the site keeps reading jobs meanwhile,
-- and if the editor times out nothing finished is lost: run it again until this returns 0:
--   select count(*) from public.jobs where search_tsv is null;
-- After changing an extraction rule, empty the marker first: update public.jobs set search_tsv = null;
do $$
declare
  moved int;
begin
  loop
    -- Stop well short of the 500 MB at which a free Supabase project turns read-only.
    exit when pg_database_size(current_database()) > 420 * 1024 * 1024;
    update public.jobs set title = title
     where id in (select id from public.jobs where search_tsv is null limit 1000);
    get diagnostics moved = row_count;
    exit when moved = 0;
    commit;
  end loop;
  -- Rows filled before search_head existed. This column does not run the extraction again.
  loop
    exit when pg_database_size(current_database()) > 440 * 1024 * 1024;
    update public.jobs set search_head = public.jobs_search_head(title, company, location)
     where id in (select id from public.jobs where search_head is null limit 2000);
    get diagnostics moved = row_count;
    exit when moved = 0;
    commit;
  end loop;
end $$;
