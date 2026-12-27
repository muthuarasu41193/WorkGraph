-- Interview Vault, My preparation. Additive and safe to run again.
-- Needs the question bank and the vault tables, which the live database already has.
-- There are no database backups: export the database before running this.
--
-- One row per person and question: bookmark, private note, done or revise, and when it was
-- last opened. A person reads their own rows only. Nothing writes from a browser: the server
-- writes after checking that the person can open the question.
--
-- To undo (removes everyone's bookmarks and notes):
--   drop table if exists public.vault_prep_items;

create table if not exists public.vault_prep_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- 'bank': a question bank question. 'guide': a question inside a marketplace guide.
  kind text not null check (kind in ('bank', 'guide')),
  experience_id uuid references public.vault_experiences (id) on delete cascade,
  question_id text not null check (char_length(question_id) between 1 and 60),
  bookmarked boolean not null default false,
  status text check (status in ('done', 'revise')),
  note text not null default '' check (char_length(note) <= 4000),
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vault_prep_items_guide_matches_kind check ((kind = 'guide') = (experience_id is not null)),
  constraint vault_prep_items_one_per_question unique nulls not distinct (user_id, kind, experience_id, question_id)
);

create index if not exists vault_prep_items_recent_idx on public.vault_prep_items (user_id, updated_at desc);

alter table public.vault_prep_items enable row level security;

revoke all on table public.vault_prep_items from public, anon, authenticated;
grant select on table public.vault_prep_items to authenticated;
grant select, insert, update, delete on table public.vault_prep_items to service_role;

drop policy if exists vault_prep_items_own_read on public.vault_prep_items;
create policy vault_prep_items_own_read on public.vault_prep_items
  for select to authenticated using (user_id = auth.uid());
