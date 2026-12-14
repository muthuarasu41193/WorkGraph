/**
 * A real Postgres (PGlite, in memory) with the jobs migrations applied, so the
 * search SQL is tested as it will run on Supabase.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const MIGRATIONS = [
  "20260202120000_jobs_board.sql",
  "20260512193000_community_jobs_metadata.sql",
  "20261215120000_job_search.sql",
  "20261215120100_job_search_backfill.sql",
  "20261216120000_jobs_limit.sql",
  "20261217120000_jobs_direct_first.sql",
  "20261218120000_jobs_years.sql",
  "20261219120000_company_profiles.sql",
];

/** Only what the jobs migrations reference from Supabase itself. */
const SUPABASE_STUBS = `
  create role anon;
  create role authenticated;
  create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql as 'select null::uuid';
`;

export type TestJob = {
  title?: string;
  company?: string;
  location?: string;
  description?: string;
  source?: string;
  apply_url?: string;
  daysAgo?: number | null;
  is_community?: boolean;
};

export type JobDetails = {
  work_mode: string | null;
  job_type: string | null;
  countries: string[];
  city: string | null;
  experience_level: string | null;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string | null;
  salary_period: string | null;
  mentions_visa: boolean;
  direct_employer: boolean;
  company_key: string;
  company_domain: string | null;
  company: string;
  title: string;
};

export async function createJobsDb() {
  const db = new PGlite();
  await db.exec(SUPABASE_STUBS);
  for (const name of MIGRATIONS) {
    const path = fileURLToPath(new URL(`../../../supabase/migrations/${name}`, import.meta.url));
    await db.exec(readFileSync(path, "utf8"));
  }

  let next = 0;
  async function insert(job: TestJob = {}): Promise<number> {
    next += 1;
    const daysAgo = job.daysAgo === undefined ? 0 : job.daysAgo;
    const postedAt = daysAgo === null ? null : new Date(Date.now() - daysAgo * 86_400_000 - next * 1000).toISOString();
    const res = await db.query<{ id: number }>(
      `insert into public.jobs (external_id, title, company, location, description, apply_url, posted_at, source, is_community)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning id`,
      [
        `x:${next}`,
        job.title ?? "Role",
        job.company ?? "Acme",
        job.location ?? "",
        job.description ?? "",
        job.apply_url ?? `https://boards.greenhouse.io/acme/jobs/${next}`,
        postedAt,
        job.source ?? "greenhouse",
        job.is_community ?? false,
      ],
    );
    return Number(res.rows[0].id);
  }

  async function details(job: TestJob): Promise<JobDetails> {
    const id = await insert(job);
    const res = await db.query<JobDetails>(
      `select work_mode, job_type, countries, city, experience_level, salary_min::float8 as salary_min,
              salary_max::float8 as salary_max, salary_currency, salary_period, mentions_visa, direct_employer,
              company_key, company_domain, company, title
         from public.jobs where id = $1`,
      [id],
    );
    return res.rows[0];
  }

  async function reset() {
    await db.exec("truncate public.jobs");
  }

  return { db, insert, details, reset };
}

export type JobsDb = Awaited<ReturnType<typeof createJobsDb>>;
