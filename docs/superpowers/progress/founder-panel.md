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
  existing behaviour (the old gate called `notFound()` in the same place), not a data leak: `/admin/inventory` behaves the
  same, only the status code differs from a true 404. Fixing the status code is a later task.
- Tests: typecheck pass; `npm test` 1325/1325 (baseline 1253); build pass; lint 92 problems / 38 errors (unchanged from baseline).
- CI: `build` and `ingest-tests` passed on the PR.

## Phase 2: AI limits and cost tracking

Status: PR and deployment lines are at the end of this section (filled in after merge).

### What shipped
- Migration `supabase/migrations/20261221120000_ai_limits_and_cost.sql`, appended to `supabase/founder-panel-run-now.sql`
  before the founder seeding statement (the seed stays last). It adds `ai_usage`, `ai_pricing` (seeded with
  `openai/gpt-oss-120b` at $0.15 / $0.60 per million tokens), `ai_settings` (one row: $25 monthly budget, 150 AI
  uses per user per day, alert at 80%), the Postgres functions `reserve_feature_use` (atomic count and record under
  an advisory lock) and `ai_spend_since`, the feature keys `resume_parse` and `resume_analysis`, and extends the
  `feature_usage` check list for them. All new tables have row level security, no policy for `anon` or
  `authenticated`, and privileges revoked from them.
- `lib/ai/`: `trackedChatCompletion` is now the only code path to Groq chat completions (a test fails if any other file
  calls it). It records provider-reported tokens, or a flagged estimate, plus cost from `ai_pricing`. It never stores
  prompts or answers. A recording failure is logged and never fails the request. `gateAiFeature` wraps `canUse` with
  the atomic reserve and the per-user daily ceiling (not applied to the founder). `checkAiBudget` logs a server
  warning when month spend passes the alert level; `getAiSpendSummary` returns the numbers for the admin dashboard.
- All Groq call sites (cover letters, tailoring, match, job ask, ATS score, resume analyze, resume parse, talent
  intelligence) go through the wrapper, and usage is attributed to the user and feature.
- Gated through `canUse` plus the reserve: `/api/ats-score`, `/api/v2/ats-score`, `/api/parse-resume`,
  `/api/v2/parse-resume`, `/api/resume/analyze`, `/api/talent-intelligence/analyze`. Each also has a cheap in-memory
  guard of 10 calls a minute per user and feature. Over the limit they answer 402 `limit_reached` (with `message`,
  `used`, `limit`, `resetsAt`, `upgradeUrl: "/pricing"`); a failed check answers 503.
- Free monthly limits (in `lib/subscription/index.ts`): resume parse 20, resume analysis 20, ATS score 20,
  talent intelligence 10. Paid Passes and the founder are unlimited per month. Paid users stop at the daily ceiling.
- A use is given back when the AI step fails; a saved Talent Intelligence report (cached) does not use up a run.
- The three screens that showed the raw error text now show the readable `message` for a limit answer
  (`apiErrorMessage`).
- Account export and delete include `ai_usage` (cost rows only, no content).

### Legacy mode (before the SQL is run)
- `reserve_feature_use` missing: the old count-then-record path is used.
- `feature_usage` still has the old check list: recording a `resume_parse` or `resume_analysis` use is silently skipped,
  so those two stay effectively uncounted (as before this phase) until the SQL is run. The in-memory 10 a minute guard
  still applies. `ats_score` and `talent_intelligence` are counted immediately, so a free user is limited to
  20 and 10 a month from deploy time.
- `ai_usage` missing: nothing is recorded, nothing fails. Prices fall back to the built-in $0.15 / $0.60.
- Any other database error on the reserve or daily count denies the call (503), as the existing gate does.

### What the owner must do
1. Export the database, then run `supabase/founder-panel-run-now.sql` (edit the founder email at the end first).
2. Confirm current Groq prices at groq.com and update the row in `ai_pricing`. Set `ai_settings` (budget, daily ceiling,
   alert level) to what you want. Until then the seed values above apply.
3. Check the server log for `[ai/budget]` warnings; there is no email alert yet.

### Known limits
- The atomic reserve is tested in PGlite (one connection), which proves the counting and boundaries. True simultaneous
  connections are protected by the advisory lock in the function; that part is not exercisable in PGlite.
