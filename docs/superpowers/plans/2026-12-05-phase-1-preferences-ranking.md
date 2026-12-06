# Phase 1: Preferences and Ranking Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A signed-in user stores job preferences, `/jobs` is filtered by them and ranked by `lib/job-match.ts`, and finance, sales, support and other non-engineering profiles get title families and skill aliases.

**Architecture:** A new `job_preferences` table and `/api/preferences` route, validated by the existing `careerPreferencesSchema`. Pure filter and normalise functions in `lib/preferences/`. A separate preference feed path narrows candidates by title and location, filters in memory, then calls the existing `rankJobRows`. The current browse and search paths are left alone.

**Tech Stack:** Next.js App Router, Supabase (Postgres, RLS), Zod, `node:test` via `tsx`. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-05-resume-studio-job-match-design.md`, section 5.2 (`job_preferences`), 5.7 items 3 to 5, section 6 phase 1. Rules: `docs/WORKGRAPH_ENGINEERING_RULES.md`.

## Global Constraints

- No new dependency. No model call anywhere in this phase.
- Nothing listed in spec section 3 is rebuilt (parser, ATS checks, tailoring, cover letters, tracker, alerts, limits, payments).
- `lib/job-match.ts` public shape is unchanged: `ProfileMatchInput`, `JobMatchScore`, `JobMatchSubScores` and every existing export signature. Weights, `PROFILE_MATCH_MIN_PERCENT = 40` and the staleness penalty are unchanged.
- Preferences never change a job's score. They only choose which jobs are listed.
- Queries on `jobs` added here never filter on `description` (it timed out on about 33,000 listings, commit `4b543cb`).
- The user id always comes from the session. Every `job_preferences` query filters on `user_id`. RLS on.
- Preferences are never logged. Work authorization is never stored on the server.
- No protected characteristic is stored, inferred or filtered on. `visaSponsorshipOnly` is not offered or stored.
- A missing table or failed preference read leaves `/jobs` and `/profile` behaving as today.
- Touch targets 44px (`min-h-11`). Existing design tokens only (`npm run check:tokens`).
- Read the matching page in `node_modules/next/dist/docs/` before writing a route or server component.
- Branch `feat/phase-1-preferences-ranking`, cut from `feat/phase-0-job-inventory`. Do not stage `next-env.d.ts`, `tsconfig.tsbuildinfo`, `.claude/`, `.superdesign/`.
- Do not apply the migration to any hosted database. The user applies it.
- Commits end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

1. The migration is not yet applied in production: `/jobs` and `/profile` still load. (Task 4)
2. Preferences match nothing: the page says so and offers "Show all jobs"; it does not silently list everything. (Task 5)
3. A target role such as `C++ (Backend), Senior` contains PostgREST delimiters: the query is not broken or widened. (Task 5)
4. The user types `Bangalore` and the posting says `Bengaluru`: it matches. (Task 3)
5. A posting states no pay, or pay in another currency: a minimum-pay preference keeps it. (Task 3)

---

### Task 1: Freeze the matching baseline

**Files:**
- Create: `scripts/job-match-phase1-before.ts` (copy of the current `lib/job-match.ts` scorer with imports repointed to `../lib/`; header says it is frozen at `aafab9c`)
- Modify: `scripts/matching-audit.ts`

**Interfaces:**
- Produces: `scoreJobCard` exported from `scripts/job-match-phase1-before.ts`, same signature as `lib/job-match.ts`.

- [ ] **Step 1:** Add to the script's template the "## Missing skills" section that is in `docs/MATCHING_AUDIT.md` today, word for word. The template lacks it, so re-running the script would delete it.
- [ ] **Step 2:** Add a "## Phase 1: wider title families" section. For each profile below, a table `| Title | % before | % after | rank before | rank after | matched after |`, before = frozen phase 1 scorer, after = `lib/job-match.ts`, every job posted 5 days ago:
  - Finance: headline `Finance Manager`; skills `Financial modeling, Financial analysis, Accounting, Budgeting, Forecasting`. Jobs: `Senior Accountant` ("Own the general ledger, bookkeeping and month-end close."), `FP&A Analyst` ("Financial planning and analysis, budgeting and forecasting."), `Staff Software Engineer` ("Backend services.").
  - Sales: headline `Account Executive`; skills `Sales, Business development, Negotiation, Salesforce`. Jobs: `Business Development Manager` ("Own a quota, negotiation and Salesforce hygiene."), `Account Manager` ("Renewals and negotiation."), `Registered Nurse` ("Inpatient nursing care.").
  - Support: headline `Customer Success Manager`; skills `Customer success, Customer service, Onboarding`. Jobs: `Customer Support Specialist` ("Answer customer support tickets."), `Client Success Lead` ("Own onboarding."), `Product Designer` ("Design product flows.").
- [ ] **Step 3:** Run `npx tsx scripts/matching-audit.ts`. Expected: "Wrote docs/MATCHING_AUDIT.md"; the diff shows only the new section, with before equal to after.
- [ ] **Step 4:** Commit `test(matching): freeze the phase 1 baseline`.

### Task 2: Wider title families and non-technical aliases

**Files:**
- Modify: `lib/job-match.ts`, `lib/inventory/counts.ts` (delete the `FINANCE` fallback; `familyOf` becomes `titleFamilyOf(title) ?? "other"`)
- Test: `lib/__tests__/job-match.test.ts`, `lib/__tests__/job-requirements.test.ts`

**Interfaces:**
- Produces: `titleFamilyTerms(familyId: string): readonly string[]` (new additive export; `[]` for an unknown id).

- [ ] **Step 1: Write the failing tests**

```ts
it("names a family for non-engineering titles", () => {
  for (const [title, family] of [
    ["Senior Accountant", "finance"], ["FP&A Manager", "finance"],
    ["Customer Support Specialist", "customer"], ["Supply Chain Planner", "operations"],
    ["Registered Nurse", "healthcare"], ["High School Teacher", "education"],
    ["Corporate Counsel", "legal"], ["Business Development Manager", "sales"],
    ["HR Business Partner", "people"], ["UX Researcher", "design"],
  ]) assert.equal(titleFamilyOf(title), family, title);
});

