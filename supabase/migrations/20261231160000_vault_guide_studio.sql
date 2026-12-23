-- Guide studio: the guide type, the seller's free summary, and price bands held by
-- the database too (a seller can write price_inr through the Supabase API).
-- Guides already published keep their price: the check runs only when a guide is
-- created, its price or type changes, or it becomes published. The numbers match
-- lib/vault/price-bands.ts. Additive and safe to run again.
--
-- To undo: drop trigger if exists vault_experiences_price_band on public.vault_experiences;

alter table public.vault_experiences
  add column if not exists guide_type text not null default 'full_guide',
  add column if not exists preview_summary text not null default '';

alter table public.vault_experiences drop constraint if exists vault_experiences_guide_type_check;
alter table public.vault_experiences
  add constraint vault_experiences_guide_type_check check (guide_type in ('single_round', 'full_guide'));

alter table public.vault_experiences drop constraint if exists vault_experiences_preview_summary_check;
alter table public.vault_experiences
  add constraint vault_experiences_preview_summary_check check (char_length(preview_summary) <= 600);

grant select (guide_type, preview_summary) on public.vault_experiences to anon, authenticated;
grant insert (guide_type, preview_summary) on public.vault_experiences to authenticated;
grant update (guide_type, preview_summary) on public.vault_experiences to authenticated;

-- A buyer's update rights covered whole rows, so a review could be moved onto
-- another sale and a refund request onto another purchase. Only the fields the app
-- changes stay writable.
revoke update on public.vault_reviews from public, anon, authenticated;
grant update (rating, comment) on public.vault_reviews to authenticated;
revoke update on public.vault_refund_requests from public, anon, authenticated;
grant update (contributor_response, contributor_responded_at, updated_at)
  on public.vault_refund_requests to authenticated;

-- A seller can write the guide body directly; stop shapes and sizes that would
-- break or stall the public pages. Checked only when the body is written.
create or replace function public.vault_guard_body()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.rounds_data is not distinct from old.rounds_data
       and new.questions_html is not distinct from old.questions_html
       and new.tips_html is not distinct from old.tips_html then
      return new;
    end if;
  end if;
  if jsonb_typeof(new.rounds_data) <> 'array'
     or octet_length(new.rounds_data::text) > 2000000
     or octet_length(new.questions_html) > 500000
     or octet_length(new.tips_html) > 500000 then
    raise exception 'This guide is too long to save' using errcode = '23514';
  end if;
  return new;
end
$$;

drop trigger if exists vault_experiences_body_guard on public.vault_experiences;
create trigger vault_experiences_body_guard
  before insert or update on public.vault_experiences
  for each row execute function public.vault_guard_body();

-- Proven: 10 or more different paying buyers (refunds left out), and 5 or more of
-- their ratings averaging 4.5 or better.
create or replace function public.vault_seller_is_proven(p_seller uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_buyers integer;
  v_ratings integer;
  v_rating numeric;
begin
  with sales as (
    select p.id, p.buyer_id, p.experience_id
    from public.vault_purchases p
    join public.vault_experiences e on e.id = p.experience_id
    where e.seller_id = p_seller
      and p.payment_status = 'verified'
      and p.amount_inr > 0
      and not exists (
        select 1 from public.vault_refund_requests r
        where r.purchase_id = p.id and r.status in ('approved', 'refunded')
      )
      and not exists (
        select 1 from public.payments y
        where y.provider_payment_id = p.payment_reference and y.status = 'refunded'
      )
  ),
  rated as (
    select v.rating
    from public.vault_reviews v
    join sales s on s.id = v.purchase_id and s.buyer_id = v.user_id and s.experience_id = v.experience_id
    where v.hidden_at is null
  )
  select (select count(distinct buyer_id) from sales),
         (select count(*) from rated),
         (select avg(rating) from rated)
    into v_buyers, v_ratings, v_rating;
  return v_buyers >= 10 and v_ratings >= 5 and coalesce(v_rating, 0) >= 4.5;
end
$$;

revoke all on function public.vault_seller_is_proven(uuid) from public, anon, authenticated;
grant execute on function public.vault_seller_is_proven(uuid) to service_role;

create or replace function public.vault_guard_price_band()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_min integer := 199;
  v_max integer := 999;
begin
  if tg_op = 'UPDATE' then
    if old.status::text = 'published' and new.guide_type is distinct from old.guide_type then
      raise exception 'The type of a published guide cannot change' using errcode = '23514';
    end if;
    if new.price_inr is not distinct from old.price_inr
       and new.guide_type is not distinct from old.guide_type
       and not (new.status::text = 'published' and old.status::text <> 'published') then
      return new;
    end if;
  end if;

  if new.guide_type = 'single_round' then
    v_min := 99;
    v_max := 199;
  elsif new.price_inr > v_max then
    if public.vault_seller_is_proven(new.seller_id) then
      v_max := 1999;
    end if;
  end if;

  if new.price_inr < v_min or new.price_inr > v_max then
    raise exception 'The price for this guide type must be between % and % rupees', v_min, v_max
      using errcode = '23514';
  end if;
  return new;
end
$$;

drop trigger if exists vault_experiences_price_band on public.vault_experiences;
create trigger vault_experiences_price_band
  before insert or update on public.vault_experiences
  for each row execute function public.vault_guard_price_band();

notify pgrst, 'reload schema';
