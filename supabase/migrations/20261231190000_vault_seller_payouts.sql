-- Seller payouts: the details a seller gives, the payouts a founder records by
-- hand, and which sale each one covered. No money is moved by the database or the app.
--
-- Only the server (service_role) reads or writes: row level security is on with
-- no policy, and every privilege is revoked from anon and authenticated.
-- Additive and safe to run again.

create table if not exists public.vault_seller_payout_details (
  seller_id uuid primary key references auth.users (id) on delete cascade,
  legal_name text not null check (char_length(legal_name) between 2 and 100),
  pan text not null check (pan ~ '^[A-Z]{5}[0-9]{4}[A-Z]$'),
  method text not null check (method in ('upi', 'bank')),
  upi_id text check (char_length(upi_id) <= 320),
  account_number text check (account_number ~ '^[0-9]{9,18}$'),
  ifsc text check (ifsc ~ '^[A-Z]{4}0[A-Z0-9]{6}$'),
  rules_version text not null,
  rules_accepted_at timestamptz not null,
  updated_at timestamptz not null default now(),
  check (
    (method = 'upi' and upi_id is not null and account_number is null and ifsc is null)
    or (method = 'bank' and upi_id is null and account_number is not null and ifsc is not null)
  )
);

-- Kept after an account is deleted, with the seller removed, for tax and accounting.
create table if not exists public.vault_payouts (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid references auth.users (id) on delete set null,
  amount_inr numeric(12, 2) not null check (amount_inr > 0),
  deducted_inr numeric(12, 2) not null default 0 check (deducted_inr >= 0),
  paid_on date not null,
  reference text not null check (char_length(reference) between 3 and 80),
  recorded_by uuid not null,
  created_at timestamptz not null default now()
);

create index if not exists vault_payouts_seller_idx on public.vault_payouts (seller_id, paid_on desc);

-- One row per sale paid. The primary key is what stops a sale being paid twice.
-- No foreign key to the purchase: the record of money paid outlives a deleted guide.
create table if not exists public.vault_payout_sales (
  purchase_id uuid primary key,
  payout_id uuid not null references public.vault_payouts (id) on delete cascade,
  seller_id uuid references auth.users (id) on delete set null,
  price_inr numeric(12, 2) not null check (price_inr >= 0),
  fee_inr numeric(12, 2) not null check (fee_inr >= 0),
  keep_inr numeric(12, 2) not null check (keep_inr >= 0),
  -- Set when a sale refunded after payment has been taken out of a later payout.
  recovered_payout_id uuid references public.vault_payouts (id) on delete set null
);

alter table public.vault_seller_payout_details enable row level security;
alter table public.vault_payouts enable row level security;
alter table public.vault_payout_sales enable row level security;

revoke all on table public.vault_seller_payout_details, public.vault_payouts, public.vault_payout_sales
  from public, anon, authenticated;
grant select, insert, update, delete on table public.vault_seller_payout_details to service_role;
grant select, insert, update on table public.vault_payouts, public.vault_payout_sales to service_role;

-- The payout and its sales are written together or not at all.
create or replace function public.record_vault_payout(
  p_seller uuid,
  p_paid_on date,
  p_reference text,
  p_deducted numeric,
  p_recorded_by uuid,
  p_sales jsonb,
  p_recovered uuid[]
)
returns uuid
language plpgsql
set search_path = public
as $$
declare
  v_id uuid;
  v_count int;
  v_payable int;
  v_total numeric;
  v_recovered int;
begin
  select count(*), coalesce(sum(s.keep_inr), 0)
    into v_count, v_total
    from jsonb_to_recordset(p_sales) as s(keep_inr numeric);

  select count(*)
    into v_payable
    from jsonb_to_recordset(p_sales) as s(purchase_id uuid)
    join public.vault_purchases p on p.id = s.purchase_id and p.payment_status = 'verified'
    join public.vault_experiences e on e.id = p.experience_id and e.seller_id = p_seller;

  if v_count = 0 or v_payable <> v_count then
    raise exception 'sales are not payable to this seller';
  end if;

  insert into public.vault_payouts (seller_id, amount_inr, deducted_inr, paid_on, reference, recorded_by)
  values (p_seller, v_total - p_deducted, p_deducted, p_paid_on, p_reference, p_recorded_by)
  returning id into v_id;

  insert into public.vault_payout_sales (purchase_id, payout_id, seller_id, price_inr, fee_inr, keep_inr)
  select s.purchase_id, v_id, p_seller, s.price_inr, s.fee_inr, s.keep_inr
    from jsonb_to_recordset(p_sales) as s(purchase_id uuid, price_inr numeric, fee_inr numeric, keep_inr numeric);

  update public.vault_payout_sales
     set recovered_payout_id = v_id
   where purchase_id = any(p_recovered) and seller_id = p_seller and recovered_payout_id is null;
  get diagnostics v_recovered = row_count;
  if v_recovered <> cardinality(p_recovered) then
    raise exception 'money is not owed on these sales';
  end if;

  return v_id;
end;
$$;

revoke all on function public.record_vault_payout(uuid, date, text, numeric, uuid, jsonb, uuid[])
  from public, anon, authenticated;
grant execute on function public.record_vault_payout(uuid, date, text, numeric, uuid, jsonb, uuid[]) to service_role;

-- Money owed is worked out from purchases, so the browser must not write them
-- (with a made-up amount or date), or delete a guide and its sales with it.
-- The app already does both only on the server.
revoke insert on table public.vault_purchases from public, anon, authenticated;
revoke delete on table public.vault_experiences from public, anon, authenticated;
grant insert on table public.vault_purchases to service_role;

notify pgrst, 'reload schema';
