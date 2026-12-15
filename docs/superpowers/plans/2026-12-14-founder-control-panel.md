# WorkGraph: founder control panel and subscription plan

Date: 14 December 2026. Status: **waiting for your approval. No code or database changed.**

Based on the repository on branch `fix/brand-icon-cache`. The live database was not opened, so anything about "live" is marked as unverified.

---

## 1. Short answer

1. **Why you hit upgrade limits:** WorkGraph has no idea you are the founder. `canUse()` in `lib/subscription/entitlements.ts` reads only `profiles.subscription_tier`. Yours is very likely `free`, so you get the free monthly caps.
2. **Don't build the whole 17-phase system now.** Build a small, solid core: founder role, one permission check, AI spending limits, a lean admin panel. Rent the rest.
3. **Keep one-time Passes for now**, not auto-renewing subscriptions.
4. **Stay on Razorpay for now.** It is already integrated.
5. **Fix AI spending first.** Several AI routes have no usage limit at all.

---

## 2. Fix your own access today (optional, no deploy)

Run in the Supabase SQL editor. Replace the email with your login email. A plain table edit fails on purpose, because a trigger locks these columns.

```sql
begin;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
update public.profiles
   set subscription_tier = 'premium', subscription_expires_at = null
 where id = (select id from auth.users where email = 'YOUR_LOGIN_EMAIL');
commit;
```

A `null` expiry means it never ends. It should update 1 row. If it updates 0, your account has no profile row. This is a stopgap; Phase 1 replaces it with a real founder role.

One side effect: `/admin/metrics` will count you as one active Pass.

---

## 3. Current system

### Architecture
- Next.js 16, React 19, TypeScript, hosted on Vercel (region `bom1`), one daily cron.
- Supabase (Postgres, Auth, Storage) on the free plan.
- Groq, model `openai/gpt-oss-120b` (`lib/groq.ts`).
- Razorpay one-time payments, Resend email, a Python job importer (`job_aggregator/`).
- A second auth system (SuperTokens) is still in the code. It only activates when Supabase is not configured.

### Feature inventory
| Area | Where | Free limit |
|---|---|---|
| Job search, job detail, ask-about-job | `/jobs` | ask: 6/min, 40/day |
| Resume upload and parsing | `/upload`, `/create-profile` | **none** |
| Resume studio (builder), file check | `/documents` | builder itself is free |
| Tailoring (inside builder and job page) | `/api/tailoring` | 2/month |
| Cover letters | `/api/cover-letters` | 3/month |
| Resume-to-job match report | `/api/match` | 5/month |
| ATS score, resume analysis, talent intelligence | `/api/ats-score`, `/api/resume/analyze`, `/api/talent-intelligence` | **none** |
| Tracker, hidden jobs, insights | `/tracker`, `/discovery`, `/insights` | free |
| Alerts | `/alerts` | daily needs a Pass |
| Interview Vault (paid guides) | `/interview-vault` | per-guide purchase |
| Prep pack, employer area | `/prep-pack`, `/employer` | free |

### Database (the parts that matter here)
- `profiles`: includes `subscription_tier` (`free`, `premium`, `pro`) and `subscription_expires_at`. The owner can edit the row; a trigger blocks edits to these two columns.
- `payments`: Razorpay orders, status `created`, `paid`, `failed`.
- `feature_usage`: one row per paid-feature use.
- `product_events`: funnel analytics without personal data.
- `vault_experiences`, `vault_purchases`, `vault_reviews`, `vault_refund_requests`, `vault_guide_reports`.
- User data: `applications`, `cover_letters`, `resume_documents`, `resume_versions`, `match_reports`, `job_alerts`, `prep_packs`, `job_preferences`, `consent_log`.
- Jobs: `jobs`, `companies`, `job_places`, employer tables.
- Row Level Security is enabled on the user tables in the migration files.

### Admin today
`/admin/metrics`, `/admin/inventory`, `/admin/vault-refunds`, `/admin/vault-reports`. Access is an email list in the `ADMIN_EMAILS` environment variable. No roles, no audit log, no user list.

### Baseline checks (run 14 December 2026)
`npm run typecheck` passed. `npm test`: 1253 passed, 0 failed. Lint and build were not run.

---

## 4. Problems found

