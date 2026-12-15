# Founder panel: execution spec for each phase

Design and reasons: [2026-12-14-founder-control-panel.md](./2026-12-14-founder-control-panel.md). Read it first.
Each phase runs in its own session, one after another, and must be merged and live before the next starts.

## Rules for every phase

1. **Start from `origin/main`.** Branch `feat/founder-panel-phase-N`. Do not touch unrelated uncommitted files.
2. **No production database access exists.** There are no credentials in this environment. Never try to connect to the live database.
3. **Ship before the SQL is run.** The owner applies SQL later, by hand, in the Supabase SQL editor. Code must work both before and after:
   - Before: if a new table or function is missing (Postgres `42P01`/`42883`, PostgREST `PGRST205`/`PGRST202`), behave exactly as the code did before this phase ("legacy mode"). Never lock out users, never deny a feature that was allowed before, never throw to the user.
   - Real failures (any other database error) still deny, as the existing gate does.
   - Build one small shared helper for "is this table missing" and reuse it.
4. **Migrations:** one new file in `supabase/migrations/` named `2026121xxxxxxx_<name>.sql` (use dates after the newest existing file). Additive only: no drops, no renames, no updates to large tables. Idempotent (`if not exists`, `drop policy if exists`). Row Level Security on every new table. New admin-only tables get no policy for `anon` or `authenticated` and `revoke all` from them; only `service_role` writes. Users may read only their own rows where that is needed. Add a `-- Rollback:` comment block at the top.
5. **Run-now bundle:** append each migration, in order, to `supabase/founder-panel-run-now.sql` (one transaction, safe to run twice, starts with a comment telling the owner to export data first). Phase 0 creates it. Founder seeding lives at its end as a clearly marked statement the owner edits (email placeholder `YOUR_LOGIN_EMAIL`). Never write the owner's real email or any secret into the repository.
6. **Test migrations** with `@electric-sql/pglite` (already a dev dependency): the SQL must execute, be repeatable, and enforce locks. Look at existing `lib/**/__tests__/*migration*` tests for the style.
7. **TDD and style:** tests first. `node:test` files in `__tests__` folders, and add any new folder to the glob list in the `test` script in `package.json`. Follow the repo patterns: injected dependencies like `canUse(userId, feature, deps)`, thin routes with logic in `lib/*/handle.ts`, `createSupabaseAdminClient()` server-side only, `logErrorCode`/`logRouteError` without personal data, zod validation. Immutable data, small functions, files under about 400 lines.
8. **Security:** never trust browser roles, emails or prices. Every admin page and action checks the role on the server. State-changing admin routes are POST/PATCH/DELETE only, validated, and write to the audit log. Admin screens show account metadata, never resume text, documents or prompts. Do not put secrets in client code. Not-staff users get a 404 on admin pages and 404/403 on admin APIs.
9. **Verify before merge:** `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` must all pass locally (record anything that failed before you started). Review your own diff for security and for behavior changes to existing features. Existing cover letter, tailoring, match and resume flows must keep passing their tests.
10. **Ship:** conventional commits ending with the attribution line from the session's system reminder. Push, open a PR into `main` with `gh`, wait for the `Verify production build` check to pass (`gh pr checks --watch`), then merge with `gh pr merge --merge` (the repo uses merge commits). Never merge with a failing check. If it fails, fix and push again.
11. **Confirm live:** after merge, find the Vercel production deployment for the merge commit (Vercel MCP: team `team_egeEu0WITMRTIep3rjmV4yrs`, find the WorkGraph project with `list_projects`, then `list_deployments`), wait until READY, check `get_runtime_errors`, and check with `curl` that `https://getworkgraph.com/`, `/pricing`, `/jobs` and a new route for your phase return what you expect (admin routes must return 404 when signed out). If the deployment fails, fix forward or revert with a new PR. Do not leave main broken.
12. **Progress report:** append a section to `docs/superpowers/progress/founder-panel.md` (create it if missing): what shipped, PR link, deployment status, tests run with counts, what the owner must still do, known limits. Include it in the PR.
13. **Never claim** a test, build or deployment passed unless you ran or observed it.
14. Do not build anything listed under "Postponed" in the plan.

