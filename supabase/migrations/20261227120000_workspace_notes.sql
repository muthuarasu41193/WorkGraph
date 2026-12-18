-- Notes and to-dos for each account. Additive only: no existing table is changed.
create table if not exists public.workspace_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null default 'note' check (kind in ('note', 'todo')),
  title text not null check (char_length(title) between 1 and 200),
  body text not null default '' check (char_length(body) <= 5000),
  done boolean not null default false,
  due_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists workspace_notes_user_updated on public.workspace_notes (user_id, updated_at desc);

alter table public.workspace_notes enable row level security;

drop policy if exists workspace_notes_owner on public.workspace_notes;
create policy workspace_notes_owner on public.workspace_notes
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

revoke all on table public.workspace_notes from public, anon;
grant select, insert, update, delete on table public.workspace_notes to authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete on table public.workspace_notes to service_role;
  end if;
end $$;