- Cover letters, tailoring and match keep their existing count-then-record gate (their handlers were not changed apart
  from tagging the AI call with the user), so a burst can still slightly overshoot those three limits.
- Token counts for failed calls are zero (the provider reports none); successful calls without provider usage are estimates.
- The budget check runs at most every 10 minutes per server instance, after an AI call.
- A free user who has used their 10 Talent Intelligence runs cannot re-open an old saved report until the month resets.

### Phase 2 result (after merge)
- PR: https://github.com/muthuarasu41193/WorkGraph/pull/91, merged as `925a680`.
- Production deployment: READY.
- Tests: `npm test` 1375/1375.

## Phase 3: admin panel v1

Status: PR and deployment lines are at the end of this section (filled in after merge).

### What shipped
- Migration `supabase/migrations/20261222120000_admin_panel_v1.sql`, appended to `supabase/founder-panel-run-now.sql`
  before the founder seeding statement (the seed stays last). It adds `admin_notes` (staff-only notes, row level security,
  no policy for `anon` or `authenticated`, service role can insert and read but not edit) and indexes for signups,
  audit filters, complimentary grants and suspended accounts.
- Shared admin shell (`app/admin/layout.tsx`): role badge, navigation that only lists what the role may open, read-only
  label for support. Existing metrics, inventory and vault pages are linked from it and keep their own checks.
- `/admin`: users, signups (7 and 30 days), paid versus complimentary Passes, cash collected (from `payments`), AI cost this month.
- `/admin/users`: search (name, email or id), filters (plan state, role, status, signup date), sort, 25 per page (page cap 1000),
  CSV export (founder and admin) of id, email, name, signup date, plan state and status only. Formula-looking cells
  (`=`, `+`, `-`, `@`, tab, carriage return) get a leading quote. Export is a POST, is audited and is capped at 2,000 rows.
- `/admin/users/[id]`: account facts, last sign-in (Supabase Auth admin API), plan with expiry, grants, payments, feature and
  AI usage totals, notes, recent admin activity. No resume, document or prompt content is read anywhere in this code.