| # | Severity | Problem |
|---|---|---|
| 1 | High | No usage limit on ATS score, resume analysis, resume parsing, talent intelligence (and the `/api/v2` copies). A signed-in user can run up your Groq bill. |
| 2 | High | No database backups (Supabase free plan). Any migration that touches users or payments is unprotected. |
| 3 | High (unverified) | Database scripts have been applied by hand (`supabase/catch-up.sql`, `run-now.sql`, both uncommitted). The live database may not match the repository. |
| 4 | Medium | The Razorpay webhook handles only successful payments. A refunded buyer keeps the Pass. |
| 5 | Medium | Rate limits live in server memory, so they reset often and do not apply across instances. |
| 6 | Medium | Usage is checked first and recorded afterwards, so parallel requests can pass a limit. |
| 7 | Medium | Admin rights are tied to an email address. Confirm that email verification is on in Supabase Auth. |
| 8 | Medium (unverified) | Vercel's free Hobby plan does not allow commercial use. Check your plan under Vercel Settings, Billing. |
| 9 | Low | Pricing page shows an internal tax note, a monthly/annual switch that really sells a 90-day Pass, and a "Pro" tier nobody can buy (from `docs/PRICING_BRIEF.md`). |
| 10 | Low | Free limits, plans and prices are hardcoded (`lib/subscription/index.ts`, `lib/billing/plans.ts`). |

Already good: the server-side gate denies on database errors, subscription columns are locked, webhook signatures are verified, a payment cannot be applied twice, and price is never taken from the browser.

---

## 5. How established SaaS businesses run this

