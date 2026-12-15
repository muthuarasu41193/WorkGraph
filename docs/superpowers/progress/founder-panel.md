# Founder panel programme: progress report

Plan: [2026-12-14-founder-control-panel.md](../plans/2026-12-14-founder-control-panel.md).
Phase specs: [2026-12-14-founder-panel-phases.md](../plans/2026-12-14-founder-panel-phases.md).
Runbook: [../../ops/founder-panel-runbook.md](../../ops/founder-panel-runbook.md).

## Phase 0: safety and runbook

Status: see the PR and deployment lines at the end of this section (filled in after merge).

### What shipped
- `docs/ops/founder-panel-runbook.md`
- `supabase/verify-live-schema.sql` (read-only, one ok/missing row per check)
- `supabase/founder-panel-run-now.sql` (empty skeleton, one transaction)
- This report. No product code changed.

### Production environment variable names (Vercel project `work-graph`, read-only check, names only)
Present in production: `ADMIN_EMAILS`, `ADZUNA_APP_ID`, `ADZUNA_APP_KEY`,
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GROQ_API_KEY`.

Not present in production: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`,
`RESEND_API_KEY`, `WORKGRAPH_EMAIL_FROM`, `CRON_SECRET`, `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_URL`,
`NEXT_PUBLIC_USD_INR_RATE`, `EMPLOYER_ADMIN_SECRET`.

What that means: paid checkout and the payment webhook cannot work in production until the
`RAZORPAY_*` names are set (the plan says payments are live; the owner should confirm whether they are
set somewhere else, for example as a team-level shared variable, which this check does not list).
Emails cannot be sent without `RESEND_API_KEY`. The daily cron route `/api/sync-community-jobs` may
reject calls if it expects `CRON_SECRET`.

### Latest production deployment before this PR
`dpl_A7NPiFeaEESAmo4TGumg4N3PdXVo`, state READY, commit `0df9831` (PR #87).

### Baseline on `origin/main` (commit 0df9831)
All four were run locally on 15 December 2026 (Node 26, after `npm ci`):

| Check | Result |
|---|---|
| `npm run typecheck` | passed (exit 0) |
| `npm run lint` | **failed before this phase**: 92 problems, 38 errors, 54 warnings (exit 1). 37 errors are "Calling setState synchronously within an effect" (React compiler rule), 1 is `no-explicit-any`. Not fixed here (no product code changes). Later phases must not add new lint problems; judge them against this number. |
| `npm test` | 1253 tests, 1253 passed, 0 failed, 0 skipped |
| `npm run build` | passed (exit 0) |

The CI check `Verify production build` does not depend on lint passing.

### What the owner must do
See the runbook. In short: export the database, run `supabase/verify-live-schema.sql`, confirm
Supabase email confirmation is on, confirm the Vercel plan, and confirm the Razorpay variables.

## Phase 1: founder role and one central permission check

Status: PR and deployment lines are at the end of this section (filled in after merge).

### What shipped
- Migration `supabase/migrations/20261220120000_founder_roles_and_access.sql`, also appended to
  `supabase/founder-panel-run-now.sql` with a founder seeding statement (placeholder `YOUR_LOGIN_EMAIL`).
  Tables: `staff_roles`, `account_status`, `features` (five keys seeded), `access_grants`, `admin_audit_log`.
  All have row level security with no policy for `anon` or `authenticated`, and privileges revoked from them.
  The last founder cannot be deleted or demoted. The audit log cannot be updated, deleted or truncated.
- `lib/access/`: pure `decideAccess` (suspended, founder, feature off, block, grant, paid plan, free limit,
  deny, with a trace), `loadAccessInputs`, `getStaffRole`/`resolveStaffRole`, `requireStaffPage`/`requireStaffApi`,
  `getAvailableFeatures`, `getUserEntitlements`, `checkFeatureLimit`, `getFeatureUsage`.
- `canUse()` keeps its signature and delegates. New reasons `suspended`, `disabled`, `blocked`; new tier `founder`.
  The cover letter, tailoring and match handlers were not changed.
- `lib/db/missing-relation.ts`: shared "table or function is missing" check (`42P01`, `42883`, `PGRST205`, `PGRST202`).
- The four `/admin/*` pages and the three `/api/admin/vault/*` routes now use `requireStaff*("admin")` (404 for everyone else).
- Settings shows "Founder access" for the founder instead of the Pass box and pricing link.
- Account export and delete now include `staff_roles`, `account_status`, `access_grants`. Deleting the last founder's account
  is refused by the database until another founder exists.

### Legacy mode (before the SQL is run)
A missing new table means: not suspended, feature on, no grants, no role row. Behaviour is unchanged for everyone
except one deliberate change: a user whose Supabase-confirmed email is in `ADMIN_EMAILS` counts as founder
(unlimited use, can open `/admin/*`). This bridge switches itself off as soon as the table has any founder row.
Any other database error (not "missing") denies, as the old gate did. If roles cannot be read, nobody is staff.
Admin pages now also require the admin's email to be confirmed in Supabase Auth (they did not before).

### What the owner must do
1. Export the database (runbook section 2), then edit the last statement of `supabase/founder-panel-run-now.sql`
   (replace `YOUR_LOGIN_EMAIL`) and run the whole file in the Supabase SQL editor. It is one transaction and safe to run twice.
2. After it runs, check `select * from staff_roles;` shows your user as `founder`.

### Known limits
- Phase 1 has no screen to grant or block access; that is Phase 3. `access_grants` only matters once rows exist.
- Each paid-feature check now makes four small extra reads (role, suspension, feature switch, grants) in parallel,
  plus one Auth lookup for `ADMIN_EMAILS` users (cached 5 minutes per instance). The profile layout runs one check per render.
- `ADMIN_EMAILS` is not removed; it stays the bridge until a founder row exists.

### Phase 1 result (after merge)
- PR: https://github.com/muthuarasu41193/WorkGraph/pull/89, merged as `3a68e6f`.
- Production deployment `dpl_7jyB8CXAoKLRjJ8zGwYqwCT5esSM`: READY. `get_runtime_errors` (1 hour): none.
- `/`, `/pricing`, `/jobs` return 200. `/admin/metrics` signed out shows the "page could not be found" page with `noindex`
  but HTTP status 200, because `app/loading.tsx` makes Next stream the response before `notFound()` runs. That is
  existing behaviour (the old gate called `notFound()` in the same place), not a data leak. `/admin/inventory` and
  an unknown URL return 404 as expected for non-streamed paths only where noted; fixing the status code is a later task.
- Tests: typecheck pass; `npm test` 1325/1325 (baseline 1253); build pass; lint 92 problems / 38 errors (unchanged from baseline).
- CI: `build` and `ingest-tests` passed on the PR.
