-- Page view totals for the admin dashboard. Additive and safe to run again.
-- One row per India day and page type: two counts. No cookie, IP, user id or browser detail is stored.
-- Only the server (service role) can read or write; the public API roles get nothing.
--
-- To undo (this removes the counts):
--   drop function if exists public.record_visit(text, boolean);
--   drop table if exists public.site_visits;

create table if not exists public.site_visits (
  day date not null,
  path text not null check (char_length(path) between 1 and 60),
  views integer not null default 0 check (views >= 0),
  visits integer not null default 0 check (visits >= 0),
  primary key (day, path)
);

alter table public.site_visits enable row level security;
revoke all on table public.site_visits from public, anon, authenticated;
grant select, insert, update, delete on table public.site_visits to service_role;

create or replace function public.record_visit(p_path text, p_entry boolean)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.site_visits as v (day, path, views, visits)
  values ((now() at time zone 'Asia/Kolkata')::date, p_path, 1, case when p_entry then 1 else 0 end)
  on conflict (day, path) do update
    set views = v.views + 1, visits = v.visits + excluded.visits;
$$;

revoke all on function public.record_visit(text, boolean) from public, anon, authenticated;
grant execute on function public.record_visit(text, boolean) to service_role;