## Phase 0: safety and runbook (small)

- Create `docs/ops/founder-panel-runbook.md` with beginner-friendly steps: how to export the database before running SQL (Supabase dashboard options and the CLI `supabase db dump` command), how to run `supabase/founder-panel-run-now.sql`, how to seed the founder, how to roll back, how to confirm Supabase Auth email confirmation is on, how to check the Vercel plan (Hobby is non-commercial), and the environment variable checklist (names only, never values).
- Create `supabase/verify-live-schema.sql`: read-only queries the owner pastes into the SQL editor to compare the live database with the repo (expected tables, columns on `profiles`, the `feature_usage` check constraint including `resume_report`, the subscription lock trigger, `payments` unique indexes, row level security on each table). Output must be easy to read (one row per check with `ok`/`missing`).
- Create `supabase/founder-panel-run-now.sql` (empty skeleton with header and transaction wrapper) and `docs/superpowers/progress/founder-panel.md`.
- Using the Vercel MCP read-only: record which environment variable NAMES exist in production (never values), the latest deployment status, and whether `ADMIN_EMAILS`, `SUPABASE_SERVICE_ROLE_KEY`, `GROQ_API_KEY`, `RAZORPAY_*`, `RESEND_API_KEY` names are present.
- Record a baseline: typecheck, lint, test counts, and build result.
- No product code changes in this phase.

## Phase 1: founder role and one central permission check (medium)

Goal: the founder is never limited, and every paid feature goes through one decision function.

- Migration: `staff_roles` (user_id primary key referencing `auth.users` on delete cascade, role in founder/admin/support, granted_by, created_at), `account_status` (user_id, status active/suspended, reason, updated_by, updated_at), `features` (key, name, description, enabled, ai_credit_cost, created_at; seed the five existing keys: `cover_letter`, `tailoring`, `resume_report`, `ats_score`, `talent_intelligence`), `access_grants` (id, user_id, kind allow/deny, scope_type feature/plan, scope_key, expires_at, reason, granted_by, created_at, revoked_at), `admin_audit_log` (append-only: block update and delete with a trigger; actor_id, action, target_user_id, details jsonb without personal documents, created_at). Trigger: the last founder cannot be deleted or demoted. A trigger or constraint so only `service_role` writes.
- Code in `lib/access/`:
  - a pure `decideAccess(inputs)` implementing exactly the order in section 6 of the plan: suspended, founder, feature off, explicit block, active grant (feature grant or plan grant acts like an active paid plan), paid plan limit, free limit, deny. Returns `{ allowed, reason, trace[] }`. The trace lists each rule checked, which is used later by the simulator.
  - `loadAccessInputs(userId, feature, deps)` using the admin client; missing tables mean legacy mode (rule 3 in the shared rules).
  - `canUse()` in `lib/subscription/entitlements.ts` keeps its signature and `Entitlement` shape (add reasons `suspended`, `disabled`, `blocked`; add tier `founder`) and delegates to the new function. Existing routes, handlers and their tests must keep working. Founder is allowed with limit -1, but usage is still recorded by the existing `recordUsage` calls.
  - `getStaffRole(userId)` and `requireStaff(minRole)` for pages and API routes. If roles cannot be read, deny everyone including the founder. Transitional bridge: while `staff_roles` is missing or has no founder row, a user whose Supabase-verified email (`email_confirmed_at` set) is in `ADMIN_EMAILS` counts as founder. Document it and remove nothing else.
  - Move the four existing admin pages and the three `/api/admin/vault/*` routes to `requireStaff`, keeping behavior (404 for non-staff).
  - Also expose `getAvailableFeatures(userId)`, `getUserEntitlements(userId)`, `checkFeatureLimit` and `getFeatureUsage` as thin functions over the same logic, as named in the original brief.
