# Founder panel runbook

Plain steps for the owner. Nothing here needs coding. Do them in order. Never paste secret values into chat, tickets or the repository.

## 1. Export the database first (the free plan has no backups)

Do this before running any SQL, every time.

Option A: dashboard. Supabase dashboard, your project, Database, Backups. On the free plan scheduled backups are not offered, so use option B or C.

Option B: CLI dump (best). Install the Supabase CLI, run `supabase login`, then `supabase link --project-ref <your-project-ref>`. Then:

```
supabase db dump --linked -f backup-schema.sql
supabase db dump --linked --data-only -f backup-data.sql
```

Keep both files somewhere private (not in this repository). They contain user data.

Option C: tables as CSV. Table Editor, open a table, Export as CSV. At minimum export `profiles`, `payments`, `feature_usage`, `applications`, `cover_letters`.

## 2. Compare the live database with the repository

Open the Supabase SQL editor, paste `supabase/verify-live-schema.sql`, run it. It only reads. Any row that says `missing` means the live database differs from the repository. Write those rows down. Fix them before continuing (the older scripts are in `supabase/migrations/`).

## 3. Run the founder panel SQL (from Phase 1 onward)

1. Finish step 1 and step 2.
2. Open `supabase/founder-panel-run-now.sql`. Phase 1 adds the roles and access tables; later phases add more.
3. Near the end, replace `YOUR_LOGIN_EMAIL` in the founder statement with the email you log in with.
4. Paste the whole file into the SQL editor and run. It is one transaction: if anything fails, nothing changes. Running it twice is safe.

## 4. Seed the founder

The founder statement at the end of the run-now file adds your user as `founder`. After it runs, check it returned one row. No web page can create a founder.

## 5. Roll back

Every migration file has a `-- Rollback:` comment at the top with the exact statements. If something is wrong: run those statements in the SQL editor, or restore from the export in step 1 (the data dump can be re-imported with `psql` against a fresh project). Rolling back the code is separate: in Vercel, Deployments, pick the previous deployment, Promote to Production.

## 6. Confirm Supabase Auth email confirmation is on

Admin access is tied to a verified email, so this must be on. Supabase dashboard, Authentication, Providers (or Sign In / Providers), Email, make sure "Confirm email" is enabled. Then sign up with a throwaway address and check that you cannot log in before clicking the email link.

## 7. Check the Vercel plan

Vercel, your team, Settings, Billing. The Hobby plan is for non-commercial use only. WorkGraph sells Passes, so it needs the Pro plan (or you must confirm Vercel's terms allow your use).

## 8. Environment variable checklist (names only)

Vercel, project `work-graph`, Settings, Environment Variables. Names must exist for Production.

Required: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GROQ_API_KEY`, `ADMIN_EMAILS`.

Payments: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`.

Email: `RESEND_API_KEY`, `WORKGRAPH_EMAIL_FROM`.

Recommended: `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_USD_INR_RATE`, `CRON_SECRET`, `EMPLOYER_ADMIN_SECRET`.

Optional: `ADZUNA_APP_ID`, `ADZUNA_APP_KEY` and the other job-source names in `.env.example`.

Status at the time of writing is in `docs/superpowers/progress/founder-panel.md`.
