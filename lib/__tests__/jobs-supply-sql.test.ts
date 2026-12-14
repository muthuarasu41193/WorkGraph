import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createJobsDb, type JobsDb } from "./helpers/jobs-db";

async function titles(jobs: JobsDb): Promise<string[]> {
  const res = await jobs.db.query<{ title: string }>("select title from public.jobs order by title");
  return res.rows.map((row) => row.title);
}

describe("employer listings come first", () => {
  it("keeps them ahead of newer job-board copies", async () => {
    const jobs = await createJobsDb();
    for (let i = 0; i < 4; i++) {
      await jobs.insert({ title: `Software Engineer Board ${i}`, company: `Agg ${i}`, source: "arbeitnow", daysAgo: i });
    }
    for (let i = 0; i < 3; i++) await jobs.insert({ title: `Software Engineer Own ${i}`, company: `Emp ${i}`, daysAgo: 10 + i });
    await jobs.db.query("select public.trim_jobs(3, 0)");
    assert.deepEqual(await titles(jobs), ["Software Engineer Own 0", "Software Engineer Own 1", "Software Engineer Own 2"]);
  });

  it("sorts them first among postings of the same day, not above newer days", async () => {
    const jobs = await createJobsDb();
    await jobs.insert({ title: "Own yesterday", daysAgo: 1 });
    await jobs.insert({ title: "Own today", daysAgo: 0 });
    await jobs.insert({ title: "Board today", source: "arbeitnow", daysAgo: 0 });
    // Same calendar day, the job-board copy newer by a second.
    await jobs.db.exec(`update public.jobs set posted_at = date_trunc('day', now()) + interval '1 second' where title = 'Own today';
                        update public.jobs set posted_at = date_trunc('day', now()) + interval '2 second' where title = 'Board today';`);
    const res = await jobs.db.query<{ out: { jobs: { title: string }[] } }>("select public.search_jobs('{}'::jsonb) as out");
    assert.deepEqual(res.rows[0].out.jobs.map((job) => job.title), ["Own today", "Board today", "Own yesterday"]);
  });
});

describe("close_jobs", () => {
  const url = (name: string) => `https://boards.greenhouse.io/x/${name}`;

  async function seeded() {
    const jobs = await createJobsDb();
    await jobs.insert({ title: "Still open", company: "Acme", apply_url: url("open") });
    await jobs.insert({ title: "Closed", company: "Acme", apply_url: url("closed") });
    await jobs.insert({ title: "Board did not answer", company: "Silent", apply_url: url("silent") });
    await jobs.insert({ title: "Job board copy", company: "Acme", source: "arbeitnow", apply_url: url("copy") });
    return jobs;
  }

  it("removes only what an answering board no longer lists", async () => {
    const jobs = await seeded();
    const res = await jobs.db.query<{ n: number }>("select public.close_jobs($1) as n", [[url("open")]]);
    assert.equal(res.rows[0].n, 1);
    assert.deepEqual(await titles(jobs), ["Board did not answer", "Job board copy", "Still open"]);
  });

  it("never removes a job somebody tracks", async () => {
    const jobs = await seeded();
    await jobs.db.exec("create table public.applications (job_id text)");
    await jobs.db.exec("insert into public.applications select external_id from public.jobs where title = 'Closed'");
    await jobs.db.query("select public.close_jobs($1)", [[url("open")]]);
    assert.ok((await titles(jobs)).includes("Closed"));
  });

  it("is not callable by visitors", async () => {
    const { db } = await createJobsDb();
    await db.exec("set role anon");
    await assert.rejects(db.query("select public.close_jobs('{}')"));
  });
});

describe("pay line written by the importer", () => {
  it("is read back as the posting's pay, ahead of other figures in the text", async () => {
    const jobs = await createJobsDb();
    const yearly = await jobs.details({ description: "Pay: USD 207000 - 285000\nWe raised $50,000 - $60,000 once." });
    assert.deepEqual([yearly.salary_min, yearly.salary_max, yearly.salary_currency, yearly.salary_period], [207000, 285000, "USD", "year"]);
    const hourly = await jobs.details({ description: "Pay: USD 40 - 50 per hour\nRun things" });
    assert.deepEqual([hourly.salary_min, hourly.salary_max, hourly.salary_period], [40, 50, "hour"]);
  });
});
