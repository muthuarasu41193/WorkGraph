import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";

import { loadCompanyInfo } from "../jobs-search/company";
import { activeChips, EMPTY_FILTERS, parseFilters, toQuery, toRpcPayload } from "../jobs-search/filters";
import { createJobsDb, type JobsDb } from "./helpers/jobs-db";

let jobs: JobsDb;
let client: SupabaseClient;

type Out = { total: number; jobs: { title: string; company_industries: string[] }[]; facets: { industry: Record<string, number> } };

async function search(filters: Record<string, unknown>): Promise<Out> {
  return (await jobs.db.query<{ out: Out }>("select public.search_jobs($1::jsonb) as out", [JSON.stringify(filters)])).rows[0].out;
}

before(async () => {
  jobs = await createJobsDb();
  await jobs.insert({ title: "Bank Engineer", company: "Payco" });
  await jobs.insert({ title: "Second Payco Role", company: "Payco", daysAgo: 1 });
  await jobs.insert({ title: "Clinic Engineer", company: "Medco", daysAgo: 2 });
  await jobs.insert({ title: "Unknown Engineer", company: "Nobody", daysAgo: 3 });
  await jobs.db.exec(`
    insert into public.companies (company_key, domain) values ('payco', 'payco.example'), ('medco', 'medco.example')
      on conflict do nothing;
    update public.companies set wikidata_id = 'Q1', founded = 2010, industries = '{financial services,software}' where company_key = 'payco';
    update public.companies set industries = '{health care}' where company_key = 'medco';
  `);
  client = {
    rpc: async (_name: string, args: { f: unknown }) => ({ data: await search(args.f as Record<string, unknown>), error: null }),
    from: () => ({
      select: () => ({
        eq: (_column: string, key: string) => ({
          maybeSingle: async () => ({ data: (await jobs.db.query("select * from public.companies where company_key = $1", [key])).rows[0] ?? null }),
        }),
      }),
    }),
  } as unknown as SupabaseClient;
});

describe("industry filter", () => {
  it("keeps only companies Wikidata puts in the industry, and counts each one", async () => {
    const out = await search({ industries: ["health care"] });
    assert.deepEqual(out.jobs.map((job) => job.title), ["Clinic Engineer"]);
    assert.deepEqual(out.facets.industry, { "financial services": 2, software: 2, "health care": 1 });
  });

  it("leaves every job in when nothing is picked", async () => {
    const out = await search({});
    assert.equal(out.total, 4);
    assert.deepEqual(out.jobs.find((job) => job.title === "Unknown Engineer")?.company_industries, []);
  });

  it("travels in the address without clashing with the older alert key", () => {
    const filters = parseFilters(new URLSearchParams("sector=software&sector=health+care"));
    assert.deepEqual(filters.industries, ["software", "health care"]);
    assert.equal(toQuery(filters), "sector=software&sector=health+care");
    assert.deepEqual(toRpcPayload(filters, { pageSize: 5 }).industries, ["software", "health care"]);
    assert.deepEqual(activeChips({ ...EMPTY_FILTERS, industries: ["software"] }).map((chip) => chip.label), ["software"]);
  });
});

describe("company tab", () => {
  it("shows stored facts and the other roles", async () => {
    const info = await loadCompanyInfo(client, "payco", "x:1");
    assert.equal(info.profile?.founded, 2010);
    assert.equal(info.profile?.website, "payco.example");
    assert.deepEqual(info.roles.map((role) => role.title), ["Second Payco Role"]);
    assert.equal(info.openRoles, 1);
  });

  it("shows no facts for a company that was not matched", async () => {
    assert.equal((await loadCompanyInfo(client, "medco", "")).profile, null);
    assert.equal((await loadCompanyInfo(client, "nobody", "")).profile, null);
  });
});
