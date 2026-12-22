-- Interview question bank, phase 5 (Grow). Additive and safe to run again.
-- Needs nothing from earlier phases except auth.users and public.applications.
--
-- reminder_prefs / reminder_sends: opt-in reminder emails, one row per consenting person and one row
--   per reminder sent (so none is sent twice).
-- ambassadors / ambassador_referrals: campus ambassador applications, and which sign-up came
--   through which ambassador's link. Nothing is paid out by this migration or by the app.
-- user_devices / register_device(): a short list of the browsers an account has used lately.
-- All of it is read and written by the server with the service role; nobody else has access.
--
-- To undo:
--   drop function if exists public.register_device(uuid, text, integer);
--   drop table if exists public.user_devices, public.ambassador_referrals, public.ambassadors,
--     public.reminder_sends, public.reminder_prefs;

create table if not exists public.reminder_prefs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  enabled boolean not null default false,
  consented_at timestamptz,
  -- Secret in the unsubscribe link. Long, random, never shown to anyone but its owner by email.
  unsubscribe_token text not null unique
    default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
  updated_at timestamptz not null default now()
);

create table if not exists public.reminder_sends (
  user_id uuid not null references auth.users (id) on delete cascade,
  application_id uuid not null,
  days_before integer not null check (days_before between 0 and 30),
  sent_at timestamptz not null default now(),
  primary key (user_id, application_id, days_before)
);

create table if not exists public.ambassadors (
  user_id uuid primary key references auth.users (id) on delete cascade,
  code text not null unique check (code ~ '^[A-Z0-9]{8}$'),
  college text not null check (char_length(college) between 2 and 120),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users (id) on delete set null
);

create table if not exists public.ambassador_referrals (
  referred_user_id uuid primary key references auth.users (id) on delete cascade,
  code text not null references public.ambassadors (code) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists ambassador_referrals_code_idx on public.ambassador_referrals (code);

create table if not exists public.user_devices (
  user_id uuid not null references auth.users (id) on delete cascade,
  device_hash text not null check (char_length(device_hash) between 16 and 128),
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  primary key (user_id, device_hash)
);

alter table public.reminder_prefs enable row level security;
alter table public.reminder_sends enable row level security;
alter table public.ambassadors enable row level security;
alter table public.ambassador_referrals enable row level security;
alter table public.user_devices enable row level security;

revoke all on table public.reminder_prefs, public.reminder_sends, public.ambassadors,
  public.ambassador_referrals, public.user_devices from public, anon, authenticated;
grant select, insert, update, delete on table public.reminder_prefs, public.reminder_sends,
  public.ambassadors, public.ambassador_referrals, public.user_devices to service_role;

/**
 * Notes this browser against the account. Browsers not seen for 30 days stop counting. Returns
 * 'ok' (seen before or room for one more) or 'limit'. p_limit below 1 means no limit.
 */
create or replace function public.register_device(p_user uuid, p_hash text, p_limit integer)
returns text
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_count integer;
begin
  if p_user is null or p_hash is null or p_limit is null then
    return 'limit';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('device:' || p_user::text, 0));
  update public.user_devices set last_seen = now() where user_id = p_user and device_hash = p_hash;
  if found then
    return 'ok';
  end if;
  delete from public.user_devices where user_id = p_user and last_seen < now() - interval '30 days';
  select count(*) into v_count from public.user_devices where user_id = p_user;
  if p_limit >= 1 and v_count >= p_limit then
    return 'limit';
  end if;
  insert into public.user_devices (user_id, device_hash) values (p_user, p_hash);
  return 'ok';
end
$$;

revoke all on function public.register_device(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.register_device(uuid, text, integer) to service_role;
