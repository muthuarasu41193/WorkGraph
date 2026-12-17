-- Rollback (by hand, only if you must undo this; the old dollar column is left untouched):
--   alter table public.plans drop column if exists price_inr;
--   alter table public.plans drop constraint if exists plans_purchasable_check;
--   alter table public.plans add constraint plans_purchasable_check check (
--     not active or tier <> 'premium' or (price_usd_cents >= 100 and duration_days is not null));
--
-- WorkGraph charges in Indian rupees plus GST (India-only launch). Plans now carry a
-- rupee price in whole rupees, before GST; checkout adds 18% GST on top.
--
-- Run after 20261223120000_plans_and_features.sql. Safe to run twice.
-- Until this runs the site uses the built-in prices (Rs 499 and Rs 999), so nothing breaks.
-- It sets the price of the two built-in Passes only, and only while they are still unpriced.
-- price_usd_cents stays as a record of the dollar prices; nothing reads it any more.

do $$
begin
  if to_regclass('public.plans') is null then
    raise notice 'public.plans does not exist yet. Apply 20261223120000_plans_and_features.sql first.';
    return;
  end if;

  alter table public.plans
    add column if not exists price_inr integer not null default 0
      check (price_inr between 0 and 100000);

  update public.plans set price_inr = 499 where key = 'pass_30' and price_inr = 0;
  update public.plans set price_inr = 999 where key = 'pass_90' and price_inr = 0;

  -- A Pass for sale needs a real rupee price and a length. NOT VALID checks new and changed
  -- rows only, so a plan someone added earlier in dollars cannot make this migration fail.
  -- The dollar column still counts so the older seed insert can be re-run; the app only sells
  -- a Pass with a rupee price.
  alter table public.plans drop constraint if exists plans_purchasable_check;
  alter table public.plans add constraint plans_purchasable_check check (
    not active or tier <> 'premium'
    or ((price_inr >= 50 or price_usd_cents >= 100) and duration_days is not null)
  ) not valid;
end
$$;
