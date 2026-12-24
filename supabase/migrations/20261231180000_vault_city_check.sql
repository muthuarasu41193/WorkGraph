-- The city on a guide is publicly readable, so the database refuses the same
-- contact details and links as lib/vault/required-fields.ts does, for a seller
-- who writes through the Supabase API. Cities that fail are cleared first.
-- Needs 20261231170000_vault_guide_facts.sql. Safe to run again.

create or replace function public.vault_city_is_plain(city text)
returns boolean
language sql
immutable
set search_path = pg_catalog
as $$
  select
    city !~ '[0-9@/:_!"#$%&*+;<=>?\\^`{|}~\[\]]'
    and city !~* '\m(whats\s*app|telegram|instagram|linkedin|gmail|yahoo|hotmail|outlook|e-?mail|call|dm)\M'
    -- Digits of other scripts.
    and city !~ '[\u0660-\u0669\u06f0-\u06f9\u0966-\u096f\u09e6-\u09ef\u0a66-\u0a6f\u0ae6-\u0aef\u0b66-\u0b6f\u0be6-\u0bef\u0c66-\u0c6f\u0ce6-\u0cef\u0d66-\u0d6f\uff10-\uff19]'
    and city !~* '\mdot\s*(com|in|me|io|co|net|org)\M'
    and city !~* '\mat\s+[^ ]+\s+com\M'
    and city !~* '(\m(zero|one|two|three|four|five|six|seven|eight|nine)\M\W*){4}'
    -- "St.Louis" is a place, so those prefixes are set aside before looking for addresses.
    and regexp_replace(city, '\m(St|Mt|Ft|Dr)\.', '\1 ', 'g') !~ '[^ .,()''-]\.[^ .,()''-]{2,}'
    -- "mysite . com", with the space.
    and regexp_replace(city, '\m(St|Mt|Ft|Dr)\.', '\1 ', 'g') !~* '[^ 0-9]\s*\.\s*(com|in|me|io|co|ly|net|org)\M'
$$;

update public.vault_experiences set city = '' where not public.vault_city_is_plain(city);

alter table public.vault_experiences drop constraint if exists vault_experiences_city_check;
alter table public.vault_experiences
  add constraint vault_experiences_city_check check (public.vault_city_is_plain(city));

notify pgrst, 'reload schema';
