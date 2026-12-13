import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";

import { createJobsDb, type JobsDb } from "./helpers/jobs-db";
import { EMPTY_FILTERS } from "../jobs-search/filters";
import { searchJobs } from "../jobs-search/search";

let jobs: JobsDb;
let client: SupabaseClient;

before(async () => {
  jobs = await createJobsDb();
  await jobs.insert({
    title: "React Developer",
    company: "Stripe",
    location: "Pune",
    daysAgo: 10,
    description: "We use React and TypeScript. Salary: USD 90000 - 110000",
  });
  await jobs.insert({ title: "Office Manager", company: "Acme", location: "Pune", daysAgo: 0 });
  client = {
    rpc: async (_name: string, args: { f: unknown }) => {
      const res = await jobs.db.query<{ out: unknown }>("select public.search_jobs($1::jsonb) as out", [JSON.stringify(args.f)]);
      return { data: res.rows[0].out, error: null };
    },
  } as unknown as SupabaseClient;
});

describe("searchJobs", () => {
  it("returns cards with stated pay, logo details and the skill match", async () => {
    const result = await searchJobs(client, EMPTY_FILTERS, { skills: ["react", "typescript"] });
    assert.ok(result.ok);
    const job = result.jobs.find((item) => item.title === "React Developer");
    assert.ok(job);
    assert.deepEqual(job.salary, { min: 90000, max: 110000, currency: "USD", period: "year" });
    assert.equal(job.companyDomain, "stripe.com");
    assert.deepEqual(job.matchedSkills, ["react", "typescript"]);
    assert.ok((job.matchPercent ?? 0) > 0);
  });

  it("orders by skill match when asked", async () => {
    const result = await searchJobs(client, { ...EMPTY_FILTERS, sort: "match" }, { skills: ["react"] });
    assert.ok(result.ok);
    assert.equal(result.jobs[0].title, "React Developer");
    assert.equal(result.total, 2);
  });

  it("gives no match figure without skills", async () => {
    const result = await searchJobs(client, EMPTY_FILTERS, {});
    assert.ok(result.ok);
    assert.equal(result.jobs[0].matchPercent, null);
    assert.equal(result.jobs[0].title, "Office Manager");
  });

  it("says so when the database has not been updated, and returns no unfiltered jobs", async () => {
    const missing = {
      rpc: async () => ({ data: null, error: { code: "PGRST202", message: "Could not find the function" } }),
    } as unknown as SupabaseClient;
    const result = await searchJobs(missing, EMPTY_FILTERS, {});
    assert.deepEqual(result, { ok: false, reason: "not_ready" });
  });

  it("reports other failures", async () => {
    const broken = { rpc: async () => ({ data: null, error: { code: "57014", message: "timeout" } }) } as unknown as SupabaseClient;
    assert.deepEqual(await searchJobs(broken, EMPTY_FILTERS, {}), { ok: false, reason: "failed" });
  });
});
