-- A seller's row-level update rights covered every column, so a seller could undo
-- a takedown (removed_at) or set their own sales, views and rating. Writes are now
-- granted column by column. The server (service_role) and the sales and rating
-- triggers are unaffected. A column added later that sellers must write needs its
-- own grant here. Safe to run again.
--
-- To undo: grant insert, update on public.vault_experiences to authenticated;

revoke insert, update on public.vault_experiences from public, anon, authenticated;

grant insert (
  seller_id, company, role, level, interview_round, skills, difficulty, rounds, result,
  interview_date, rounds_data, questions_html, tips_html, price_inr, status, draft_step
) on public.vault_experiences to authenticated;

grant update (
  company, role, level, interview_round, skills, difficulty, rounds, result,
  interview_date, rounds_data, questions_html, tips_html, price_inr, status, draft_step,
  published_at, content_confirmed_at, attestation_accepted_at, attestation_version
) on public.vault_experiences to authenticated;
