-- A published guide is public, and its seller_id is the account id that also
-- names the seller's profile photo file. Visitors and signed-in users lose read
-- access to it, here and on guide links; the server reads it with the service role.
-- Run AFTER the matching app code is deployed. Safe to run again.
-- A column added to vault_experiences later needs its own "grant select (name)".
-- Running an older Vault file again (20260602140000, 20261114120000,
-- 20261211120000, 20261212120000 or 20261213120000) undoes part of this, by
-- showing the id again or breaking sellers' pages: run this file after it.
--
-- To undo: grant select (seller_id) on public.vault_experiences to anon, authenticated;
--          grant select on public.vault_guide_resources to authenticated;

-- Other tables' rules ask "is this my guide?". They can no longer read the id
-- themselves, so this answers for them, and only about the person asking.
create or replace function public.vault_owns_guide(guide uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.vault_experiences e
    where e.id = guide and e.seller_id = auth.uid()
  )
$$;

revoke all on function public.vault_owns_guide(uuid) from public, anon;
grant execute on function public.vault_owns_guide(uuid) to authenticated, service_role;

drop policy if exists vault_purchases_select_seller on public.vault_purchases;
create policy vault_purchases_select_seller
  on public.vault_purchases for select
  to authenticated
  using (public.vault_owns_guide(experience_id));

do $$
begin
  if to_regclass('public.vault_refund_requests') is not null then
    drop policy if exists vault_refund_requests_select_seller on public.vault_refund_requests;
    create policy vault_refund_requests_select_seller
      on public.vault_refund_requests for select
      to authenticated
      using (public.vault_owns_guide(experience_id));

    drop policy if exists vault_refund_requests_update_seller_response on public.vault_refund_requests;
    create policy vault_refund_requests_update_seller_response
      on public.vault_refund_requests for update
      to authenticated
      using (public.vault_owns_guide(experience_id) and status = 'open')
      with check (public.vault_owns_guide(experience_id) and status = 'open');
  end if;

  if to_regclass('public.vault_guide_helpful') is not null then
    drop policy if exists vault_guide_helpful_insert_own on public.vault_guide_helpful;
    create policy vault_guide_helpful_insert_own on public.vault_guide_helpful
      for insert to authenticated
      with check (
        user_id = auth.uid()
        and not public.vault_owns_guide(experience_id)
        and exists (
          select 1 from public.vault_experiences e
          where e.id = experience_id and e.status = 'published'
        )
      );
  end if;

  if to_regclass('public.vault_guide_resources') is not null then
    drop policy if exists vault_guide_resources_seller on public.vault_guide_resources;
    create policy vault_guide_resources_seller on public.vault_guide_resources
      for all to authenticated
      using (seller_id = auth.uid())
      with check (seller_id = auth.uid() and public.vault_owns_guide(experience_id));

    -- Anyone signed in can read the links of a free guide, so the id goes too.
    revoke select on public.vault_guide_resources from public, anon, authenticated;
    grant select (experience_id, links, updated_at) on public.vault_guide_resources to authenticated;
  end if;
end
$$;

-- The whole-table right has to go first: taking one column from it does nothing.
do $$
declare
  readable text;
begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position)
    into readable
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'vault_experiences'
      and column_name not in ('questions_html', 'tips_html', 'rounds_data', 'seller_id');

  revoke select on public.vault_experiences from public, anon, authenticated;
  execute format('grant select (%s) on public.vault_experiences to anon, authenticated', readable);
end
$$;

notify pgrst, 'reload schema';
