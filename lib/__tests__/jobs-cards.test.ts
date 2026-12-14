import assert from "node:assert/strict";
import { before, describe, it } from "node:test";

import { activeChips, EMPTY_FILTERS, parseFilters, toQuery, toRpcPayload } from "../jobs-search/filters";
import { matchBand } from "../jobs-search/match";
import { jobTags } from "../jobs-search/tags";
import { experienceYears } from "../job-sections";
import { createJobsDb, type JobsDb } from "./helpers/jobs-db";

const NOW = Date.parse("2026-12-14T12:00:00Z");

describe("matchBand", () => {
  it("names the overlap without promising anything", () => {
    assert.equal(matchBand(70).label, "Strong overlap");
    assert.equal(matchBand(69).label, "Some overlap");
    assert.equal(matchBand(39).label, "Little overlap");
  });
});

describe("jobTags", () => {
  const base = { postedAt: null, direct: false, visa: false };

  it("adds nothing the posting did not give", () => {
    assert.deepEqual(jobTags(base, NOW), []);
    assert.deepEqual(jobTags({ ...base, postedAt: "2026-12-01T00:00:00Z" }, NOW), []);
  });

  it("marks postings from the last two days, the employer's own, and visa mentions", () => {
    const tags = jobTags({ postedAt: "2026-12-13T00:00:00Z", direct: true, visa: true }, NOW);
    assert.deepEqual(tags.map((tag) => tag.id), ["new", "direct", "visa"]);
  });
});

describe("years filter in the address", () => {
  it("reads only the offered values", () => {
    assert.equal(parseFilters(new URLSearchParams("years=3")).maxYears, 3);
    assert.equal(parseFilters(new URLSearchParams("years=4")).maxYears, null);
  });

  it("is written back, sent to the database and shown as a chip", () => {
    const filters = { ...EMPTY_FILTERS, maxYears: 5 as const };
    assert.equal(toQuery(filters), "years=5");
    assert.equal(toRpcPayload(filters, { pageSize: 10 }).max_years, 5);
    assert.deepEqual(activeChips(filters).map((chip) => chip.label), ["Asks for up to 5 years"]);
  });
});

describe("jobs_years in the database", () => {
  let jobs: JobsDb;
  before(async () => {
    jobs = await createJobsDb();
  });

  const texts = [
    "6 years of experience",
    "5+ years experience",
    "3-5 years of relevant professional experience",
    "2 to 4 yrs of experience",
    "7 years’ experience",
    "We have been around for 12 years.",
    "0 years of experience",
    "40 years of combined experience",
    "",
  ];

  it("agrees with the card's reading of the same text", async () => {
    for (const text of texts) {
      const res = await jobs.db.query<{ y: number | null }>("select public.jobs_years($1) as y", [text]);
      assert.equal(res.rows[0].y, experienceYears(text), text);
    }
  });

  it("filters on the stated number and counts each choice", async () => {
    await jobs.insert({ title: "Two", description: "2 years of experience" });
    await jobs.insert({ title: "Six", description: "6+ years of experience" });
    await jobs.insert({ title: "Unstated" });
    const res = await jobs.db.query<{ out: { jobs: { title: string; years_required: number | null }[]; facets: { years: Record<string, number> } } }>(
      "select public.search_jobs($1::jsonb) as out",
      [JSON.stringify({ max_years: 3 })],
    );
    const { out } = res.rows[0];
    assert.deepEqual(out.jobs.map((job) => [job.title, job.years_required]), [["Two", 2]]);
    assert.deepEqual(out.facets.years, { "1": 0, "3": 1, "5": 1, "8": 2, "10": 2 });
  });

  it("follows an edited description", async () => {
    await jobs.reset();
    const id = await jobs.insert({ title: "Changing", description: "2 years of experience" });
    await jobs.db.query("update public.jobs set description = $1 where id = $2", ["8 years of experience", id]);
    const res = await jobs.db.query<{ y: number }>("select years_required as y from public.jobs where id = $1", [id]);
    assert.equal(res.rows[0].y, 8);
  });
});