- Surfaces: the settings Pass box shows "Founder access" for the founder. Founder never sees upgrade prompts.
- Tests: every rule and every precedence conflict (suspended founder, founder with a block, expired grant, grant plus expired Pass, feature disabled, unknown feature, database read failure, legacy mode, missing tables), staff role lock (pglite), last-founder trigger, route protection (non-staff gets 404), audit log cannot be edited.
- Acceptance: with the migration not applied, behavior for everyone is unchanged except that `ADMIN_EMAILS` users get unlimited use. With it applied and the founder seeded, the founder is unlimited and an ordinary user cannot create a role or grant (test at the database level).

## Phase 2: AI limits and cost tracking (medium)

Goal: no AI route can run up the bill, and every AI call is recorded.

- Migration: `ai_usage` (id, user_id, feature, provider, model, input_tokens, output_tokens, estimated_cost_usd, cost_is_estimate, status ok/error, error_code, created_at; index on user, feature, created_at; no prompt or resume text), `ai_pricing` (provider, model, input_usd_per_mtok, output_usd_per_mtok, updated_at; seed `openai/gpt-oss-120b` with $0.15 and $0.60 and a note that the owner must confirm current prices), `ai_settings` (single row: monthly_budget_usd, per_user_daily_ceiling, alert_threshold_pct), and a Postgres function `reserve_feature_use(user, feature, limit, since)` that counts and inserts atomically under an advisory lock so parallel requests cannot pass the limit.
- Code in `lib/ai/`: one wrapper that every Groq call goes through. It records provider-reported tokens (`usage.prompt_tokens`, `usage.completion_tokens`) when present, otherwise a clearly flagged estimate, computes cost from `ai_pricing`, and never stores prompts. Failures to record must not fail the user's request.
- Gate every AI route through `canUse`: ATS score and its `/api/v2` copy, resume analyze, parse-resume and its `/api/v2` copy, talent intelligence. Add feature keys `resume_parse` and `resume_analysis` to the catalog migration of this phase. Generous free limits so onboarding is not damaged (around 20 a month each, 10 for talent intelligence); paid users get a per-user daily safety ceiling; founder is not limited but is recorded. Return the existing 402 `limit_reached` shape with `/pricing`.
- Replace in-memory per-instance limiting on AI routes with database-backed counting where practical; keep the existing in-memory limiter as a first cheap guard.
- Use the atomic reserve function when it exists, otherwise the current count-then-record path.
- A monthly budget check: when estimated month spend passes the threshold, log a clear server warning and expose the number for the admin dashboard (no email yet).
- Tests: limit boundaries, concurrent requests (atomic function in pglite), founder tracked but unlimited, cost maths, provider usage missing, record failure does not fail the request, missing tables mean legacy mode, existing AI routes keep behaving.

## Phase 3: admin panel v1 (large)

Goal: run users and access from `/admin`.

