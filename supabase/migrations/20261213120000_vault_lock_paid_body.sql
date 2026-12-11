-- Published guide rows are publicly readable, so the paid text must not be.
-- Visitors and signed-in users lose read access to questions_html, tips_html and
-- rounds_data; the server reads them with the service role after its own checks.
-- Run AFTER the matching app code is deployed. Safe to run again.
-- A column added to this table later needs its own "grant select (name)".
--
-- To undo: grant select on public.vault_experiences to anon, authenticated;

do $$
declare
  readable text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position)
    into readable
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'vault_experiences'
      and column_name not in ('questions_html', 'tips_html', 'rounds_data');

  revoke select on public.vault_experiences from public, anon, authenticated;
  execute format('grant select (%s) on public.vault_experiences to anon, authenticated', readable);
end
$$;
