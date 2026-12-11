-- Seller links (videos, documents) for a guide. Readable only by the seller and verified buyers.
-- Kept apart from vault_experiences because published rows there are publicly readable. Safe to run again.

create table if not exists public.vault_guide_resources (
  experience_id uuid primary key references public.vault_experiences (id) on delete cascade,
  seller_id uuid not null references auth.users (id) on delete cascade,
  links jsonb not null default '[]'::jsonb
    check (jsonb_typeof(links) = 'array' and jsonb_array_length(links) <= 10),
  updated_at timestamptz not null default now()
);

alter table public.vault_guide_resources enable row level security;

revoke all on table public.vault_guide_resources from public, anon;
grant select, insert, update, delete on public.vault_guide_resources to authenticated;

drop policy if exists vault_guide_resources_seller on public.vault_guide_resources;
create policy vault_guide_resources_seller on public.vault_guide_resources
  for all to authenticated
  using (seller_id = auth.uid())
  with check (
    seller_id = auth.uid()
    and exists (
      select 1 from public.vault_experiences e
      where e.id = experience_id and e.seller_id = auth.uid()
    )
  );

-- Buyers: a verified payment, or a free guide. Buyers cannot create verified purchases themselves.
drop policy if exists vault_guide_resources_buyer on public.vault_guide_resources;
create policy vault_guide_resources_buyer on public.vault_guide_resources
  for select to authenticated
  using (
    exists (
      select 1 from public.vault_purchases p
      where p.experience_id = vault_guide_resources.experience_id
        and p.buyer_id = auth.uid()
        and p.payment_status = 'verified'
    )
    or exists (
      select 1 from public.vault_experiences e
      where e.id = vault_guide_resources.experience_id and e.status = 'published' and e.price_inr <= 0
    )
  );

-- How many links a published guide has, without showing them.
create or replace function public.vault_resource_count(guide uuid)
returns int
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_array_length(r.links), 0)
  from public.vault_guide_resources r
  join public.vault_experiences e on e.id = r.experience_id and e.status = 'published'
  where r.experience_id = guide
$$;

revoke all on function public.vault_resource_count(uuid) from public;
grant execute on function public.vault_resource_count(uuid) to anon, authenticated;