it("keeps existing families on titles that also name a new one", () => {
  assert.equal(titleFamilyOf("Finance Systems Engineer"), "engineering");
  assert.equal(titleFamilyOf("People Operations Partner"), "people");
});

it("matches non-technical aliases", () => {
  const scored = scoreJobCard(
    { title: "Senior Accountant", description: "Bookkeeping and month-end close.", postedAtIso: daysAgo(2) },
    { skills: ["Accounting"], headline: "Finance Manager" }, NOW);
  assert.deepEqual(scored.matchedSkills, ["Accounting"]);
  assert.equal(scored.subScores.titleFamily, 22);
});
```

In `job-requirements.test.ts`: `extractJobSkills("Technical Recruiter", "Recruiting.")` deep-equals `["recruiting"]` (aliases must not leak into missing-skill extraction).

- [ ] **Step 2:** Run `npx tsx --test lib/__tests__/job-match.test.ts`. Expected: FAIL, `null !== 'finance'`.
- [ ] **Step 3: Implement.** Append new families after the existing eight (order breaks ties):
  - `finance`: accountant, accounting, finance, financial, controller, treasury, auditor, audit, fp&a, bookkeeper, payroll
  - `customer`: customer success, customer support, customer service, client success, help desk
  - `operations`: operations manager, operations associate, operations analyst, supply chain, logistics, procurement
  - `healthcare`: nurse, nursing, physician, pharmacist, therapist, clinical
  - `education`: teacher, instructor, professor, tutor, curriculum
  - `legal`: attorney, lawyer, paralegal, legal counsel, corporate counsel, compliance officer
  - Extend existing: `sales` + business development, account manager; `people` + hr manager, hr business partner; `design` + ux, graphic design; `marketing` + seo, content strategist

  Add `const NON_TECH_SKILL_ALIASES: Record<string, string[]>`, read by `skillVariants` only (not merged into `SKILL_ALIASES`): accounting → bookkeeping, accountant, general ledger; financial modeling → financial modelling, financial models; financial analysis → fp&a, financial planning and analysis; recruiting → recruitment, recruiter, talent acquisition; talent acquisition → recruiting, recruitment; business development → bizdev; customer success → client success; customer service → customer support; digital marketing → performance marketing, paid media; seo → search engine optimization.
- [ ] **Step 4:** Run `npm test`. Expected: all pass, including the Chief Engineer, job-requirements and inventory tests. If a recruiting assertion fails, narrow the alias; do not change a weight or an assertion.
- [ ] **Step 5:** Commit `feat(matching): add non-technical title families and aliases`.

### Task 3: Preference model and filter (pure)

**Files:**
- Create: `lib/preferences/normalize.ts`, `lib/preferences/filter.ts`
- Modify: `lib/job-listing-filters.ts` (export `JOB_TYPE_TITLE_HINTS`, nothing else), `package.json` (append `lib/preferences/__tests__/*.test.ts` to `test`)
- Test: `lib/preferences/__tests__/filter.test.ts`

**Interfaces:**
- Produces:
  - `type StoredPreferences = Pick<CareerPreferences, "targetRoles" | "preferredLocations" | "locationMode" | "jobTypes" | "experienceLevel" | "salaryMin" | "currency" | "salaryPeriod">`
  - `toStoredPreferences(input: CareerPreferences): StoredPreferences` (drops every other key, empty arrays and `"any"` values)
  - `hasActivePreferences(prefs: StoredPreferences | null): boolean` (currency or period alone is not active)
  - `locationTerms(location: string): string[]` (lowercased term plus its alias group: bangalore/bengaluru, gurgaon/gurugram, bombay/mumbai, madras/chennai, calcutta/kolkata)
  - `jobMatchesPreferences(row: JobRow, prefs: StoredPreferences): boolean`

Filter rules (every set preference must pass):

| Preference | Keep the job when |
|---|---|
| `targetRoles` | any role has all its words, whole-word, in the title, or `titleFamilyOf(role)` is non-null and equals the title's |
| `preferredLocations` | `location` contains a term, or the job is remote and `locationMode` is not `hybrid` or `onsite` |
| `locationMode` | remote: location or title says remote or work from home, or source is remoteok, remotejobs, jobicy, arbeitnow. hybrid: says hybrid. onsite: has a location and is neither |
| `jobTypes` | a type stated in the title is selected; a title stating none is kept only if `Full-time` is selected |
| `experienceLevel` | by whole words in the title. Entry drops senior, sr, staff, principal, lead, director, head, vp, chief. Mid drops intern, principal, director, head, vp, chief. Senior drops intern, junior, jr, vp, chief. Lead drops intern, junior, jr, entry. Executive keeps only director, head, vp, vice president, chief |
| `salaryMin` (thousands) | drop only when `statedSalaryFilterMeta(parseStatedSalary(description))` has the same currency and period (default `year`) and `maxK < salaryMin`. No currency set: no pay filter |

- [ ] **Step 1: Write the failing tests**, one keep and one drop per table row, plus:

```ts
it("treats Bangalore and Bengaluru as one place", () =>
  assert.equal(jobMatchesPreferences(row({ location: "Bengaluru, India" }), { preferredLocations: ["Bangalore"] }), true));

it("keeps unstated pay and other currencies, drops stated pay below the minimum", () => {
  const prefs = { salaryMin: 2000, currency: "INR" };
  assert.equal(jobMatchesPreferences(row({ description: "Great team." }), prefs), true);
  assert.equal(jobMatchesPreferences(row({ description: "Salary $90,000 per year." }), prefs), true);
  assert.equal(jobMatchesPreferences(row({ description: "CTC 12 LPA." }), prefs), false);
});

it("does not read internal as intern", () =>
  assert.equal(jobMatchesPreferences(row({ title: "Internal Auditor" }), { jobTypes: ["Internship"] }), false));

it("never stores resume fields or visa filters", () =>
  assert.deepEqual(
    toStoredPreferences({ targetRoles: ["Recruiter"], headline: "x", summary: "y", skills: ["z"], visaSponsorshipOnly: true }),
    { targetRoles: ["Recruiter"] }));
```

- [ ] **Step 2:** Run `npx tsx --test lib/preferences/__tests__/filter.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement the functions above.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Commit `feat(preferences): add preference normalise and filter rules`.

### Task 4: Table, account data map and API

**Files:**
- Create: `supabase/migrations/20261205120000_job_preferences.sql`, `lib/preferences/store.ts`, `lib/preferences/handlers.ts`, `app/api/preferences/route.ts`
- Modify: `lib/account/data-map.ts`
- Test: `lib/preferences/__tests__/handlers.test.ts`, existing `lib/account/__tests__/data-map.test.ts`

**Interfaces:**
- Consumes: `StoredPreferences`, `toStoredPreferences` (Task 3).
- Produces:
  - `type PreferenceStore = { read(userId: string): Promise<StoredPreferences | null>; write(userId: string, prefs: StoredPreferences): Promise<void> }`
  - `createSupabasePreferenceStore(client: SupabaseClient): PreferenceStore`
  - `loadJobPreferences(userId: string): Promise<StoredPreferences | null>` (server; null on any error, missing table, or stored JSON that fails `careerPreferencesSchema`)
  - `handleGetPreferences({ userId, store })` and `handlePutPreferences({ userId, store, body })`, each `Promise<{ status: number; body: { ok: boolean; preferences?: StoredPreferences | null; error?: string } }>`
  - `GET` and `PUT /api/preferences`

Migration: `job_preferences (user_id uuid primary key references auth.users (id) on delete cascade, preferences jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now())`; check that `preferences` is a JSON object and `pg_column_size(preferences) <= 16384`; RLS with select, insert, update and delete policies on `auth.uid() = user_id`; revoke from `public, anon`; grants to `authenticated` and `service_role`, written as in `20261102163000_job_alerts.sql`.

Data map entry (before `profiles`): `{ table: "job_preferences", ownerColumn: "user_id", export: true, deleteStrategy: "delete", label: "Job preferences (target roles, locations, work type, experience level, and minimum pay)" }`.

- [ ] **Step 1:** Add the migration only. Run `npx tsx --test lib/account/__tests__/data-map.test.ts`. Expected: FAIL, "job_preferences has owner column(s) user_id but is missing".
- [ ] **Step 2:** Add the data map entry. Same command: PASS.
- [ ] **Step 3: Write the failing tests** with an in-memory store: GET and PUT without `userId` → 401; `store: null` → 503; PUT `{ user_id: "other" }` → 400, nothing written; PUT `{ salaryMin: 200, salaryMax: 50 }` → 400; PUT `{ targetRoles: ["Recruiter"], headline: "x" }` → 200, written under the session id as `{ targetRoles: ["Recruiter"] }`; `read` throwing → GET 500 with a generic message containing no database text. With a fake Supabase client: `read` returns null on error code `PGRST205` and calls `.eq("user_id", userId)`.
- [ ] **Step 4:** Run `npx tsx --test lib/preferences/__tests__/handlers.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 5:** Implement store, handlers and route. Session handling follows `app/api/account/export/route.ts`; use the user's own Supabase client (RLS), not the admin client. `supabaseConfigured()` false → `store: null`.
- [ ] **Step 6:** Run `npm test`. Expected: PASS.
- [ ] **Step 7:** Commit `feat(preferences): store job preferences per user`.

### Task 5: Preference-filtered, ranked `/jobs`

**Files:**
- Create: `lib/preferences/candidates.ts`, `lib/preferences/feed.ts`
- Modify: `app/(app)/jobs/page.tsx`, `app/api/jobs/route.ts`, `components/jobs/JobFeed.tsx`
- Test: `lib/preferences/__tests__/feed.test.ts`

**Interfaces:**
- Consumes: `jobMatchesPreferences`, `locationTerms`, `hasActivePreferences`, `titleFamilyTerms`, `loadJobPreferences`.
- Produces:
  - `candidateOrFilters(prefs): { title: string | null; location: string | null }` (PostgREST `.or()` strings; strips `% _ , ( ) " \` from user text; title terms are each role plus its family's terms; location includes `remote` unless `locationMode` is hybrid or onsite)
  - `loadPreferenceCandidates(supabase, prefs): Promise<JobRow[] | null>` (`is_community = false`, newest first, at most 5000; on query error falls back to `fetchLiveJobsCatalog`)
  - `shouldApplyPreferences({ prefs, params, filters }): boolean` (false for `prefs=off`, any catalogue search or filter, or no active preference)
  - `rankPreferenceRows(rows: JobRow[], prefs, profile: ProfileMatchInput, sort: "match" | "newest"): JobRow[]` (filter, then for match `rankJobRows(rows, profile, { minScore: Number.NEGATIVE_INFINITY })`)
  - `loadPreferenceFeedPage(supabase, { prefs, profile, sort, page, pageSize }): Promise<{ jobs: RecommendedJobCard[] | null; total: number; hasMore: boolean }>`
  - `JobFeed` new props: `preferencesApplied: boolean`, `defaultSort: FeedSort`

Behaviour:
- When preferences apply and the URL has no `sort`, sort is `match` if the profile has skills, else `newest`. With `defaultSort="match"`, choosing "Newest posted" sets `sort=newest` instead of deleting it.
- Rows show at most 3 gaps: pass limit `3` to `attachMissingSkillsToJobs` in the page and slice in `JobFeed`. Score, 3 matched skills and freshness already render.
- Line above the list: "Filtered by your job preferences." with links "Edit preferences" (`/profile?view=profile`) and "Show all jobs" (`/jobs?prefs=off`).
- Zero results: `EmptyState` titled "No roles match your preferences", action "Show all jobs".
- Load more sends `prefs=1`. The API reads preferences and profile from the session, never from the query; without a session or preferences it behaves as today.

- [ ] **Step 1: Write the failing tests:** `shouldApplyPreferences` false for `prefs=off`, `q=nurse`, null and `{}` preferences; true for `sort=salary` with preferences. The title string from `candidateOrFilters({ targetRoles: ["C++ (Backend), Senior"] })` has no `(`, `)`, no comma inside a quoted pattern, and no `description`. `rankPreferenceRows` drops a non-matching job, ranks the skill match first, keeps a zero-overlap job. `loadPreferenceFeedPage` with a fake client whose narrowed query errors still returns filtered fallback rows; nothing matching gives `{ jobs: [], total: 0, hasMore: false }`; page 2 of 3 rows at size 2 gives one row and `hasMore: false`.
- [ ] **Step 2:** Run `npx tsx --test lib/preferences/__tests__/feed.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement `candidates.ts` and `feed.ts`.
- [ ] **Step 4:** Run the same command. Expected: PASS.
- [ ] **Step 5:** Wire the page, route and feed. Run `npm test`, `npm run typecheck`, `npm run lint`. Expected: all pass.
- [ ] **Step 6:** Commit `feat(jobs): filter and rank the feed by saved preferences`.

### Task 6: Edit on Profile, ask in onboarding

**Files:**
- Create: `lib/preferences/form.ts`, `components/preferences/JobPreferencesForm.tsx`
- Modify: `components/profile/premium/ProfileShell.tsx` (render the form in the `profile` section), `components/onboarding/OnboardingFlow.tsx`, `lib/onboarding-draft.ts`
- Test: `lib/preferences/__tests__/form.test.ts`

**Interfaces:**
- Produces:
  - `type PreferenceForm = { roles: string; locations: string; locationMode: "any" | "remote" | "hybrid" | "onsite"; jobTypes: string[]; experienceLevel: string; salaryMin: string; currency: "INR" | "USD" | "EUR" | "GBP" }`
  - `formToPreferences(form: PreferenceForm): StoredPreferences` (comma lists, blanks dropped; non-numeric pay dropped; period `year`)
  - `preferencesToForm(prefs: StoredPreferences | null): PreferenceForm` (default currency `INR`)
  - `draftToPreferences(draft: OnboardingDraft): StoredPreferences`
  - `OnboardingDraft` gains `jobTypes: string[]`, `experienceLevel: string`, `salaryCurrency: string`; `parseOnboardingDraft` accepts old drafts

- [ ] **Step 1: Write the failing tests:** `preferencesToForm` then `formToPreferences` is lossless; the output parses with `careerPreferencesSchema`; pay `"abc"` gives no `salaryMin`; today's draft JSON parses with `jobTypes: []`; `draftToPreferences` never includes `authorization` or `dealBreakers`.
- [ ] **Step 2:** Run `npx tsx --test lib/preferences/__tests__/form.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `form.ts` and the draft fields. Same command: PASS.
- [ ] **Step 4:** Build `JobPreferencesForm` from existing `Input`, `Button`, `Text`: loads with GET, saves with PUT, with loading, error and saved states. Pay field label "Minimum yearly pay, in thousands", help text "Postings that do not state pay are still shown."
- [ ] **Step 5:** Onboarding step 5 gains job type, experience level and numeric minimum pay (replacing the free-text salary note). Work authorization and deal-breakers stay on the device. On finish, a signed-in user's preferences are saved and they go to `/jobs`; signed out, or if the save fails, the current search URL is used, and a failure shows a toast.
- [ ] **Step 6:** Run `npm test`, `npm run typecheck`, `npm run lint`. Check `/onboarding`, `/profile?view=profile` and `/jobs` in the Browser pane at desktop and 375px. Record which checks could not run without a signed-in account.
- [ ] **Step 7:** Commit `feat(preferences): edit on Profile and ask during onboarding`.

### Task 7: Re-run the audit and review

**Files:**
- Modify: `docs/MATCHING_AUDIT.md` (generated), `scripts/matching-audit.ts` (prose only)

- [ ] **Step 1:** Add to the "Phase 1" section two or three sentences stating what changed, including any recruiting row whose number moved, and that preferences filter the list without changing a score. Run `npx tsx scripts/matching-audit.ts`.
- [ ] **Step 2:** Run `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`. Expected: all pass.
- [ ] **Step 3:** Run a code review and a security review of the branch diff; fix CRITICAL and HIGH findings.
- [ ] **Step 4:** Commit `docs(matching): record phase 1 before and after`.

---

## Not verified by this plan

- Query time for the title and location candidate filter on the real catalogue. Time it before relying on it; the fallback is the newest-5,000 path.
- RLS behaviour against a real database.
- Relevance for real users: the audit uses fixtures.
