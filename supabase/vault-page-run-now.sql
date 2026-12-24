-- Interview Vault page changes. Run this whole file once in the Supabase SQL editor.
-- It is safe to run again. Each part repeats a file in supabase/migrations/.

-- 1. Guide facts (20261231170000_vault_guide_facts.sql)
-- Guide facts: experience, interview mode, city, how the seller applied and how
-- long the process took. All public. The checks match lib/vault/required-fields.ts
-- and hold a seller who writes through the Supabase API; the app also checks the
-- city more strictly before showing it. Additive and safe to run again.

alter table public.vault_experiences
  add column if not exists experience_years smallint,
  add column if not exists interview_mode text,
  add column if not exists city text not null default '',
  add column if not exists applied_via text,
  add column if not exists process_weeks smallint;

alter table public.vault_experiences drop constraint if exists vault_experiences_facts_check;
alter table public.vault_experiences
  add constraint vault_experiences_facts_check check (
    (experience_years is null or experience_years between 0 and 50)
    and (process_weeks is null or process_weeks between 0 and 104)
    and (interview_mode is null or interview_mode in ('online', 'in_person', 'both'))
    and (applied_via is null or applied_via in ('job_site', 'referral', 'campus', 'recruiter', 'other'))
    and char_length(city) <= 60
    and city !~ '[0-9@/:_]'
    and city !~* '(www\.|[^ .]\.(com|in|io|me|ly|co|gg|gle|app|net|org|dev|link))'
    -- Characters that show as nothing, and so can split an address apart unseen.
    and city !~ '[\u00ad\u034f\u180e\u200b-\u200f\u2060-\u2064\ufe00-\ufe0f\ufeff]'
  );

grant select (experience_years, interview_mode, city, applied_via, process_weeks)
  on public.vault_experiences to anon, authenticated;
grant insert (experience_years, interview_mode, city, applied_via, process_weeks)
  on public.vault_experiences to authenticated;
grant update (experience_years, interview_mode, city, applied_via, process_weeks)
  on public.vault_experiences to authenticated;

notify pgrst, 'reload schema';
