-- Run once in the Supabase SQL editor. Turns on daily view counts for the seller
-- dashboard. Sales show without it. Safe to run again.

-- Interview Vault: one view count per guide per India day, for the seller dashboard.
-- Holds no account, name or address. Only the server reads or writes it. Safe to run again.

create table if not exists public.vault_guide_views_daily (
  experience_id uuid not null references public.vault_experiences (id) on delete cascade,
  day date not null,
  views integer not null default 0 check (views >= 0),
  primary key (experience_id, day)
);

alter table public.vault_guide_views_daily enable row level security;
revoke all on table public.vault_guide_views_daily from public, anon, authenticated;
grant select, insert, update on table public.vault_guide_views_daily to service_role;

create or replace function public.record_vault_guide_view(p_experience_id uuid)
returns void
language sql
set search_path = ''
as $$
  insert into public.vault_guide_views_daily as v (experience_id, day, views)
  values (p_experience_id, (now() at time zone 'Asia/Kolkata')::date, 1)
  on conflict (experience_id, day) do update set views = v.views + 1;
$$;

revoke all on function public.record_vault_guide_view(uuid) from public, anon, authenticated;
grant execute on function public.record_vault_guide_view(uuid) to service_role;
