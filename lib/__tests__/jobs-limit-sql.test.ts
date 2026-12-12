import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createJobsDb } from "./helpers/jobs-db";

const TITLES: [string, string][] = [
  ["Senior Software Engineer", "engineering"],
  ["Data Engineer", "data"],
  ["Sales Engineer", "sales"],
  ["Product Designer", "design"],
  ["Product Manager", "product"],
  ["Customer Support Specialist", "support"],
  ["Registered Nurse", "healthcare"],
  ["Financial Analyst", "finance"],
  ["Talent Acquisition Partner", "hr"],
  ["Content Marketing Lead", "marketing"],
  ["Operations Coordinator", "operations"],
  ["Barista", "other"],
];

describe("jobs_field", () => {
  it("files a title under one field", async () => {
    const { db } = await createJobsDb();
    for (const [title, field] of TITLES) {
      const res = await db.query<{ f: string }>("select public.jobs_field($1) as f", [title]);
      assert.equal(res.rows[0].f, field, title);
    }
  });
});

describe("trim_jobs", () => {
  async function seeded() {
    const jobs = await createJobsDb();
    // 12 engineering and 3 design postings from different companies, newest first.
    for (let i = 0; i < 12; i++) await jobs.insert({ title: `Software Engineer ${i}`, company: `Eng ${i}`, daysAgo: i });
    for (let i = 0; i < 3; i++) await jobs.insert({ title: `UX Designer ${i}`, company: `Des ${i}`, daysAgo: 20 + i });
    for (let i = 0; i < 4; i++) await jobs.insert({ title: `Post ${i}`, is_community: true, daysAgo: i });
    return jobs;
  }

  async function titles(jobs: Awaited<ReturnType<typeof seeded>>): Promise<string[]> {
    const res = await jobs.db.query<{ title: string }>("select title from public.jobs order by title");
    return res.rows.map((row) => row.title);
  }

  it("keeps every field represented instead of only the newest postings", async () => {
    const jobs = await seeded();
    await jobs.db.query("select public.trim_jobs(6, 2)");
    const kept = await titles(jobs);
    assert.equal(kept.filter((t) => t.startsWith("Software")).length + kept.filter((t) => t.startsWith("UX")).length, 6);
    assert.equal(kept.filter((t) => t.startsWith("UX")).length, 3);
    assert.equal(kept.filter((t) => t.startsWith("Post")).length, 2);
  });

  it("keeps the newest community posts and the newest of a field", async () => {
    const jobs = await seeded();
    await jobs.db.query("select public.trim_jobs(6, 2)");
    const kept = await titles(jobs);
    assert.ok(kept.includes("Post 0") && kept.includes("Post 1") && !kept.includes("Post 3"));
    assert.ok(kept.includes("Software Engineer 0") && !kept.includes("Software Engineer 11"));
  });

  it("never removes a job somebody tracks", async () => {
    const jobs = await seeded();
    await jobs.db.exec("create table public.applications (job_id text)");
    const old = await jobs.db.query<{ external_id: string }>("select external_id from public.jobs where title = 'Software Engineer 11'");
    await jobs.db.query("insert into public.applications values ($1)", [old.rows[0].external_id]);
    await jobs.db.query("select public.trim_jobs(6, 2)");
    assert.ok((await titles(jobs)).includes("Software Engineer 11"));
  });

  it("is not callable by visitors", async () => {
    const { db } = await createJobsDb();
    await db.exec("set role anon");
    await assert.rejects(db.query("select public.trim_jobs()"));
  });
});
