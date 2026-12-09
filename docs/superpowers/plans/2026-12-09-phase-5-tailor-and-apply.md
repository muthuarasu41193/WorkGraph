# Phase 5: Tailor and Apply Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** From a job, a user gets a tailored copy of their resume, accepts or rejects verified suggestions in the editor, downloads it, and tracks the job, with saved jobs stored on the server under a new `saved` tracker stage.

**Architecture:** Tailoring reuses `lib/tailoring` unchanged (prompt, Groq call, verifier). The only change to it is that the caller can hand in the source lines, built from the `ResumeDocument`'s bullets instead of profile text. Saved jobs become `applications` rows with status `saved` and a `job_id`; the browser list is imported once through an idempotent route.

**Tech Stack:** Next.js route handlers, Supabase (RLS), zod, `node --test` with tsx, existing `@dnd-kit`, existing Groq client. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-05-resume-studio-job-match-design.md` (sections 5.6, 5.7 item 7, 5.9, 6 phase 5). Rules: `docs/WORKGRAPH_ENGINEERING_RULES.md`.

## Global Constraints

- "Reuse `lib/tailoring/` and its verifier." The verifier's number and name checks stay as they are (5.6).
- "Never invent employers, dates, tools or numbers." (5.6)
- "A missing keyword is added only after the user confirms they have that experience. Skills go to the skills list; a bullet rewrite needs the user's own detail." (5.6)
- Add a `saved` stage to the tracker and move saved jobs to the server (5.7 item 7).
- Server-side validation and ownership checks on every route; never log resume text, emails or phone numbers (5.9, rules 7-10).
- Job postings are untrusted data; the verifier decides what survives (5.9).
- Every query is filtered by the session user id. No `await` inside a loop that hits the database (rule 17).
- New tests are picked up by the existing `npm test` globs (`lib/**/__tests__/*.test.ts`, `lib/resume-studio/__tests__/*.test.tsx`). No `package.json` change is needed unless a new directory is added.
- Existing tailoring notice stays: results are not stored; the resume text goes to Groq.

## Review Focus

1. A saved id whose job has left the index: skipped and counted, never an error, never a duplicate row on retry (T2).
2. Two tabs or devices importing at once: one row per (user, job), no failure (T2).
3. A suggestion for a bullet the user edited after the run: cannot be applied (T5).
4. A job with an empty description, or a document with no visible bullets: refused before any model call and without charging usage (T4).
5. A `saved` row must not count as applied, trigger a follow-up nudge, or be sent a "you applied on" draft (T1).

---

## File Structure

| File | Responsibility |
|---|---|
| `supabase/migrations/20261210120000_applications_saved_status.sql` | Enum value only |
| `supabase/migrations/20261210120100_applications_job_link.sql` | `job_id`, `resume_document_id`, indexes; copy uniqueness on `resume_documents` |
| `lib/applications.ts`, `lib/validation/application.ts`, `lib/applications-server.ts` | `saved` status, `job_id`, saved to applied transition |
| `lib/saved-jobs/server.ts` (new) | Save, unsave, list ids, import many; one batch job lookup |
| `app/api/saved-jobs/route.ts`, `app/api/saved-jobs/import/route.ts` (new) | Thin handlers |
| `lib/saved-jobs/client.ts`, `hooks/use-saved-jobs.ts` (new) | Fetch and one-time migration of the browser list |
| `components/jobs/*`, `components/profile/RecommendedJobsSection.tsx`, `hooks/use-saved-jobs-badge.ts` | Swap `lib/saved-jobs-storage.ts` for the hook |
| `lib/tailoring/document-source.ts` (new) | `ResumeDocument` to `SourceDocument` plus line-to-bullet map |
| `lib/tailoring/service.ts`, `handle.ts`, `lib/validation/tailoring.ts` | Optional `source` and `documentId`; response gains `bulletId` |
| `lib/resume-studio/edit.ts` | `replaceBulletText`, `addSkill` pure edits |
| `lib/resume-studio/store.ts`, `handlers.ts`, `app/api/resume-documents/copy/route.ts` (new) | One tailored copy per user and job |
| `components/resume-studio/JobPanel.tsx` (new), `ResumeEditor.tsx` | Job tab: suggestions, gaps, "I applied" |
| `components/jobs/JobDecision.tsx` | "Tailor resume" creates the copy and opens the editor |

`ResumeEditor.tsx` is 208 lines; the panel is its own file so it does not grow.

---

### Task 1: `saved` stage

**Files:**
- Create: `supabase/migrations/20261210120000_applications_saved_status.sql`, `supabase/migrations/20261210120100_applications_job_link.sql`
- Modify: `lib/applications.ts:1-10,59-77`, `lib/validation/application.ts`, `lib/applications-server.ts`, `components/applications/KanbanBoard.tsx:127`, `components/tracker/TrackerBoard.tsx:292-294`
- Test: `lib/__tests__/applications-saved.test.ts`

**Interfaces:**
- Produces: `APPLICATION_STATUSES = ["saved","applied","screening","interview","offer","rejected"]`; `Application.job_id: string | null`; `Application.resume_document_id: string | null`; insert schema accepts optional `job_id` (max 200) and `resume_document_id` (uuid).

- [ ] **Step 1: Write failing tests** in `lib/__tests__/applications-saved.test.ts`: `isApplicationStatus("saved") === true`; `APPLICATION_STATUSES[0] === "saved"`; `applicationInsertSchema` accepts `{company, role, status:"saved", job_id:"abc"}`; the follow-up function documented at `lib/applications-followup.ts:102` returns no nudge for `status:"saved"` with an `applied_date` 30 days old; `mapApplicationRow` maps `job_id` and `resume_document_id` (null when absent).
- [ ] **Step 2: Run** `node --import tsx --test lib/__tests__/applications-saved.test.ts`. Expect FAIL.
- [ ] **Step 3: Migrations.** File 1: `alter type public.application_status add value if not exists 'saved' before 'applied';` and nothing else (a new enum value cannot be used in the same transaction). File 2: `alter table public.applications add column if not exists job_id text, add column if not exists resume_document_id uuid references public.resume_documents(id) on delete set null;` plus `create unique index if not exists applications_one_per_job on public.applications (user_id, job_id) where job_id is not null;` and `create unique index if not exists resume_documents_one_per_job on public.resume_documents (user_id, target_job_id) where target_job_id is not null;`. Idempotent, no destructive statement.
- [ ] **Step 4: Implement** the status, label `"Saved"`, a first `APPLICATION_COLUMNS` entry (`description: "Jobs you want to apply for"`), schema fields, `mapApplicationRow` fields. In `lib/applications-server.ts` update path: when status changes from `saved` to `applied`, set `applied_date` to today and append the existing `status_change` timeline event; `saved` creation sets no `next_step`. Add `saved` to the `Record<ApplicationStatus, ...>` in `KanbanBoard.tsx`. In `TrackerBoard.tsx`, "moved past applied" counts must not include `saved` (read the lines first; change only if they would).
- [ ] **Step 5: Run** the new test and `npm run typecheck`. Expect PASS and no new errors.
- [ ] **Step 6: Commit** `feat(tracker): saved stage and job link columns`.

### Task 2: Saved jobs on the server

**Files:**
- Create: `lib/saved-jobs/server.ts`, `app/api/saved-jobs/route.ts`, `app/api/saved-jobs/import/route.ts`
- Test: `lib/saved-jobs/__tests__/server.test.ts`, `lib/saved-jobs/__tests__/routes.test.ts`

**Interfaces:**
- Consumes: Task 1 columns; `parseSavedJobIds(unknown): string[]` from `lib/validation/saved-jobs.ts`; `fetchLiveJobByPublicId` semantics for public ids.
- Produces:
  - `type SavedJobsStore = { listIds(userId): Promise<string[]>; save(userId, job: {jobId; company; role; jobUrl: string|null}): Promise<"created"|"exists">; unsave(userId, jobId): Promise<boolean>; findJobs(jobIds: string[]): Promise<{jobId; company; role; jobUrl: string|null}[]> }`
  - `importSavedJobs(store, userId, rawIds: unknown): Promise<{imported: number; alreadySaved: number; skipped: number}>`
  - Routes: `GET /api/saved-jobs` returns `{ok, jobIds}`; `PUT /api/saved-jobs` body `{jobId}`; `DELETE /api/saved-jobs` body `{jobId}`; `POST /api/saved-jobs/import` body `{jobIds}` (max 200).

- [ ] **Step 1: Write failing tests** with an in-memory store: import of 3 ids where one is unknown to `findJobs` gives `{imported:2, alreadySaved:0, skipped:1}`; running it again gives `{imported:0, alreadySaved:2, skipped:1}`; `findJobs` is called once per import (no per-id calls); unsave deletes only a row whose status is `saved`, and returns false for an `applied` row; routes: 401 signed out, 400 for `jobIds` over 200 or non-strings, extra keys such as `userId` rejected, user B cannot see or delete user A's row.
- [ ] **Step 2: Run** `node --import tsx --test lib/saved-jobs/__tests__/*.test.ts`. Expect FAIL.
- [ ] **Step 3: Implement** the store over the session Supabase client: `save` is `insert ... on conflict do nothing` through the unique index and reports `exists`; `findJobs` is one `in()` query on the live jobs table (the existing public-id columns, read from `fetchLiveJobByPublicId`; add the batch query in this file, not in the modified `lib/jobs-catalog.ts`). Every call filters by `user_id`. Routes validate with zod `.strict()` and return the existing `publicErrorResponse` shapes.
- [ ] **Step 4: Run** tests. Expect PASS.
- [ ] **Step 5: Commit** `feat(saved-jobs): server store, routes, idempotent import`.

### Task 3: Browser list moves to the server, once

**Files:**
- Create: `lib/saved-jobs/client.ts`, `hooks/use-saved-jobs.ts`
- Modify: `components/jobs/JobFeed.tsx:313`, `components/jobs/JobDecision.tsx:59-102`, `components/profile/RecommendedJobsSection.tsx:648,677,2092`, `hooks/use-saved-jobs-badge.ts`; `lib/saved-jobs-storage.ts` becomes read-only legacy helpers (`readSavedJobIds`, plus `clearLegacySavedJobs(userId)`)
- Test: `lib/saved-jobs/__tests__/migrate.test.ts`

**Interfaces:**
- Produces: `migrateLegacySavedJobs(deps: {userId; storage: Pick<Storage,"getItem"|"setItem"|"removeItem">; post: (jobIds: string[]) => Promise<{ok: boolean}>}): Promise<"migrated"|"nothing"|"already"|"failed">`. Marker key `wg-saved-migrated:<userId>`.
- Produces: `useSavedJobs(userId: string | null): { savedIds: Set<string>; toggle(jobId: string): Promise<boolean>; ready: boolean }`.

- [ ] **Step 1: Write failing tests** with a fake storage: legacy list of 2 ids and no marker posts once, sets the marker and removes the legacy key, returns `"migrated"`; second call returns `"already"` and does not post; empty or missing legacy key returns `"nothing"` and sets the marker; `post` failing returns `"failed"`, leaves the legacy key and sets no marker; corrupt JSON returns `"nothing"` without throwing.
- [ ] **Step 2: Run** `node --import tsx --test lib/saved-jobs/__tests__/migrate.test.ts`. Expect FAIL.
- [ ] **Step 3: Implement** `migrateLegacySavedJobs` and the hook (runs the migration once on first signed-in mount, then loads ids with `GET /api/saved-jobs`; `toggle` is optimistic and rolls back on failure with the existing toast). Replace the four consumers; remove the `wg-saved-jobs` window event and the raw `localStorage` read in `JobDecision.tsx`.
- [ ] **Step 4: Run** the test, `npm run typecheck`, and open `/jobs` once in the preview: save a job, reload, it stays saved; the tracker shows it under Saved.
- [ ] **Step 5: Commit** `feat(saved-jobs): use server list, migrate browser list once`.

### Task 4: Tailoring from a resume document

**Files:**
- Create: `lib/tailoring/document-source.ts`
- Modify: `lib/tailoring/service.ts:25-33`, `lib/tailoring/handle.ts`, `lib/validation/tailoring.ts`, `lib/tailoring/index.ts`
- Test: `lib/tailoring/__tests__/document-source.test.ts`, extend `lib/tailoring/__tests__/route.test.ts`

**Interfaces:**
- Produces: `type BulletRef = {sectionId: string; itemId: string; bulletId: string}`; `buildDocumentSource(doc: ResumeDocument): { source: SourceDocument; refs: Map<string, BulletRef> }` where line ids are `L1..Ln` over visible bullets only (they must fit `MAX_SOURCE_ID_CHARS`), in document order.
- Produces: `RunTailoringParams.source?: SourceDocument` (when set, used instead of `buildSourceLines(resumeText)`; `resumeText` becomes optional).
- Produces: request schema `{ jobId, documentId?: uuid }` (strict); each response suggestion gains `bulletId: string | null` (null on the profile-text path).

- [ ] **Step 1: Write failing tests.** `document-source`: hidden section bullets and blank bullets are absent; ids are `L1..Ln`; `refs.get("L2")` points at the second visible bullet; a document with no visible bullets returns zero lines. Route: with `documentId`, `loadResume` is not used and the document comes from the store scoped to the session user; another user's `documentId` gives 404 and no model call; zero lines gives 400 "Add some bullet points to this resume first." with `run` and `record` not called; empty job description gives 400 with `run` and `record` not called; a verified suggestion is returned with its `bulletId`; a suggestion citing an unknown line is dropped by the existing verifier (assert `rejectedCount`); the call without `documentId` behaves exactly as today (existing tests stay green).
- [ ] **Step 2: Run** `node --import tsx --test lib/tailoring/__tests__/*.test.ts`. Expect the new tests to FAIL.
- [ ] **Step 3: Implement.** `buildDocumentSource` and the optional `source` parameter; in `handle.ts` add an injectable `loadDocumentSource` dependency defaulting to the resume-studio store (`resumeStudioServer()`), map each verified suggestion's `sourceId` through `refs`. Do not change `verify.ts`, `prompt.ts` or `source.ts`.
- [ ] **Step 4: Run** the tailoring tests and `npm run typecheck`. Expect PASS.
- [ ] **Step 5: Commit** `feat(tailoring): tailor from a resume document's bullets`.

### Task 5: Pure edits for accepting suggestions

**Files:**
- Modify: `lib/resume-studio/edit.ts`
- Test: extend the existing `lib/resume-studio/__tests__/edit.test.ts` (read the file name first; create `edit-tailor.test.ts` if none)

**Interfaces:**
- Produces: `replaceBulletText(doc, bulletId: string, text: string, expectedOldText: string): ResumeDocument`; `addSkill(doc, skill: string, newId: () => string): ResumeDocument`. Both follow the file's rule: the same reference comes back when nothing applies.

- [ ] **Step 1: Write failing tests:** replace works and does not mutate the input; unknown id returns the same reference; `expectedOldText` not matching the current text returns the same reference (the line changed since the run); empty or over-`RESUME_LIMITS` text returns the same reference; `addSkill` appends to the skills section's tags, creates a visible skills section with one item when none exists, ignores a case-insensitive duplicate, trims, and respects the tag cap.
- [ ] **Step 2: Run** the file. Expect FAIL.
- [ ] **Step 3: Implement** both with the existing `withItem` helper; new item and section ids come from the caller-supplied `newId`, as the other add functions do.
- [ ] **Step 4: Run.** Expect PASS.
- [ ] **Step 5: Commit** `feat(resume-studio): edits for tailoring suggestions`.

### Task 6: One tailored copy per job

**Files:**
- Modify: `lib/resume-studio/store.ts:32-40`, `lib/resume-studio/handlers.ts`
- Create: `app/api/resume-documents/copy/route.ts`
- Test: `lib/resume-studio/__tests__/copy.test.ts`

**Interfaces:**
- Produces: `ResumeDocumentStore.insertCopy(userId, input: {title; content; target: {jobId; title; company; text: string | null}}): Promise<StoredResumeDocument | "exists">`; `ResumeDocumentStore.findByTarget(userId, jobId): Promise<StoredResumeDocument | null>`.
- Produces: `handleCreateCopy({userId, store, body, loadJob})` for `POST /api/resume-documents/copy` body `{ jobId: string }` (strict). Returns the existing copy when one exists for that job; otherwise copies the user's base content (creating the base through `handleEnsureBase` first) and fills the `target_*` columns from the live job. Per-user cap of 50 copies, 409 beyond that.

- [ ] **Step 1: Write failing tests:** first call creates a copy titled `Resume for <company>` with `isBase:false` and target fields filled; second call with the same job returns the same id; two concurrent calls end with one row (store returns `"exists"` for the loser, handler returns the winner); unknown job gives 404; no session gives 401; the copy's content equals the base content and editing the copy leaves the base unchanged; the 51st copy gives 409.
- [ ] **Step 2: Run** `node --import tsx --test lib/resume-studio/__tests__/copy.test.ts`. Expect FAIL.
- [ ] **Step 3: Implement** the store methods (user id filter on both, `target_job_text` set to the job description truncated to 20,000 characters) and the handler, reusing `HandlerResult`, `precondition` and `storeFailure` from `handlers.ts`.
- [ ] **Step 4: Run.** Expect PASS.
- [ ] **Step 5: Commit** `feat(resume-studio): per-job resume copies`.

### Task 7: Job tab, accept and reject, and track

**Files:**
- Create: `components/resume-studio/JobPanel.tsx`
- Modify: `components/resume-studio/ResumeEditor.tsx` (add a `job` tab when the document has a target job, read-only wiring only), `components/jobs/JobDecision.tsx` (Tailor button), `lib/messages.ts`
- Test: `lib/resume-studio/__tests__/job-panel.test.tsx`

**Interfaces:**
- Consumes: `POST /api/tailoring {jobId, documentId}` (T4), `replaceBulletText` and `addSkill` (T5), `Apply` from `ItemEditor`, `PATCH /api/applications/[id]` and `POST /api/applications` (T1; the POST body carries `job_id` and `resume_document_id`).
- Produces: `JobPanel({ documentId, jobId, jobTitle, company, doc, apply, newId })`.

- [ ] **Step 1: Write failing tests** (render with a fake fetch): suggestions show the old line, the new line and the job requirement; "Accept" calls `apply` once with a change that rewrites that bullet, so undo works; "Reject" hides it without calling `apply`; a suggestion whose `sourceText` no longer matches the bullet shows "This line changed" and its Accept is disabled; each gap has "I have this" which adds a skill and "Not for me" which dismisses it; nothing is added before the click; a 402 shows the existing limit notice; "I applied" creates or updates one tracker row (status `applied`, with `resume_document_id`) and a second click does not create another.
- [ ] **Step 2: Run** `node --import tsx --test lib/resume-studio/__tests__/job-panel.test.tsx`. Expect FAIL.
- [ ] **Step 3: Implement** the panel with the privacy line from `JobTailoringPanel.tsx` unchanged. Phone layout: it is the fourth tab beside Edit, Preview and Check; touch targets `min-h-11`. In `JobDecision.tsx` add "Tailor resume" which calls `POST /api/resume-documents/copy` and routes to `/documents/resume/<id>?tab=job`. The existing `JobTailoringPanel` on the job page is left as it is.
- [ ] **Step 4: Run** the test, `npm run typecheck`, `npm run lint`. Then in the preview: job, Tailor resume, accept one suggestion, print to PDF, I applied, row appears in the tracker with no retyping.
- [ ] **Step 5: Commit** `feat(resume-studio): job tab with verified suggestions and track`.

### Task 8: Data paths and full run

**Files:**
- Modify: `lib/account/data-map.ts:93` only if the new columns need listing; test in `lib/account/__tests__/`

- [ ] **Step 1: Write a failing test** that the `applications` data-map entry exports `job_id` and `resume_document_id` (or that the export selects all columns; read the entry first and skip the change if it already does).
- [ ] **Step 2: Run** `npm test`. Expect only that test to fail.
- [ ] **Step 3: Adjust** the data-map entry.
- [ ] **Step 4: Run** `npm test`, `npm run typecheck`, `npm run lint`. Expect all green.
- [ ] **Step 5: Commit** `chore(account): export new application columns`.

---

## Self-review

- **Spec coverage:** 5.6 reuse and verifier (T4), before/after with requirement (T7), confirmed keywords and skills (T5, T7), no invention (verifier untouched, T4 test); 5.7 item 7 server saved plus `saved` stage plus one-time migration (T1 to T3); phase 5 "done when" job, tailored copy, download, tracker with no retyping (T6, T7).
- **Types:** `BulletRef`, `buildDocumentSource`, `replaceBulletText`, `addSkill`, `insertCopy`, `findByTarget`, `migrateLegacySavedJobs`, `SavedJobsStore` are each defined once and used with those names.
- **Not built:** pasted-link jobs, cover-letter changes, DOCX, share links, the match breakdown panel (phase 4 owns it), the legacy `job_tracker_entries` pipeline counts on the home dashboard.
