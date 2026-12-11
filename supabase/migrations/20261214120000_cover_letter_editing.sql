-- Edit saved cover letters: remember the chosen template and sender details, and let owners update.
-- Run by hand in the Supabase SQL Editor. Safe to run more than once.

alter table public.cover_letters
  add column if not exists template_id text not null default 'plain',
  add column if not exists header jsonb not null default '{}'::jsonb,
  add column if not exists updated_at timestamptz not null default now();

drop policy if exists cover_letters_update_own on public.cover_letters;
create policy cover_letters_update_own
  on public.cover_letters for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant update (generated_letter, template_id, header, updated_at) on public.cover_letters to authenticated;

notify pgrst, 'reload schema';