**Researched:**
- Billing and access are kept separate. The payment system records money; your app records who may use what ([Schematic](https://schematichq.com/blog/billing-vs-entitlements-whats-the-difference), [Arnon Shimoni](https://arnon.dk/why-you-should-separate-your-billing-from-entitlement/)).
- Job-search tools sell short paid windows. Teal offers 7, 30 and 90 days (about $13, $29, $79); Simplify offers weekly, monthly and quarterly ([comparison](https://www.jobtailor.app/best-ai-resume-tailoring-tools), third-party figures, check the vendors' pages).
- AI subscription apps lose subscribers faster than other apps ([RevenueCat 2026](https://www.revenuecat.com/state-of-subscription-apps)).

**My judgement (general industry practice, not from a specific source):**
- Small companies rent payments, invoices, retries and tax handling. They build only access control and a thin internal admin.
- They watch a few numbers weekly (signups, activation, paying users, revenue, AI cost) before investing in forecasting.

### Build or rent
| Need | Choice |
|---|---|
| Permissions, limits, founder access | Build (core of your product) |
| Admin panel for users and access | Build, lean |
| Checkout, receipts, refunds | Razorpay and its dashboard |
| Email | Resend (already there) |
| Product analytics | Your `product_events` table; add PostHog later if needed |
| Payment retries, proration, MRR tooling | Nothing until you sell subscriptions |

### Passes or subscriptions
Keep Passes. Job seekers stop when hired, Passes need no cancellation or failed-payment handling, and Indian auto-debits add mandate rules and 24-hour pre-debit notices ([Razorpay FAQ](https://razorpay.com/docs/payments/subscriptions/faqs/?preferred-country=IN)). The cost: recurring revenue (MRR) is zero by definition, so track cash and active Passes instead. Add auto-renewal when many buyers purchase a second or third Pass.

### Payment provider
| Provider | Verdict |
|---|---|
| Razorpay | **Use now.** UPI and Indian cards, already built. International cards need separate activation, and its docs steer individuals to PayPal ([docs](https://razorpay.com/docs/payments/international-payments)). Confirm your eligibility. |
| Stripe | New Indian accounts are invite-only ([Stripe](https://support.stripe.com/questions/india-faq)). |
| Paddle / Dodo (merchant of record: they collect foreign taxes for you) | Look again when foreign sales are meaningful. Fees are roughly 4 to 5% plus a fixed amount ([overview](https://dodopayments.com/blogs/cheapest-merchant-of-record), vendor source). Reports conflict on Dodo's rupee payouts. |

GST: most sources put the registration threshold for services at ₹20 lakh turnover, with exports counted in it and zero-rated once registered. Confirm with a chartered accountant.

---

## 6. Recommended design

### One permission check, in this order
1. Account suspended: deny (everyone).
2. Founder: allow, still record usage and cost.
3. Feature switched off: deny.
4. Explicit block for this user: deny.
5. Active manual grant (with optional expiry): allow.
6. Active Pass or plan: that plan's limit.
7. Free plan limit.
8. Anything else, unknown feature or database error: deny.

Changes to your suggested order: a global off switch is added, to stop a broken or costly feature. Admin and support roles give admin screens only, never free product features; grant those separately.

Edge cases: a refund removes only the days that payment added; a plan change never shortens a paid period; if roles cannot be read, deny even the founder.

### New tables (everything else is reused)
| Table | Purpose |
|---|---|
| `staff_roles` | founder, admin, support. No user can write it. Never a column on `profiles`, which users can edit. |
| `features` | key, name, on/off, AI credit cost |
| `plans`, `plan_features` | price, duration, limit per feature and period |
| `access_grants` | allow or block, per user, with expiry, reason, who did it |
| `account_status` | suspensions |
| `admin_audit_log` | append-only record of admin actions |
| `ai_usage` | feature, model, input and output tokens, estimated cost, success. No prompts or resume text. |

`profiles.subscription_tier`, `payments`, `feature_usage` and `product_events` stay. `canUse()` keeps its shape and reads the new tables, so existing routes keep working.

The founder is added once by SQL, by user id. No web endpoint can create a founder, and the last founder cannot be removed.

A new feature still needs code: register its key in the catalog, then call the check in that feature's route.

### AI cost
Reports put Groq's price for this model between $0.15/$0.60 and $0.33/$0.71 per million input/output tokens ([price change report](https://pricingsaas.com/news/article/groq-raised-gpt-oss-120b-and-20b-token-prices)); check groq.com. Assuming about 3,000 tokens in and 2,000 out, one cover letter costs about a quarter of a cent. Normal use is cheap; abuse and bots are the risk. Store prices as settings, and add a per-user daily ceiling and a monthly budget alarm.

---

## 7. Roadmap

Each phase is its own pull request and can ship alone.

| Phase | What you get | Size |
|---|---|---|
| 0. Safety | Database export, live schema compared with the repo, Vercel plan checked | S |
| 1. Founder and permissions | `staff_roles`, central check, you unlimited for good, tests for every rule | M |
| 2. AI limits and cost | Limits on every AI route, atomic counting, `ai_usage` | M |
| 3. Admin v1 | User list and search, user page, "can this person use X and why", grant, revoke, suspend, audit log | L |
| 4. Plans and features | Edit limits, prices and features without code; pricing page reads them | M |
| 5. Billing | Refunds handled, webhook event log, customer billing page, pricing page fixed | M |
| 6. Business dashboard | Cash, active Passes, AI cost per user and feature, estimated margin, funnel | M |

### Postponed, with the trigger to start
| Item | Start when |
|---|---|
| Auto-renewing subscriptions, payment recovery | Repeat Pass purchases are common |
| Coupons | You run your first campaign (small version) |
| Trials | Free limits and manual grants stop being enough |
| Referrals | You have a steady base of paying users |
| Affiliates and payouts | Partners ask, and tax and payout rules are confirmed |
| Forecasting, MRR, churn | Subscriptions exist with months of history |
| Custom admin roles | A second person helps you |

### Migration approach
Additive only: new tables, nothing dropped or renamed. Each file is versioned, tested locally (pglite), has written rollback steps, and is run by you after an export. No large table updates.

---

## 8. Code patterns to follow
| Topic | Pattern |
|---|---|
| Testable logic | Injected dependencies, as in `canUse(userId, feature, deps)` |
| Routes | Thin route file, logic in `lib/*/handle.ts` |
| Errors | Typed errors such as `BillingError`; deny on failure |
| Logging | `logErrorCode` / `logRouteError`, no personal data |
| Privileged data access | `createSupabaseAdminClient()` on the server only, filtered by the session user |
| Tests | `node:test` files in `__tests__` folders, added to the `test` script |

## 9. Testing
- Unit: every step of the permission order, expiry, limits, founder, suspended user.
- Database: a user cannot write roles, grants, plans or the audit log.
- Routes: non-staff get "not found" on admin pages; support cannot change anything.
- Money: duplicate, late and refund webhooks.
- Regression: the existing 1253 tests, plus the cover letter and resume flows.

## 10. Risks
| Risk | Response |
|---|---|
| Data loss on the free database | Export before every migration |
| Locking real users out | Run the new check beside the old one and compare results before switching |
| Admin panel leaks user data | Server-side role check on every page and action, audit log, show metadata only, never resume text |
| Database fills up | Keep AI and audit logs small; delete or summarise old rows |
| Building far ahead of customers | Use the triggers above |

## 11. Decisions needed from you
1. Approve starting with Phases 0 to 2.
2. Passes (recommended) or auto-renewing subscriptions?
3. Are you a registered business, and do you have GST registration?
4. How many users and paid Passes do you have today?