- Actions (founder and admin only, support gets 403): grant a feature, block a feature (both with optional expiry and reason),
  complimentary Pass days (a `plan` grant for `premium`, never a payment row), extend a grant, revoke a grant, suspend,
  reactivate, add a note. Every action is validated with zod (strict, unknown keys rejected), the target user comes from the
  URL, and a grant id must belong to that user (so another account's grant id is "not found"). Destructive actions ask for confirmation.
- `/admin/simulator`: runs the same `loadAccessInputs` and `decideAccess` as the product and shows role, plan, expiry,
  grants and blocks, usage left, the final decision and the full rule trace. It changes nothing and records no use.
- `/admin/audit` (admin and founder): search by action prefix or user id, 50 per page.
- `/admin/staff` (founder only): add by email or id, change between admin and support, remove. Nobody can change their own
  role, a founder row cannot be changed from the panel (founders are added by SQL; the database also locks the last one),
  and the founder role cannot be granted from the panel.
- Every write goes through POST routes: `/api/admin/users/[id]/actions`, `/api/admin/users/export`, `/api/admin/staff`. Each checks
  the role on the server before reading the body and refuses a cross-site Origin. The audit entry is written first: no audit
  entry means no change; if the change then fails, a `.failed` entry is added. Audit details never contain note text
  (only its length) and never resume content.
- Account export and delete include `admin_notes`.
- Signed-out `/admin/*` pages now return a real HTTP 404 (middleware rewrites them to a missing route). This only checks
  whether a session exists. The real staff check still runs on every page and API route. Signed-in people who are not
  staff still see the not-found page with status 200 (the root `loading.tsx` streams first); that is a cosmetic limit, no data leaks.

### Legacy mode (before the SQL is run)
- Pages that need a new table show an "Apply the SQL bundle first" notice instead of crashing (notes, grants, status, audit,
  staff, complimentary counts). Reads that cannot be answered say "Not set up".
- Actions refuse with HTTP 503 and `setup_required`. Nothing is changed and nothing pretends to succeed. Writes also refuse
  when the audit log table is missing, because every change must be audited.
- While `staff_roles` is missing, the `ADMIN_EMAILS` bridge from Phase 1 still makes those users founder, so they can open
  the panel and read it. The staff page shows the setup notice.

### Tests
- New `lib/admin/__tests__`: permission matrix for every action (support 403 and nothing written, admin and founder allowed
  and audited), IDOR attempts (grant ids from another user), self and founder protection, staff rules, export (CSV
  injection, support refused, audit), simulator against the same decision function, legacy mode for every table,
  real database failures, pglite migration tests (idempotent, additive, no access for `anon`/`authenticated`, notes
  cannot be edited), source checks that every page and route enforces the role, and axe checks on the filter form and shared parts.

### What the owner must do
1. After exporting the database, run `supabase/founder-panel-run-now.sql` (edit the founder email at the end first). Until you do,
   the new admin screens show the setup notice and refuse changes.
2. Open `/admin/staff` to add admin or support staff if you want them.

### Known limits
- The users list searches `profiles` with prefix match on email and contains-match on name, so it is a scan of a small table, capped by page size.
  If the user count grows into the tens of thousands, add a trigram index.
- Complimentary access is shown as a count of active plan grants (one grant is normally one user).
- The user page loads at most 2,000 usage rows and 50 payments, grants and notes per user.
- "Last sign-in" is read from Supabase Auth for the one user being viewed, never in bulk.
- Signed-in non-staff users still get status 200 with the not-found page on `/admin/*` (see above).

### Phase 3 result (after merge)
- PR: https://github.com/muthuarasu41193/WorkGraph/pull/92, merged as `47e9ad0928dcdbc5459137c403bfacc2fdc18371`.
- Production deployment: READY.
- Tests: `npm test` 1446/1446.

## Phase 4: plans and features editable

Status: PR and deployment lines are at the end of this section (filled in after merge).

### What shipped
- Migration `supabase/migrations/20261223120000_plans_and_features.sql`, appended to `supabase/founder-panel-run-now.sql` before the
  founder seeding statement (the seed stays last). Tables `plans` (key, name, description, tier free/premium/pro, price in US cents,
  duration days, visible, active, sort, earlier rupee amounts) and `plan_features` (plan, feature, limit, period). Seeds copy the code:
  free (limits from `LIMITS`), `pass_30` ($3.99, 30 days), `pass_90` ($8.99, 90 days), `pro` (not for sale). Row level security,
  no policy for `anon` or `authenticated`, privileges revoked; the server can read, insert and update but not delete. The database
  refuses negative or huge prices, bad keys, limits outside -1 to 1,000,000, and a Pass that is for sale without a price of at least $1 and a length.
- `lib/plans/`: the catalog reader (30 second cache; tables missing means the built-in plans; a real failure serves the last good copy
  or reports an error), per-feature limits, the pricing page data, and the built-in fallback that mirrors the SQL seed (a test compares them).
- `decideAccess` now takes the free cap and the Pass cap from the plan tables (`-1` unlimited, `0` not included). The seeded Pass caps are
  unlimited, so nothing changes until someone edits a limit. A real failure reading the plan tables denies, as the other access reads do.
  Founder and feature grants ignore plan caps; a complimentary Pass grant obeys the Pass cap.
- Checkout and verification: the browser still sends only a plan key. The server reads the plan and its USD price from the plan table (or
  the built-in plan) and converts it through `lib/billing/usd.ts`. When a price is edited the old rupee amount is saved on the plan, so an
  order opened before the edit still verifies (the built-in amounts and `legacyAmountsPaise` stay accepted too). Verification still works for
  a plan that was switched off after the order. Plan table unreadable: order creation and verification answer 503 and change nothing.
- Admin: `/admin/plans` (create a Pass, edit name, description, price, length, visibility, for-sale switch, order) and `/admin/features`
  (switch a feature on or off, AI credit cost, limits per plan, register a new feature key). Founder and admin can edit; support sees the
  pages read-only. Routes `/api/admin/plans` and `/api/admin/features` are POST only, same-origin checked, role checked before the body is read,
  strictly validated (slug keys, price 0 to $1000 in whole cents, a price above $100 needs the confirm flag, new plans start switched off,
  free and pro cannot get a price or be put on sale), and audited first (`plan.create`, `plan.update`, `feature.register`,
  `feature.set_enabled`, `feature.set_credit_cost`, `limit.set`, with old and new values). Editing a plan never writes to `profiles`, so no paid period
  is shortened.
- Registering a feature key adds a catalog row only. The screen says so and that code still has to call `canUse`;
  `docs/superpowers/plans/add-a-feature.md` lists every step.
- The pricing page (and the home page pricing block) read plans, prices, lengths and free limits from the catalog, with the built-in plans as
  fallback. Feature components no longer import the price or limit constants (a test checks this). In legacy mode the page text is unchanged
  ($3.99 and $8.99 Passes, 3 cover letters and 2 tailorings free).

### Legacy mode (before the SQL is run)
- Plans, prices and limits come from `PASS_PLANS` and `LIMITS` exactly as before; checkout charges the same rupee amounts.
- The admin screens show the "Apply the SQL bundle first" notice and the built-in values read-only, and every edit answers 503
  `setup_required` without changing or auditing anything.

### What the owner must do
1. After the export, run `supabase/founder-panel-run-now.sql` (it already contains this phase). Until then plan edits are refused.
2. Open `/admin/plans` and `/admin/features` to confirm the seeded values match what you sell.

### Known limits
- Only the monthly period is enforced (the column accepts day and none for later; rows with those are ignored).
- A Pass holder is matched to the most generous cap across Pass plans, because the profile stores a tier, not which Pass was bought.
- Plan edits reach each server within about 30 seconds (the server you edit on updates at once).
- The AI credit cost is stored for reporting; nothing reads it yet.
- If the exchange rate variable changes, amounts of orders opened before the change at the old rate are not remembered (existing behaviour).

### Phase 4 result (after merge)
- PR: https://github.com/muthuarasu41193/WorkGraph/pull/93, merged as `37a9e74bac6deb88944a33ffaae27f8205c00a83`.
- Production deployment `dpl_D491mPGYSs2dS3hhnmWiazuUCpcP`: READY. `get_runtime_errors` (1 hour): none.
- `/`, `/pricing`, `/jobs` return 200. `/pricing` shows $3.99, "Charged as ₹379", 3 cover letters and 2 tailorings per month free, as before. Signed-out `/admin/plans` and `/admin/features` return 404.
- Tests: typecheck pass; `npm test` 1524/1524 (baseline 1446); build pass; lint 92 problems / 38 errors (unchanged).
- CI: `build` and `ingest-tests` passed on the PR.

## Phase 5: billing fixes and customer billing page

Status: PR, deployment and test lines are at the end of this section (filled in after merge).

### What shipped
- Migration `supabase/migrations/20261224120000_payment_webhook_events_and_refunds.sql`, appended to `supabase/founder-panel-run-now.sql`
  before the founder seeding statement (the seed stays last). It adds `payment_webhook_events` (provider, event id unique, type, a hash of
  the body, status, times; the body itself is never stored; row level security, no access for `anon` or `authenticated`), the columns
  `payments.refunded_at` and `payments.refund_amount_paise`, and allows the payment status `refunded`.
- Razorpay webhook (`lib/billing/webhook.ts`, `refund.ts`, `webhook-store.ts`): signature check and grant idempotency unchanged.
  - Each event is recorded once by the `x-razorpay-event-id` header. A repeat of an event that was handled answers 200 and does nothing.
    An event that failed earlier (we answered 500) is processed again when the provider retries.
  - `payment.failed` marks a payment that is still `created` as `failed` (a paid payment is never downgraded). A later successful payment
    on the same order still works (the claim now accepts `failed` as well as `created`).
  - `refund.processed` (money has moved) is acted on. `refund.created` and `refund.failed` change nothing.
  - Full refund of a Pass payment that was applied: status `refunded`, and the profile expiry drops by only that payment's plan days.
    It never goes below now, never below now plus the unused days of the user's other paid Passes, and never later than before.
    `access_grants` (complimentary access) are never read or changed.
  - Partial refund: the amount and time are recorded, the status stays `paid`, no days are removed. If partial refunds add up to the
    price (Razorpay sends the running total), it is treated as a full refund.
  - Refund before the payment was captured: the payment is marked `refunded` and no days are ever granted; the late capture event is
    acknowledged and ignored. A refund for a payment we do not know is acknowledged and ignored.
  - Vault payments only get their payment status recorded. `lib/vault/refunds.ts` and vault refund semantics are untouched.
  - If removing the days fails, the payment status is put back and the webhook answers 500, so the provider's retry finishes the job.
  - The verify route refuses a refunded payment (409) so it cannot be re-applied.
- Customer page `/account/subscription` (`/billing` redirects to it; signed-out visitors go to login): plan status that uses the same access
  logic (founder, paid Pass with expiry, complimentary access, expired, free, each labeled plainly), usage this month against limits, payment
  history (own rows only, read with the session user id, never an id from the browser), and the existing checkout to buy or extend a Pass.
  When Razorpay keys are missing or no Pass is for sale it shows "Payments are not available right now", not an error. Linked from the
  settings Pass box.
- Admin `/admin/payments` (status filter, 25 per page, page cap 1000, refunds and failed visible) and `/admin/subscriptions` (paid Passes,
  complimentary access, founders and manual feature grants in separate labeled sections, 50 shown per section with the total; a paid Pass
  with no payment row says "No payment on record" instead of inventing one). Founder, admin and support can open them, read-only.
  Signed-out requests get a real 404 (the existing edge rule for `/admin/*`).
- Pricing page: the internal tax TODO no longer renders. `PASS_PRICE_NOTE` says "Prices are shown in US dollars and charged in rupees."
  `PASS_TAX_STATEMENT` in `lib/billing/plans.ts` is empty; put "incl. of applicable taxes" or "+ GST" there when the tax position is
  confirmed and it will show after the note. The Monthly/Annual toggle now reads the real lengths ("30 days" / "90 days"); checkout mapping is
  unchanged. The Pro tier box is gone. Prices and limits still come from the plan catalog.

### Legacy mode (before the SQL is run)
- While `payment_webhook_events` is missing the webhook behaves as before: successful payments are granted, everything else answers 200
  and changes nothing. If the event log cannot be read for another reason, a successful payment is still granted; other events answer 500 so
  the provider retries later.
- The customer page and admin payments page work without the refund columns (refund details are simply absent; the admin page says so).
- The migration only touches `payments` when that table exists.

### What the owner must do
1. After exporting the database, run `supabase/founder-panel-run-now.sql` (it already contains this phase). Until then refunds and failed
   payments are not recorded and the admin pages show the setup notice for refund details.
2. In the Razorpay dashboard, make sure the webhook is on and subscribed to `payment.captured`, `payment.failed` and `refund.processed`
   (and `order.paid`). Set `RAZORPAY_WEBHOOK_SECRET` on Vercel. Without the Razorpay variables checkout shows "not available".
3. Refunds are still issued in the Razorpay dashboard. WorkGraph only records them; it never issues a refund.
4. Decide the tax wording and put it in `PASS_TAX_STATEMENT`.

### Known limits
- Days removed are the current plan length, not what was granted at purchase time; a plan whose length was edited after purchase removes the new length.
- If a refunded payment's plan no longer resolves, the refund is recorded but no days are removed (logged as such).
- Without the event id header the webhook falls back to its earlier behaviour (successful payments only).
- Event ids are kept forever (small rows); there is no cleanup job.

### Phase 5 result (after merge)
- PR: https://github.com/muthuarasu41193/WorkGraph/pull/95, merged as `bc7fa22b21a7d0e2a000ec05adfe6e9820615ded`.
- Production deployment `dpl_3gLPXbznyZDxgAfe4vyUrTqd95s3`: READY, aliased to getworkgraph.com. `get_runtime_errors`: none.
- `/`, `/pricing`, `/jobs` return 200. `/pricing` no longer contains any TODO text, shows "Prices are shown in US dollars and charged in rupees.", the "30 days" / "90 days" options, $3.99 and "Charged as ₹379", and no Pro box. Signed-out `/account/subscription` redirects to `/login?next=/account/subscription` (the same streamed redirect as `/tracker`); `/billing` redirects to `/account/subscription`. Signed-out `/admin/payments` and `/admin/subscriptions` return 404.
- Tests: typecheck pass; `npm test` 1574/1574 (baseline 1524); build pass; lint 92 problems / 38 errors (unchanged).
- CI: `build` and `ingest-tests` passed on the PR.
- Not verified on production: signed-in pages and a real refund or failed-payment webhook (no credentials, no live database access, and the SQL had not been run).
