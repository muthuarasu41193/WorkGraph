-- Public seller pages: the display name a seller chose and whether to show the
-- page. Nothing is copied from the account or profile.
--
-- Only the server (service_role) reads or writes: row level security is on with
-- no policy, and every privilege is revoked from anon and authenticated.
-- The name check matches lib/vault/display-name.ts. Additive and safe to run again.

create or replace function public.vault_display_name_is_plain(name text)
returns boolean
language sql
immutable
set search_path = pg_catalog
as $$
  select
    char_length(name) between 2 and 40
    and name = btrim(name)
    -- Fullwidth and styled letters must already be ordinary ones.
    and name = normalize(name, nfkc)
    and name !~ '[0-9@/:_!"#$%&*+,;<=>?\\^`{|}~()\[\]]'
    and name !~ '[[:cntrl:]]'
    -- Digits of other scripts.
    and name !~ '[\u0660-\u0669\u06f0-\u06f9\u0966-\u096f\u09e6-\u09ef\u0a66-\u0a6f\u0ae6-\u0aef\u0b66-\u0b6f\u0be6-\u0bef\u0c66-\u0c6f\u0ce6-\u0cef\u0d66-\u0d6f\u0e50-\u0e59\u0ed0-\u0ed9\u0f20-\u0f29\u1040-\u1049\u17e0-\u17e9]'
    and name !~ '[〇零一二三四五六七八九十]{4}'
    -- Signs such as © and ·, stacked marks, and Latin mixed with look-alike alphabets.
    and name !~ '[\u00a1-\u00bf\u00d7\u00f7]'
    and name !~ '[\u0300-\u036f]{4}'
    and not (name ~ '[A-Za-z\u00c0-\u024f]' and name ~ '[\u0370-\u03ff\u0400-\u052f]')
    -- Characters that show as nothing.
    and name !~ '[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0\ufff0-\ufff8\U000e0000-\U000e0fff]'
    -- Symbols and emoji. U+2019, the curly apostrophe, is left out of the range.
    and name !~ '[\u2000-\u2018\u201a-\u2bff\U0001f000-\U0001faff]'
    -- "mysite.in" and "mysite . com". Initials such as "A.K." stay.
    -- A hyphen reads as a space: "dot-com" is "dot com".
    and translate(name, '-', ' ') !~ '\.[^ .''’]{2,}'
    and translate(name, '-', ' ') !~ '\s\.'
    and translate(name, '-', ' ') !~* '\.\s*(com|in|me|io|co|ly|net|org|app|dev|link|gg)\M'
    and translate(name, '-', ' ') !~* '\mdot\s*(com|in|me|io|co|net|org)\M'
    and translate(name, '-', ' ') !~* '\mat\s+[^ ]+\s+com\M'
    and translate(name, '-', ' ') !~* '\m(whats\s*app|wa\s*me|signal|g\s*pay|upi|insta|call|dm|e-?mail|phone|mobile|contact|message|www|https?|admin|official|support|moderator)\M'
    and regexp_replace(name, '[ .''’-]', '', 'g')
      !~* '(whatsapp|telegram|instagram|linkedin|facebook|snapchat|discord|youtube|twitter|gmail|hotmail|outlook|yahoo|paytm|phonepe|workgraph)'
    and regexp_replace(name, '[ .''’-]', '', 'g') !~* '(zero|one|two|three|four|five|six|seven|eight|nine){4}'
$$;

create table if not exists public.vault_seller_profiles (
  seller_id uuid primary key references auth.users (id) on delete cascade,
  -- The id in the page address. Not the account id, which also names the avatar file.
  public_id uuid not null unique default gen_random_uuid(),
  display_name text not null,
  show_page boolean not null default false,
  -- Set here in the SQL editor to take a page down. The app never writes it.
  hidden_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.vault_seller_profiles drop constraint if exists vault_seller_profiles_name_check;
alter table public.vault_seller_profiles
  add constraint vault_seller_profiles_name_check check (public.vault_display_name_is_plain(display_name));

alter table public.vault_seller_profiles enable row level security;

revoke all on table public.vault_seller_profiles from public, anon, authenticated;
grant select, insert, update, delete on table public.vault_seller_profiles to service_role;

notify pgrst, 'reload schema';
