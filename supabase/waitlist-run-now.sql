-- Waitlist and contact form storage. Run this whole file once in the Supabase SQL editor.
-- It is safe to run again. It repeats supabase/migrations/20261231220000_waitlist_contact.sql.

-- Waitlist sign-ups and contact-form messages. Additive and safe to run again.
-- Read them in the Supabase Table editor: waitlist_signups and contact_messages.
-- Only the server (service role) can read or write; the public API roles get nothing.
-- Daily caps slow a script down; the total caps (20,000 addresses, 2,000 messages) keep it
-- from filling the database. When a form says it is full, export and delete old rows.
--
-- To undo (this removes the saved addresses and messages):
--   drop function if exists public.save_contact_message(text, text, text, text, boolean, integer);
--   drop function if exists public.join_waitlist(text, text, integer);
--   drop table if exists public.contact_messages, public.waitlist_signups;

create table if not exists public.waitlist_signups (
  email text primary key check (char_length(email) between 3 and 254 and email = lower(email)),
  source text not null check (source in ('waitlist', 'contact')),
  created_at timestamptz not null default now()
);

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  email text not null check (char_length(email) between 3 and 254),
  subject text not null check (char_length(subject) between 1 and 40),
  message text not null check (char_length(message) between 1 and 4000),
  join_waitlist boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists waitlist_signups_created_idx on public.waitlist_signups (created_at);
create index if not exists contact_messages_created_idx on public.contact_messages (created_at);

alter table public.waitlist_signups enable row level security;
alter table public.contact_messages enable row level security;
revoke all on table public.waitlist_signups, public.contact_messages from public, anon, authenticated;
grant select, insert, update, delete on table public.waitlist_signups, public.contact_messages to service_role;

-- A repeated address answers 'ok' like a new one, and the caps are checked first so that
-- a full list answers both the same way.
create or replace function public.join_waitlist(p_email text, p_source text, p_daily_cap integer)
returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if (select count(*) from public.waitlist_signups where created_at > now() - interval '1 day') >= p_daily_cap
    or (select count(*) from public.waitlist_signups) >= 20000 then
    return jsonb_build_object('status', 'full');
  end if;
  insert into public.waitlist_signups (email, source) values (p_email, p_source)
    on conflict (email) do nothing;
  return jsonb_build_object('status', 'ok');
end;
$$;

create or replace function public.save_contact_message(
  p_name text, p_email text, p_subject text, p_message text, p_join boolean, p_daily_cap integer
)
returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if (select count(*) from public.contact_messages where created_at > now() - interval '1 day') >= p_daily_cap
    or (select count(*) from public.contact_messages) >= 2000 then
    return jsonb_build_object('status', 'full');
  end if;
  insert into public.contact_messages (name, email, subject, message, join_waitlist)
    values (p_name, p_email, p_subject, p_message, p_join);
  if p_join then
    insert into public.waitlist_signups (email, source) values (p_email, 'contact')
      on conflict (email) do nothing;
  end if;
  return jsonb_build_object('status', 'ok');
end;
$$;

revoke all on function public.join_waitlist(text, text, integer) from public, anon, authenticated;
revoke all on function public.save_contact_message(text, text, text, text, boolean, integer)
  from public, anon, authenticated;
grant execute on function public.join_waitlist(text, text, integer) to service_role;
grant execute on function public.save_contact_message(text, text, text, text, boolean, integer) to service_role;

notify pgrst, 'reload schema';
