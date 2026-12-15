# Business dashboard: metric definitions

Page: `/admin/analytics` (all staff can read; founder and admin can download the aggregate CSV; only the founder edits the assumptions).
Code: `lib/analytics/` (`read.ts` reads, `compute.ts` calculates, `build.ts` assembles, `export.ts` writes the CSV).

## What is not reported, and why

WorkGraph sells **one-time Passes** (30 or 90 days, paid once) and Interview Vault guides. There is no subscription, so
**MRR, ARR and churn are not reported**. They would be zero or invented. The dashboard shows cash, active Passes, repeat
purchase rate and Passes ending soon instead. Add recurring-revenue metrics only when auto-renewing subscriptions exist
(see "Postponed" in the founder panel plan).

## Rules that apply to everything

- All dates are UTC. "Last 30 days" means the 30 days up to now.
- **Estimate** labels: anything that rests on the cost assumptions, token-based AI cost, or a currency conversion is marked "estimate" on the page and in the CSV.
- Reads are windowed (a date filter), select only the columns they need and stop at a row cap. Supabase returns at most 1,000 rows a request, so large reads are paged. When a cap is hit the page says older figures may be low.
- The `jobs` table is never read. No resume text, documents, prompts or answers are read anywhere.
- If a table does not exist yet (the SQL bundle has not been run), that section shows "Apply the SQL bundle first" and the rest of the page works. A real database failure shows "Could not load".
- Per-user figures (heaviest users, users above what they paid) are shown **only on the page, to staff**, as a short id (first 8 characters) and the email text before the "@". They are never in the CSV.

## Cost assumptions (settings)

Table `business_cost_assumptions` (one row). Defaults apply when the table is missing, empty or unreadable.

| Setting | Default | Meaning |
|---|---|---|
| Payment fee percent | 2.36 | Share of each payment kept by Razorpay (2% plus 18% tax on the fee). Check your own rate. |
| Fixed fee per payment | 0 rupees | A per-payment fee, if your plan has one. |
| Rupees per US dollar | 95 | Used only to turn rupee figures into dollars. Same default as `lib/billing/usd.ts`. |

Only the founder can change them (POST `/api/admin/analytics/assumptions`, same-origin, validated, audited as `analytics.assumptions_update`).

## Metrics

