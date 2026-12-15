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
