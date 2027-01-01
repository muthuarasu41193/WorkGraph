-- Visits by where they came from, for the admin dashboard. Additive and safe to run again.
-- One row per India day and source (a site name or campaign tag): one count. Nothing about the visitor.
-- Only the server (service role) can read or write; the public API roles get nothing.
--
-- To undo (this removes the counts):
--   drop function if exists public.record_visit_source(text);
--   drop table if exists public.site_visit_sources;

create table if not exists public.site_visit_sources (
  day date not null,
  source text not null check (char_length(source) between 1 and 60),
  visits integer not null default 0 check (visits >= 0),
  primary key (day, source)
);

alter table public.site_visit_sources enable row level security;
revoke all on table public.site_visit_sources from public, anon, authenticated;
grant select, insert, update, delete on table public.site_visit_sources to service_role;

-- A day holds about 200 names: anyone can send one, so later new names are counted as Other. The names the
-- site itself gives (lib/visits/source.ts) are always kept, so made-up ones cannot push them out.
create or replace function public.record_visit_source(p_source text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.site_visit_sources as s (day, source, visits)
  select today.d,
    case
      when p_source in ('Direct', 'LinkedIn', 'WhatsApp', 'Instagram', 'Facebook', 'X', 'Telegram', 'YouTube',
          'Reddit', 'Gmail', 'Google', 'Bing', 'DuckDuckGo')
        or exists (select 1 from public.site_visit_sources where day = today.d and source = p_source)
        or (select count(*) from public.site_visit_sources where day = today.d) < 200
      then p_source
      else 'Other'
    end,
    1
  from (select (now() at time zone 'Asia/Kolkata')::date as d) as today
  on conflict (day, source) do update set visits = s.visits + 1;
$$;

revoke all on function public.record_visit_source(text) from public, anon, authenticated;
grant execute on function public.record_visit_source(text) to service_role;