| Metric | Definition | Source | Window | Caveats |
|---|---|---|---|---|
| Cash collected | Sum of `amount_paise` for payments with status `paid` or `refunded` (money did arrive). `created` and `failed` never count. Shown in rupees; dollars are an estimate at the stated rate. | `payments` | Day: 90 days. Month: 12 months. | Payments table row cap 5,000. Includes Vault guide payments; the totals split Pass and Vault. |
| Refunds | `refund_amount_paise` (a fully refunded payment with no recorded amount counts as its full price), placed on the day of `refunded_at`. | `payments` (phase 5 columns) | Same | Before the phase 5 SQL the columns are missing: refunds read as 0 and the page says so. Only refunds of payments inside the 12-month read are seen. |
| Net cash | Cash collected minus refunds. | `payments` | Same | A refund can fall in a later period than its payment, so a single day can be negative. |
| Active Passes (paid) | Profiles with tier `premium` or `pro` and no expiry or an expiry in the future. | `profiles` | Now | A founder who also holds a paid tier is counted as paid. |
| Active Passes (complimentary) | Active, unrevoked `allow` grants with scope type `plan`. | `access_grants` | Now | One grant is normally one person. Not counted until the SQL bundle is run. |
| Founders | Rows in `staff_roles` with role `founder`. | `staff_roles` | Now | Not counted until the SQL bundle is run. |
| Passes ending in 7 days | Paid-tier profiles whose expiry is after now and within 7 days. | `profiles` | Next 7 days | Paid tier only. Profiles with no expiry never end. |
| Repeat purchase rate | Pass buyers with two or more collected Pass payments, divided by Pass buyers. Vault payments are excluded. | `payments` | 12 months | Needs at least one buyer. Buyers who deleted their account (no user id) are skipped. |
| Signups | Profiles by `created_at` day. | `profiles` | 90 days; all-time is a head count | Row cap 5,000. |
| Activation funnel | Distinct people with each event: signup, resume uploaded, match viewed, tailoring run, checkout started, Pass purchased. Percent is the share of the signup step. | `product_events` | 30 days | Steps are not forced in order, so a later step can exceed an earlier one (for example someone who signed up before the window). Events with no user id are skipped. Row cap 10,000. |
| Active users | Distinct signed-in people with any row in `feature_usage`, `ai_usage` or `product_events`, for 1, 7 and 30 days. | the three tables | 30 days | Browsing without using a feature is not recorded, so this undercounts real visitors. A source that is missing is named and left out. |
| Feature adoption | Per feature: distinct people, uses, uses per person, and people as a share of 30-day active users. | `feature_usage` | 30 days | Only paid-feature actions are recorded. |
| AI cost (estimate) | Sum of `estimated_cost_usd`. Cost uses provider-reported tokens when present and a flagged estimate otherwise, times the price in `ai_pricing`. | `ai_usage` | 90 days | Always an estimate. Prices must be confirmed at groq.com. Row cap 10,000 (newest first). |
| AI cost by feature | The same, grouped by `feature`. | `ai_usage` | 90 days | |
| AI cost by plan state | Cost of each person grouped by their **current** state: founder, paid, complimentary, expired, free, or "not classified". | `ai_usage` plus `profiles`, `access_grants`, `staff_roles` | 90 days | Plan state is today's state, not the state at the time of each call. Only the 200 people with the highest cost are classified; the page states the coverage. |
| Heaviest users | The 10 people with the highest AI cost: short id, email prefix, plan state, calls, failed calls, cost. | same | 90 days | Staff page only. Not in the CSV. |
| Failed AI requests | Calls with status `error`, with a count by `error_code`. | `ai_usage` | 90 days | Failed calls usually cost 0 because the provider reports no tokens. |
| Estimated gross margin per Pass | For each Pass plan: average price in dollars (rupees at the stated rate), minus the payment fee (price times fee percent plus the fixed fee), minus the average AI cost of the people who bought it. Percent is margin over price. Fully refunded payments are left out. | `payments`, `ai_usage` | 90 days | Estimate. The AI cost includes everything those buyers used in the window, not only after buying. It leaves out hosting, support, tax and refunds that were partial. If AI tables are missing, AI cost counts as 0 and the page says so. |
| Users whose AI cost exceeds what they paid | Paying people whose AI cost in 90 days is above their net payments (after refunds) in the same 90 days, in dollars at the stated rate. | `ai_usage`, `payments` | 90 days | Estimate. Complimentary and founder accounts are not listed because they paid nothing by design. The total excess is shown. |

## CSV export

Download from the page (founder and admin; each download is audited as `analytics.export` before any data is read).
One long table with the columns `section,label,period,value,unit,note`. It holds aggregates only: cash by month and day,
repeat purchase, signups by day, Pass counts, funnel, active users, feature adoption, AI cost by feature and plan state,
failed requests, margin per Pass, and the count and total excess of users above what they paid. It contains no user ids,
no emails and no per-person rows. Cells starting with `=`, `+`, `-`, `@`, tab or carriage return get a leading apostrophe,
so a spreadsheet never runs them as a formula.

## Database load

Reads are indexed where it matters: the phase 6 SQL adds `payments (status, created_at desc)` and `feature_usage (created_at desc)`;
`profiles (created_at desc)`, `ai_usage (created_at desc)` and `product_events (created_at desc)` already exist. The page makes
about 10 requests plus up to 40 page reads at the caps, only when a staff member opens it or downloads the CSV.
