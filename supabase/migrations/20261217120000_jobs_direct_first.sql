-- Employer listings ahead of job-board copies, and closed jobs removed. Run after 20261216120000_jobs_limit.sql.
-- Safe to run more than once. Paste the whole file into the Supabase SQL editor.

/**
 * The jobs worth keeping: the postings of every field, employer boards first then newest (at most per_company
 * from one company), best spread first, then the newest community posts.
 */
create or replace function public.jobs_keep_ids(
  listings int default 5000, community int default 500, per_field int default 600, per_company int default 5
) returns setof bigint
language sql stable as $$
  (select id from (
     select id, posted_at,
            row_number() over (partition by field order by direct_employer desc, posted_at desc nulls last, id desc) as in_field
       from (select j.id, j.posted_at, j.direct_employer, public.jobs_field(j.title) as field,
                    row_number() over (partition by public.jobs_field(j.title), j.company_key
                                       order by j.direct_employer desc, j.posted_at desc nulls last, j.id desc) as in_company
               from public.jobs j where j.is_community = false) ranked
      where in_company <= per_company) spread
    where in_field <= per_field
    order by in_field, posted_at desc nulls last, id desc
    limit listings)
  union
  (select id from public.jobs where is_community order by posted_at desc nulls last, id desc limit community)
$$;

/**
 * Removes jobs an employer's board no longer lists. open_urls is every apply link the boards returned in one
 * run, so a company is only touched when its board answered. Jobs somebody tracks stay. Returns how many.
 */
create or replace function public.close_jobs(open_urls text[]) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  tracked text[] := '{}';
  removed integer;
begin
  if to_regclass('public.applications') is not null then
    execute 'select coalesce(array_agg(distinct job_id), ''{}'') from public.applications where job_id is not null' into tracked;
  end if;
  with answered as materialized (
         select distinct source, company_key from public.jobs
          where source in ('greenhouse', 'lever', 'ashby') and apply_url = any(open_urls)),
       gone as (
         delete from public.jobs j
          using answered a
          where j.source = a.source and j.company_key = a.company_key
            and not (j.apply_url = any(open_urls))
            and j.external_id <> all (tracked)
            and j.id::text <> all (tracked)
         returning 1)
  select count(*) into removed from gone;
  return removed;
end $$;

revoke all on function public.close_jobs(text[]) from public, anon, authenticated;
grant execute on function public.close_jobs(text[]) to service_role;

/**
 * Every jobs filter in one place. Each facet is counted with all the other filters applied,
 * so a number beside an option says what choosing it would show.
 */
