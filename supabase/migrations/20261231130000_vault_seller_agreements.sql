-- Proof of what each Interview Vault seller accepted. Written only by the server;
-- a seller can read their own rows. The record outlives the guide and the account.
-- Additive and safe to run again.

create table if not exists public.vault_seller_agreements (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid references auth.users (id) on delete set null,
  seller_email text,
  guide_id uuid not null,
  terms_version text not null,
  attestation_version text not null,
  terms_text text not null,
  terms_sha256 text not null,
  accepted_at timestamptz not null default now(),
  ip_address text,
  user_agent text
);

create index if not exists vault_seller_agreements_seller_idx
  on public.vault_seller_agreements (seller_id, accepted_at desc);

alter table public.vault_seller_agreements enable row level security;

revoke all on public.vault_seller_agreements from public, anon, authenticated;
grant select on public.vault_seller_agreements to authenticated;
grant select, insert, update on public.vault_seller_agreements to service_role;

drop policy if exists vault_seller_agreements_select_own on public.vault_seller_agreements;
create policy vault_seller_agreements_select_own
  on public.vault_seller_agreements for select
  to authenticated
  using (auth.uid() = seller_id);
