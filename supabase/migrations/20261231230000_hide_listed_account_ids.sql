-- Two ways to list account ids: reviews are public and carried the reviewer's
-- and the moderator's id, and anyone could list the profile photo folders, which
-- are named after the account. purchase_id goes too: a seller reads the buyer
-- beside each of their sales, so it named who wrote a review.
-- Run AFTER the matching app code is deployed. Safe to run again.
-- A column added to vault_reviews later needs its own "grant select (name)".
-- Running 20260602140000 or 20261114120000 again shows the ids again, and
-- 20260519120000 opens the photo listing again: run this file after any of them.
--
-- To undo: grant select on public.vault_reviews to anon, authenticated;
--          create policy "avatars_read_public" on storage.objects
--            for select to public using (bucket_id = 'avatars');

-- The whole-table right has to go first: taking one column from it does nothing.
do $$
declare
  readable text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position)
    into readable
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'vault_reviews'
      and column_name not in ('user_id', 'hidden_by', 'purchase_id');

  revoke select on public.vault_reviews from public, anon, authenticated;
  execute format('grant select (%s) on public.vault_reviews to anon, authenticated', readable);
end
$$;

-- Photo links still open: a public bucket serves them without this rule. It only
-- decided who could list files. Replacing a photo needs to see the old one, so
-- each user keeps their own folder.
drop policy if exists "avatars_read_public" on storage.objects;
drop policy if exists "avatars_read_own" on storage.objects;
create policy "avatars_read_own"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

notify pgrst, 'reload schema';
