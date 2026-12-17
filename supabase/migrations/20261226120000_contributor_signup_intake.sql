alter table public.profiles
  add column if not exists industry text,
  add column if not exists contribution_types jsonb not null default '[]'::jsonb,
  add column if not exists contributor_acknowledged boolean not null default false,
  add column if not exists contributor_acknowledged_at timestamptz;

comment on column public.profiles.industry is
  'Contributor-provided industry or area of practice.';
comment on column public.profiles.contribution_types is
  'Contributor-selected types of interview guidance they may share.';
comment on column public.profiles.contributor_acknowledged is
  'Whether the user accepted WorkGraph contributor integrity and privacy guidance.';
comment on column public.profiles.contributor_acknowledged_at is
  'Server-recorded time when the contributor integrity acknowledgement was accepted.';