create or replace function public.search_jobs(f jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable set search_path = public, pg_temp set plan_cache_mode = force_custom_plan as $$
declare
  v_q_text text := public.jobs_terms(left(f ->> 'q', 200));
  v_q tsquery := to_tsquery('english', coalesce(v_q_text, ''));
  v_titles tsquery := to_tsquery('english', coalesce(
    (select string_agg('(' || public.jobs_terms(t, 'A') || ')', ' | ')
       from unnest(public.jobs_list(f, 'titles')) as t where public.jobs_terms(t) is not null), ''));
  v_places jsonb := (
    select coalesce(jsonb_agg(public.jobs_place(p)) filter (where public.jobs_place(p) is not null), '[]')
      from unnest(coalesce(public.jobs_list(f, 'places'), '{}')
        || array_remove(array[nullif(btrim(left(f ->> 'place', 80)), '')], null)) as p);
  v_modes text[] := public.jobs_list(f, 'modes');
  v_types text[] := public.jobs_list(f, 'types');
  v_levels text[] := public.jobs_list(f, 'levels');
  v_countries text[] := public.jobs_list(f, 'countries');
  v_companies text[] := public.jobs_list(f, 'companies');
  v_sources text[] := public.jobs_list(f, 'sources');
  v_exclude text[] := coalesce(array(select jsonb_array_elements_text(
    case when jsonb_typeof(f -> 'exclude_urls') = 'array' then f -> 'exclude_urls' else '[]'::jsonb end) limit 500), '{}');
  v_posted int := (f ->> 'posted')::int;
  v_currency text := nullif(f ->> 'currency', '');
  v_salary_min numeric := (f ->> 'salary_min')::numeric;
  v_pay_stated boolean := coalesce((f ->> 'pay_stated')::boolean, false);
  v_direct boolean := coalesce((f ->> 'direct')::boolean, false);
  v_visa boolean := coalesce((f ->> 'visa')::boolean, false);
  v_hide_old boolean := coalesce((f ->> 'hide_old')::boolean, false);
  v_sort text := coalesce(f ->> 'sort', 'newest');
  v_limit int := least(greatest(coalesce((f ->> 'limit')::int, 25), 1), 100);
  v_offset int := least(greatest(coalesce((f ->> 'offset')::int, 0), 0), 20000);
  result jsonb;
begin
  with skill_hits as materialized (
    -- One index lookup for each skill: how many of them each posting mentions.
    select h.id, count(*) as score
      from unnest(public.jobs_list(f, 'skills')) as wanted(skill)
     cross join lateral (
       select s.id from public.jobs s
        where s.search_tsv @@ to_tsquery('english', coalesce(public.jobs_terms(wanted.skill), ''))) h
     where v_sort = 'skills'
     group by h.id
  ),
  base as materialized (
    select j.id, j.posted_at, j.work_mode, j.job_type, j.experience_level, j.countries, j.company_key, j.company,
           j.company_domain, j.salary_max, j.salary_currency, public.jobs_pay_rank(j.salary_max, j.salary_currency, j.salary_period) as pay_rank,
           -- A description that only mentions the word comes after a job that is named for it.
           coalesce(v_q_text is not null and j.search_head @@ v_q, false) as in_head,
           j.direct_employer, j.mentions_visa,
           sh.score,
           (v_modes is null or coalesce(j.work_mode = any(v_modes), false)) as ok_mode,
           (v_types is null or coalesce(j.job_type = any(v_types), false)) as ok_type,
           (v_levels is null or coalesce(j.experience_level = any(v_levels), false)) as ok_level,
           (v_countries is null or j.countries && v_countries) as ok_country,
           (v_companies is null or j.company_key = any(v_companies)) as ok_company,
           (v_posted is null or coalesce(j.posted_at >= now() - make_interval(days => v_posted), false)) as ok_posted,
           (not v_pay_stated or j.salary_max is not null)
             and (v_currency is null or coalesce(j.salary_currency = v_currency, false))
             and (v_salary_min is null or coalesce(j.salary_period = 'year' and j.salary_max >= v_salary_min, false)) as ok_pay,
           (not v_direct or j.direct_employer) as ok_direct,
           (not v_visa or j.mentions_visa) as ok_visa
      from public.jobs j
      left join skill_hits sh on sh.id = j.id
     where j.is_community = false
       and (v_sources is null or j.source = any(v_sources))
       and (v_q_text is null or j.search_tsv @@ v_q)
       and (numnode(v_titles) = 0 or j.search_head @@ v_titles)
       and (jsonb_array_length(v_places) = 0 or exists (
         select 1 from jsonb_array_elements(v_places) as wanted(parts)
          where not exists (
            select 1 from jsonb_array_elements(wanted.parts) as part(v)
             where not (j.location ~* (part.v ->> 're') or coalesce(j.countries @> array[part.v ->> 'code'], false)))))
       -- Same rule as lib/job-staleness.ts: employer listings are removed when they close, others age out after day 30.
       and (not v_hide_old or j.source in ('greenhouse', 'lever', 'ashby') or j.posted_at is null or j.posted_at > now() - interval '31 days')
       and not (j.apply_url = any(v_exclude))
  ),
  hits as materialized (
    select * from base
     where ok_mode and ok_type and ok_level and ok_country and ok_company and ok_posted and ok_pay and ok_direct and ok_visa
  ),
  page as (
    select id, row_number() over (
      order by case when v_sort = 'salary' then pay_rank end desc nulls last,
               case when v_sort <> 'salary' then in_head end desc,
               score desc nulls last,
               -- Within one day the employer's own listing comes before a job-board copy.
               date_trunc('day', posted_at) desc nulls last, direct_employer desc,
               posted_at desc nulls last, id desc) as position
      from hits
     order by position
     limit v_limit offset v_offset
  )
  select jsonb_build_object(
    'total', (select count(*) from hits),
    'jobs', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', coalesce(nullif(j.external_id, ''), j.id::text), 'title', j.title, 'company', j.company,
               'company_key', j.company_key, 'location', j.location, 'city', j.city, 'countries', j.countries,
               'work_mode', j.work_mode, 'job_type', j.job_type, 'experience_level', j.experience_level,
               'salary_min', j.salary_min, 'salary_max', j.salary_max, 'salary_currency', j.salary_currency,
               'salary_period', j.salary_period, 'mentions_visa', j.mentions_visa,
               'direct_employer', j.direct_employer, 'apply_url', j.apply_url, 'posted_at', j.posted_at,
               'source', j.source, 'description', left(j.description, 8000),
               'company_domain', coalesce(c.domain, j.company_domain),
               'logo_url', c.logo_url) order by p.position)
        from page p
        join public.jobs j on j.id = p.id
        left join public.companies c on c.company_key = j.company_key), '[]'::jsonb),
    'facets', jsonb_build_object(
      'work_mode', (select coalesce(jsonb_object_agg(k, n), '{}') from (
        select work_mode as k, count(*) as n from base
         where ok_type and ok_level and ok_country and ok_company and ok_posted and ok_pay and ok_direct and ok_visa
           and work_mode is not null group by 1) x),
      'job_type', (select coalesce(jsonb_object_agg(k, n), '{}') from (
        select job_type as k, count(*) as n from base
         where ok_mode and ok_level and ok_country and ok_company and ok_posted and ok_pay and ok_direct and ok_visa
           and job_type is not null group by 1) x),
      'experience', (select coalesce(jsonb_object_agg(k, n), '{}') from (
        select experience_level as k, count(*) as n from base
         where ok_mode and ok_type and ok_country and ok_company and ok_posted and ok_pay and ok_direct and ok_visa
           and experience_level is not null group by 1) x),
      'country', (select coalesce(jsonb_object_agg(k, n), '{}') from (
        select code as k, count(*) as n from base, unnest(countries) as code
         where ok_mode and ok_type and ok_level and ok_company and ok_posted and ok_pay and ok_direct and ok_visa
         group by 1) x),
      'currency', (select coalesce(jsonb_object_agg(k, n), '{}') from (
        select salary_currency as k, count(*) as n from base
         where ok_mode and ok_type and ok_level and ok_country and ok_company and ok_posted and ok_direct and ok_visa
           and salary_currency is not null group by 1) x),
      'posted', (select jsonb_build_object(
          '1', count(*) filter (where posted_at >= now() - interval '1 day'),
          '7', count(*) filter (where posted_at >= now() - interval '7 days'),
          '30', count(*) filter (where posted_at >= now() - interval '30 days'))
        from base where ok_mode and ok_type and ok_level and ok_country and ok_company and ok_pay and ok_direct and ok_visa),
      'pay_stated', (select count(*) from base
         where ok_mode and ok_type and ok_level and ok_country and ok_company and ok_posted and ok_direct and ok_visa
           and salary_max is not null),
      'direct', (select count(*) from base
         where ok_mode and ok_type and ok_level and ok_country and ok_company and ok_posted and ok_pay and ok_visa
           and direct_employer),
      'visa', (select count(*) from base
         where ok_mode and ok_type and ok_level and ok_country and ok_company and ok_posted and ok_pay and ok_direct
           and mentions_visa),
      'company', (select coalesce(jsonb_agg(jsonb_build_object(
          'key', x.key, 'name', x.name, 'count', x.n,
          'domain', coalesce(c.domain, x.domain), 'logo_url', c.logo_url)
          order by x.n desc, x.name), '[]')
        from (select company_key as key, min(company) as name, count(*) as n,
                     max(company_domain) as domain
                from base
               where ok_mode and ok_type and ok_level and ok_country and ok_posted and ok_pay and ok_direct and ok_visa
                 and company_key <> ''
               group by 1 order by 3 desc, 2 limit 100) x
        left join public.companies c on c.company_key = x.key)
    )
  ) into result;
  return result;
end $$;

grant execute on function public.search_jobs(jsonb) to anon, authenticated;
