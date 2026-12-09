# Phase 5 (Tailor and apply): shipping notes

Branch: `feat/phase-5-tailor-and-apply` (7 commits on top of `main`).

## Do this BEFORE merging (order matters)

Run these two files in the Supabase SQL editor, one at a time, in this order. The first must finish
before the second, because `ALTER TYPE ... ADD VALUE` cannot share a transaction with code that uses the value.

1. `supabase/migrations/20261210120000_applications_saved_status.sql`
2. `supabase/migrations/20261210120100_applications_job_link.sql`

Both are additive and safe to re-run. Then merge the PR; Vercel deploys `main` to getworkgraph.com.
Merging first would break tracker saves, because the app writes `applications.job_id`.

## What changed
- Tracker has a "Saved" stage ahead of Applied; one tracker row per job (`applications_one_per_job`).
- Saved jobs live on the server (`/api/saved-jobs`); each browser's old list is imported once, idempotently.
- Tailoring reads a resume document's bullets, reusing the existing verifier unchanged.
- `POST /api/resume-documents/copy` makes one tailored copy per user and job (max 50).
- Job tab on a copy: before/after, Accept (undoable) / Reject, "I have this" for skills, "I applied".

## Not done
- Home dashboard's pipeline "saved" count still reads the legacy `job_tracker_entries` table.
- Not exercised against a real Supabase database or in a browser. Covered by 867 node tests, tsc, token check and a passing production build.
