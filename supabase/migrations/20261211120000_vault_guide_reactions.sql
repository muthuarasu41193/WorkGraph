-- Bookmarks and "helpful" votes on Interview Vault guides. Safe to run again.

create table if not exists public.vault_guide_bookmarks (
  user_id uuid not null references auth.users (id) on delete cascade,
  experience_id uuid not null references public.vault_experiences (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, experience_id)
);

create table if not exists public.vault_guide_helpful (
  user_id uuid not null references auth.users (id) on delete cascade,
  experience_id uuid not null references public.vault_experiences (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, experience_id)
);

create index if not exists ix_vault_guide_helpful_experience
  on public.vault_guide_helpful (experience_id);

alter table public.vault_guide_bookmarks enable row level security;
alter table public.vault_guide_helpful enable row level security;

grant select, insert, delete on public.vault_guide_bookmarks to authenticated;
grant select, insert, delete on public.vault_guide_helpful to authenticated;

drop policy if exists vault_guide_bookmarks_own on public.vault_guide_bookmarks;
create policy vault_guide_bookmarks_own on public.vault_guide_bookmarks
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists vault_guide_helpful_select_own on public.vault_guide_helpful;
create policy vault_guide_helpful_select_own on public.vault_guide_helpful
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists vault_guide_helpful_delete_own on public.vault_guide_helpful;
create policy vault_guide_helpful_delete_own on public.vault_guide_helpful
  for delete to authenticated
  using (user_id = auth.uid());

-- A seller cannot vote for their own guide, and only a published guide takes votes.
drop policy if exists vault_guide_helpful_insert_own on public.vault_guide_helpful;
create policy vault_guide_helpful_insert_own on public.vault_guide_helpful
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.vault_experiences e
      where e.id = experience_id and e.status = 'published' and e.seller_id <> auth.uid()
    )
  );

-- Public totals without exposing who voted.
create or replace function public.vault_helpful_counts(ids uuid[])
returns table (experience_id uuid, helpful_count bigint)
language sql
stable
security definer
set search_path = public
as $$
  select h.experience_id, count(*)
  from public.vault_guide_helpful h
  join public.vault_experiences e on e.id = h.experience_id and e.status = 'published'
  where h.experience_id = any (ids)
  group by h.experience_id
$$;

revoke all on function public.vault_helpful_counts(uuid[]) from public;
grant execute on function public.vault_helpful_counts(uuid[]) to anon, authenticated;
