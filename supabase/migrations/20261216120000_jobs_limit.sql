-- Keeps the jobs table small enough for the free database plan, and room for everything else (Interview Vault).
-- A few thousand current listings spread over every field, a few hundred community posts, and any job a person
-- saved or applied to. Safe to run more than once.

/** The field a posting belongs to, from its title. Keep in step with job_aggregator/app/ingest/limits.py. */
create or replace function public.jobs_field(title text) returns text
language sql immutable as $$
  select case
    when title ~* '(^|[^a-z])(sales|account executive|account manager|business development|customer success|partnership|bdr|sdr|revenue)' then 'sales'
    when title ~* '(^|[^a-z])(nurs|clinical|clinician|medical|physician|pharmac|therapist|dental|patient|health ?care|caregiver|surgeon|hospital)' then 'healthcare'
    when title ~* '(^|[^a-z])(legal|counsel|attorney|paralegal|lawyer|compliance|regulatory)' then 'legal'
    when title ~* '(^|[^a-z])(financ|accountant|accounting|audit|tax([^a-z]|$|ation)|payroll|controller|treasury|bookkeep|underwrit|actuar)' then 'finance'
    when title ~* '(^|[^a-z])(recruit|talent|human resources|hr([^a-z]|$)|people (ops|partner|operations|business))' then 'hr'
    when title ~* '(^|[^a-z])(marketing|seo([^a-z]|$)|content|brand|growth|social media|communications|copywrit|community manager|pr([^a-z]|$))' then 'marketing'
    when title ~* '(^|[^a-z])(design|ux|ui([^a-z]|$)|creative|illustrat|animator|art director)' then 'design'
    when title ~* '(^|[^a-z])(product (manager|owner|lead|management|operations|director)|program manager|project manager|scrum|technical program)' then 'product'
    when title ~* '(^|[^a-z])(data|analytics|analyst|machine learning|ml([^a-z]|ops)|ai([^a-z]|$)|artificial|scientist|statistic)' then 'data'
    when title ~* '(^|[^a-z])(support|help ?desk|customer (service|care|experience)|service desk|technician)' then 'support'
    when title ~* '(^|[^a-z])(teacher|professor|instructor|tutor|lecturer|curriculum|education|trainer|faculty)' then 'education'
    when title ~* '(^|[^a-z])(operations|logistics|supply chain|warehouse|procurement|facilit|administrat|office|coordinator|driver|manufactur|production|assistant)' then 'operations'
    when title ~* '(^|[^a-z])(engineer|developer|devops|sre([^a-z]|$)|architect|programmer|software|qa([^a-z]|$)|tester|firmware|embedded|backend|frontend|full ?stack|security)' then 'engineering'
    else 'other'
  end
$$;

/**
 * The jobs worth keeping: the newest postings of every field (at most per_company from one company), best
 * spread first, then the newest community posts.
 */
create or replace function public.jobs_keep_ids(
  listings int default 5000, community int default 500, per_field int default 600, per_company int default 5
) returns setof bigint
language sql stable as $$
  (select id from (
     select id, posted_at,
            row_number() over (partition by field order by posted_at desc nulls last, id desc) as in_field
       from (select j.id, j.posted_at, public.jobs_field(j.title) as field,
                    row_number() over (partition by public.jobs_field(j.title), j.company_key
                                       order by j.posted_at desc nulls last, j.id desc) as in_company
               from public.jobs j where j.is_community = false) ranked
      where in_company <= per_company) spread
    where in_field <= per_field
    order by in_field, posted_at desc nulls last, id desc
    limit listings)
  union
  (select id from public.jobs where is_community order by posted_at desc nulls last, id desc limit community)
$$;

/** Deletes every job outside the keep set, except ones that appear in somebody's tracker. Returns how many. */
create or replace function public.trim_jobs(listings int default 5000, community int default 500) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  tracked text[] := '{}';
  removed integer;
begin
  if to_regclass('public.applications') is not null then
    execute 'select coalesce(array_agg(distinct job_id), ''{}'') from public.applications where job_id is not null' into tracked;
  end if;
  with keep as materialized (select public.jobs_keep_ids(listings, community) as id),
       gone as (
         delete from public.jobs j
          where j.id not in (select id from keep)
            and j.external_id <> all (tracked)
            and j.id::text <> all (tracked)
         returning 1)
  select count(*) into removed from gone;
  analyze public.jobs;
  return removed;
end $$;

revoke all on function public.trim_jobs(int, int) from public, anon, authenticated;
grant execute on function public.trim_jobs(int, int) to service_role;

/** A last guard: whatever writes to the table, it cannot grow past this and fill the disk. */
create or replace function public.jobs_ceiling() returns trigger
language plpgsql as $$
begin
  if (select reltuples from pg_class where oid = 'public.jobs'::regclass) > 12000 then
    return null;
  end if;
  return new;
end $$;

drop trigger if exists jobs_ceiling on public.jobs;
create trigger jobs_ceiling before insert on public.jobs for each row execute function public.jobs_ceiling();

-- Trim every hour where the database has the cron extension; the importers also call trim_jobs after a run.
do $$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'trim-jobs';
  perform cron.schedule('trim-jobs', '17 * * * *', 'select public.trim_jobs()');
exception when others then
  raise notice 'pg_cron not available (%); the importers trim after each run instead', sqlerrm;
end $$;
