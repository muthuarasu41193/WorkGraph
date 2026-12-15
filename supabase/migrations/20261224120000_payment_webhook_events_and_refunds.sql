-- Rollback (run by hand, only if you must undo this; it removes the webhook event log and refund records):
--   drop table if exists public.payment_webhook_events;
--   alter table public.payments drop column if exists refunded_at;
--   alter table public.payments drop column if exists refund_amount_paise;
--   alter table public.payments drop constraint if exists payments_status_check;
--   alter table public.payments add constraint payments_status_check check (status in ('created', 'paid', 'failed'));
--   (the last line fails if a row already has the status 'refunded'; fix those rows first)
--
-- Founder panel, phase 5: a log of Razorpay webhook events (each event id once), refund
-- bookkeeping on payments, and the new payment status 'refunded'.
--
-- Additive only. Safe to run twice. Nothing is updated or deleted. The code keeps working
-- before this runs: while payment_webhook_events is missing, the webhook behaves as before
-- (only successful payments are handled).
--
-- The log stores the event id, its type and a hash of the body. It never stores the body,
-- so no card, UPI, email or phone data lands here.
-- Write access: row level security on, NO policy for anon or authenticated, all privileges
-- revoked from them. Only service_role (the server) reads and writes.

create table if not exists public.payment_webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'razorpay' check (provider in ('razorpay')),
  event_id text not null check (char_length(event_id) between 1 and 200),
  event_type text not null check (char_length(event_type) between 1 and 100),
  payload_hash text not null check (payload_hash ~ '^[0-9a-f]{64}$'),
  -- received: seen, not finished (also set again while a retry is processed)
  -- processed: acted on. ignored: nothing to do. failed: we answered 500, the provider retries.
  status text not null default 'received' check (status in ('received', 'processed', 'ignored', 'failed')),
  received_at timestamptz not null default now(),
  processed_at timestamptz
);

create unique index if not exists payment_webhook_events_provider_event_key
  on public.payment_webhook_events (provider, event_id);

create index if not exists payment_webhook_events_received_idx
  on public.payment_webhook_events (received_at desc);

-- The payments table exists on the live site. If it somehow does not, this part is skipped
-- instead of failing the whole run (the webhook then keeps working in legacy mode).
do $$
begin
  if to_regclass('public.payments') is null then
    raise warning 'public.payments does not exist; refund columns were not added.';
    return;
  end if;

  alter table public.payments add column if not exists refunded_at timestamptz;
  alter table public.payments add column if not exists refund_amount_paise integer
    check (refund_amount_paise is null or refund_amount_paise >= 0);

  alter table public.payments drop constraint if exists payments_status_check;
  alter table public.payments
    add constraint payments_status_check
    check (status in ('created', 'paid', 'failed', 'refunded'));

  create index if not exists payments_status_created_idx
    on public.payments (status, created_at desc);
end $$;

alter table public.payment_webhook_events enable row level security;

revoke all on table public.payment_webhook_events from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update on table public.payment_webhook_events to service_role;
  end if;
end $$;
