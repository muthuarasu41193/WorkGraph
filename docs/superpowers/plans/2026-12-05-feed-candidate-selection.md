# Feed Candidate Selection Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The ranked feed finds relevant older jobs in an 18k–38k catalogue without loading 5,000 full descriptions.

**Architecture:** Above 5,000 listings, select candidate ids with a few narrow PostgREST queries built from the profile, fetch full rows for those ids only, and rank them with the unchanged `rankJobRows`. At or below 5,000, or if any selection query fails, today's path runs.

**Tech Stack:** Next.js, Supabase PostgREST (`imatch`, `or`, `and`), `node:test` via `tsx`. No new dependency, no migration.

**Spec:** `docs/superpowers/specs/2026-12-05-resume-studio-job-match-design.md` section 5.7 item 4 (candidate filtering only). Rules: `docs/WORKGRAPH_ENGINEERING_RULES.md`.

## Evidence (offline, 38,212 proposed-board postings, 5 December 2026)

Top 20 results as good as ranking every row, and megabytes loaded per request:

| Profile | Today (newest 5,000) | Title only, newest 1,000 | Tiered |
|---|---|---|---|
| recruiting | 3/20, 37 MB | 20/20, 10 MB | 20/20, 5 MB |
| engineering | 12/20, 37 MB | 8/20, 10 MB | 20/20, 5 MB |
| sales | 9/20, 37 MB | 19/20, 11 MB | 20/20, 5 MB |
| finance | 2/20, 37 MB | 19/20, 6 MB | 19/20, 3 MB |

Database query time is **not** measured: no database is reachable from the build machine.

## Global Constraints

- `scoreJobRow`, `rankJobRows` and weights unchanged; `lib/job-match.ts` gets additive exports only.
- Profile text is untrusted: no backslash or double quote may reach a filter string.
- Filtered searches, preferences and new title families are out of scope.
- No profile text in logs.

## Review Focus

1. Skills such as `c++`, `c#`, `.net`, `node.js`, or `a),(b"` build valid filters and match literally.
2. One selection query fails or times out: the feed shows today's results, not a thinner list.
3. A profile with one skill, or a skill list of 40, still gets results with a bounded number of filter clauses.
4. A short skill (`ts`, `go`) matches only as a whole word.
5. A catalogue of 5,000 or fewer behaves exactly as before.

---

### Task 1: Profile terms and candidate selection

**Files:**
- Modify: `lib/job-match.ts` (add `profileMatchTerms`)
- Create: `lib/feed-candidates.ts`, `lib/__tests__/feed-candidates.test.ts`, `lib/__tests__/helpers/fake-jobs-client.ts`

**Interfaces:**
- `profileMatchTerms(profile: ProfileMatchInput): { skills: string[][]; family: string[] }`: one variant list per skill (`skillVariants`), and the profile family's terms.
- `termPattern(terms: string[]): string | null`: case-insensitive POSIX/JS regex without backslashes; terms of 3 characters or fewer are whole words.
- `buildCandidateTiers(profile): Array<{ name: string; title?: string; description?: string; limit: number }>`: `description` is a PostgREST `or` expression. Tiers and limits: `skill-title` 200, `family-3` 300, `family-2` 300, `family` 200, `skills` 200, `newest` 100. At most 6 skills are combined; terms over 40 characters are skipped.
- `selectCandidateIds(client, profile, now?): Promise<number[] | null>`: live window only (`posted_at` null or within `STALE_AFTER_DAYS`); `null` if any query fails.

- [ ] **Step 1: Write failing tests** against the fake client: a 20-day-old match behind 5,200 newer jobs is selected; stale jobs are not; Review Focus 1 to 4.
- [ ] **Step 2: Run, expect FAIL:** `node --import tsx --test lib/__tests__/feed-candidates.test.ts`
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run, expect PASS.**

### Task 2: Wire into the feed and dashboard

**Files:**
- Modify: `lib/jobs-catalog.ts`, `lib/job-dashboard.ts`

**Interfaces:**
- `fetchRankCandidates(client, profile): Promise<{ rows: JobRow[] | null; total: number }>` in `lib/jobs-catalog.ts`. Total of 5,000 or fewer: `fetchLiveJobsCatalog`. Otherwise full rows for the selected ids in chunks of 200; on any failure: `fetchLiveJobsCatalog({ maxRows: 5000 })`.
- Used by the unfiltered ranked path of `loadLiveJobCardsPage` and by the dashboard's `fetchJobRows`.

- [ ] **Step 1: Write failing tests:** small catalogue uses no selection query; large catalogue loads `description` only for selected ids; failure falls back.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test`; matching-audit output equals the baseline (the script overwrites `docs/MATCHING_AUDIT.md`, so restore it afterwards); type-check the touched files.
- [ ] **Step 5: Re-measure** with the real functions over the offline rows.

## Before release

- Time the tiers against the real database as `anon` and `authenticated` (statement timeouts). If a rare-skill query scans too long, add a `pg_trgm` or full-text index by migration.
- Commit only when asked.