- Shared admin layout with navigation, role badge, and links to the existing metrics, inventory, vault pages. Uses the design system in `components/design-system` and `components/ui`; responsive; accessible (the test suite includes axe checks).
- `/admin` overview: counts (users, active Passes split into paid and complimentary, signups last 7 and 30 days, cash collected from `payments`, AI cost this month once Phase 2 data exists).
- `/admin/users`: search by name, email or id (from `profiles`), filters (plan state, role, status, signup date), sort, pagination (keyset or page, capped page size), CSV export of metadata only (id, email, name, signup date, plan state, status) restricted to founder and admin.
- `/admin/users/[id]`: account metadata, last sign-in (auth admin API), plan state with expiry, payments list, feature usage and AI usage totals, grants, notes, recent audit entries. No resume or document content.
- Actions (server only, validated, audited, confirmation in the UI for destructive ones; founder and admin only, support is read-only): grant or revoke a feature (with optional expiry and reason), grant complimentary Pass days (stored as a plan grant, never as a fake payment), extend access, block a feature, suspend and reactivate, add an internal note (`admin_notes` table in this phase's migration).
- `/admin/simulator`: pick a user and a feature, show the decision trace from `decideAccess`: role, plan, expiry, active grants and blocks, usage remaining, final decision and reason.
- `/admin/audit`: searchable log. `/admin/staff` (founder only): add or remove admin and support; the last founder cannot be removed; nobody can promote themselves.
- Not-staff users get 404 everywhere. Test every action's permission matrix, IDOR attempts, audit entries, and that support cannot write.

## Phase 4: plans and features editable (medium)

- Migration: `plans` (key, name, description, price_usd_cents, duration_days, visible, active, sort), `plan_features` (plan_key, feature_key, limit_value, period month/day/none, -1 unlimited). Seed from the current code: free (limits from `LIMITS`), pass 30 days and pass 90 days (premium; prices from `lib/billing/plans.ts`), and pro (not purchasable). Plan changes never shorten an existing paid period (expiry is stored on the profile).
- `decideAccess` reads limits from these tables, falling back to the constants when the tables are missing.
- `/admin/features`: list, enable or disable, register a new feature key (validated slug), set AI credit cost, set limits per plan. `/admin/plans`: create and edit plans, prices, duration, visibility, active flag. Founder and admin only, audited.
- The pricing page reads plans from the database with the constants as fallback; no plan names, prices or limits hardcoded in feature components. Checkout still takes price and plan from the server, never the browser (existing Razorpay flow and tests keep passing). Add a test that the order amount comes from the plan table.
- A short doc `docs/superpowers/plans/add-a-feature.md`: how a developer adds a new feature key (for example AI Interview Coach): register, assign limits, call `canUse` in the route, record usage.

## Phase 5: billing fixes and customer billing page (medium)

- Migration: `payment_webhook_events` (provider, event_id unique, type, payload hash, processed_at, status), extend `payments` with `refunded_at` and `refund_amount_paise`, allow status `refunded`.
- Razorpay webhook: record every event id once (ignore duplicates, tolerate out-of-order), handle `payment.failed` and refund events, and on a refund remove only the days that payment granted (never below now, never touching complimentary grants). Keep signature verification and existing idempotency. Tests for duplicate, late, refund-before-capture, unknown events.
- Customer page `/account/subscription` (and `/billing` redirecting to it): plan status, expiry, payment history, usage against limits, buy or extend a Pass. Link from settings. Signed-out users go to login.
- `/admin/payments` and `/admin/subscriptions`: list payments, refunds, failed; clearly separate paid Passes, complimentary access and manual grants. Never invent payment rows.
- Pricing page cleanup: remove the internal tax TODO text from the buy box (replace with neutral, true wording such as "Prices are shown in US dollars and charged in rupees"; do not invent a tax statement; keep a clearly named constant for the owner to fill), rename the misleading monthly/annual switch to honest 30-day and 90-day options, and hide the "Pro" tier that cannot be bought. Existing honest-copy tests must pass or be updated deliberately.

## Phase 6: business dashboard (medium)

- `/admin/analytics`: cash collected by day and month, refunds, active Passes (paid versus complimentary), signups, activation funnel from `product_events`, active users (from `feature_usage`, `product_events`), feature adoption, AI cost by feature, plan and user, heavy users, failed AI requests, estimated gross margin per Pass type (price, minus payment fee assumption, minus AI cost per user), users whose AI cost exceeds what they paid. Cost assumptions (payment fee percent and fixed fee, USD to INR rate) in a small settings table editable by founder. Label every estimate. Charts with `recharts` (already installed) and the dashboard colour rules; accessible tables beneath.
- `docs/superpowers/plans/metric-definitions.md`: definitions. State plainly that WorkGraph sells one-time Passes, so MRR is not reported; show cash, active Passes, repeat purchase rate.
- CSV export of aggregates only. No personal documents. Server-side aggregation with limits so the free database is not stressed (indexed queries, capped windows, no full table scans on large tables).
- Final task of the whole programme: update the progress report with a plain-language "what you need to do" list for the owner (export, run `supabase/founder-panel-run-now.sql`, seed founder, set env vars, confirm Groq prices, confirm Vercel plan, tax wording), and verify the whole site on production once more.
