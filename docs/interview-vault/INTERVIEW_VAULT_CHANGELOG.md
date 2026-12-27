# Interview Vault change log

What changed in the six-phase Interview Vault work of December 2026. Each phase is one pull request.
"Needs SQL" means the feature stays hidden or records nothing until the file in `supabase/` is run.

## Phase 1: reading and discovery (PR 149)

- Guides hold structured rounds and questions, each with a stable id.
- Rebuilt guide page: overview, round navigation, folded question sections, code blocks, phone layout.
- The listing is filtered and paged in the database and no longer loads paid guide bodies.
- Filters for experience level, location and free or paid.

## Phase 2: contributing (PR 150)

- A guide is written round by round and question by question, with a list of what is still missing.

## Phase 3: My preparation (PR 151)

- Bookmark, private note, done and revise on bank and guide questions.
- A page showing where you stopped and what to revise, with saved and purchased guides.
- Needs SQL: `supabase/vault-prep-run-now.sql`.

## Phase 4: AI practice (PR 152)

- Feedback on a typed answer, a coach with fixed actions, a text mock interview and topic strength
  from evaluated answers. Answer text is not stored.
- Uses the existing monthly AI allowance. No price or plan changed.
- Needs SQL: `supabase/vault-ai-run-now.sql`. `VAULT_AI_ENABLED=false` turns it off.

## Phase 5: connections (PR 153)

- Today's preparation, suggestions for jobs on the tracker and topics from your own resume, each with
  the reason it is suggested.

## Phase 6: quality

- Each AI answer is checked against the daily per-person AI ceiling as well as the monthly allowance.
- Four sections on desktop and phone: Discover, My preparation, Questions, Contribute. My
  contributions sits under Contribute. The app sidebar keeps one Interview vault entry.
- Product events: first use of an open guide, question practised, question done, mock interview
  completed, usefulness and guide ratings, and followed preparation suggestions. Events carry the
  account id and short codes only. Needs SQL: `supabase/vault-events-run-now.sql`.
- Review dates are shown in the reader's locale.
- A test walks through browsing, a locked guide, reading, practising and contributing, with
  automated accessibility checks.

## SQL order

1. `supabase/vault-prep-run-now.sql`
2. `supabase/vault-ai-run-now.sql`
3. `supabase/vault-events-run-now.sql`

Export the database first. All three are additive and safe to run again. If
`supabase/question-bank-run-now.sql` is ever run again, run `supabase/vault-ai-run-now.sql` after it.
