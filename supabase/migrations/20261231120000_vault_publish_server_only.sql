-- A seller could set status = 'published' straight through the Supabase API and
-- skip the attestation. Publishing and the attestation fields may now only be
-- written by the server (service_role), after its checks. Drafting, editing and
-- archiving are unchanged.
-- Run AFTER the matching app code is deployed. Safe to run again.
--
-- To undo: drop trigger if exists vault_experiences_publish_guard on public.vault_experiences;

create or replace function public.vault_guard_publish()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  blocked boolean;
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    blocked := new.status is not distinct from 'published'
      or new.published_at is not null
      or new.attestation_accepted_at is not null
      or new.attestation_version is not null;
  else
    blocked := (new.status is not distinct from 'published' and old.status is distinct from new.status)
      or new.published_at is distinct from old.published_at
      or new.attestation_accepted_at is distinct from old.attestation_accepted_at
      or new.attestation_version is distinct from old.attestation_version;
  end if;

  if blocked then
    raise exception 'only the server can publish a guide' using errcode = '42501';
  end if;
  return new;
end
$$;

drop trigger if exists vault_experiences_publish_guard on public.vault_experiences;
create trigger vault_experiences_publish_guard
  before insert or update on public.vault_experiences
  for each row execute function public.vault_guard_publish();
