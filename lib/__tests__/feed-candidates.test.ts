import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { buildCandidateTiers, selectCandidateIds, termPattern } from "../feed-candidates";
import { fetchRankCandidates } from "../jobs-catalog";
import { fakeJobsClient, jobRow } from "./helpers/fake-jobs-client";

const NOW = Date.now();
const daysAgo = (days: number) => new Date(NOW - days * 86_400_000).toISOString();

const engineer = { headline: "Software Engineer", skills: ["react", "typescript", "node.js", "aws"] };

/** 5,200 newer unrelated listings, so a "newest 5,000" cut would miss anything older. */
const filler = Array.from({ length: 5200 }, (_, i) =>
  jobRow(i + 1, { title: "Warehouse Associate", description: "Packing and loading.", posted_at: daysAgo(1) }),
);
const olderMatch = jobRow(9001, {
  title: "Software Engineer",
  description: "We use React, TypeScript, Node.js and AWS.",
  posted_at: daysAgo(20),
});
const staleMatch = jobRow(9002, {
  title: olderMatch.title,
  description: olderMatch.description,
  posted_at: daysAgo(45),
});
const selectionFails = { failWhen: (q: { titlePattern?: string }) => q.titlePattern !== undefined };

describe("termPattern", () => {
  const matches = (term: string, text: string) => new RegExp(termPattern([term])!, "i").test(text);

  it("matches punctuation in skills literally", () => {
    assert.ok(matches("c++", "Strong C++ required"));
    assert.ok(matches("c#", "C# and .NET"));
    assert.ok(matches(".net", "C# and .NET"));
    assert.ok(matches("node.js", "Node.js services"));
    assert.ok(!matches("node.js", "nodexjs"));
  });

  it("treats short skills as whole words", () => {
    assert.ok(matches("go", "We write Go services"));
    assert.ok(!matches("go", "A good category"));
    assert.ok(!matches("ts", "benefits"));
  });

  it("never emits a backslash or double quote from profile text", () => {
    const pattern = termPattern(['a),(b"', "x\\y", "[z]"])!;
    assert.doesNotMatch(pattern, /["\\]/);
    assert.doesNotThrow(() => new RegExp(pattern, "i"));
  });

  it("returns null when nothing usable is left", () => {
    assert.equal(termPattern(["", "  ", "x".repeat(60)]), null);
  });
});

describe("buildCandidateTiers", () => {
  it("bounds the filter size for a long skill list", () => {
    const skills = Array.from({ length: 40 }, (_, i) => `skill${i}`);
    for (const tier of buildCandidateTiers({ headline: "Engineer", skills })) {
      assert.ok((tier.description?.length ?? 0) < 6000, tier.name);
    }
  });

  it("still looks in descriptions for a one-skill profile", () => {
    const tiers = buildCandidateTiers({ skills: ["salesforce"] });
    assert.ok(tiers.some((tier) => tier.name === "skills" && tier.description?.includes("salesforce")));
  });
});

describe("selectCandidateIds", () => {
  it("keeps a relevant older job that a newest-5,000 cut would drop, and skips stale ones", async () => {
    const { client } = fakeJobsClient([...filler, olderMatch, staleMatch]);
    const ids = await selectCandidateIds(client, engineer, NOW);
    assert.ok(ids!.includes(9001));
    assert.ok(!ids!.includes(9002));
    assert.ok(ids!.length < 500);
  });

  it("returns null when any selection query fails", async () => {
    const { client } = fakeJobsClient([olderMatch], selectionFails);
    assert.equal(await selectCandidateIds(client, engineer, NOW), null);
  });
});

describe("fetchRankCandidates", () => {
  it("loads a catalogue of 5,000 or fewer exactly as before", async () => {
    const { client, queries } = fakeJobsClient(filler.slice(0, 300));
    const result = await fetchRankCandidates(client, engineer);
    assert.equal(result.rows?.length, 300);
    assert.ok(queries.every((q) => q.titlePattern === undefined));
  });

  it("loads descriptions only for selected ids in a large catalogue", async () => {
    const { client, queries } = fakeJobsClient([...filler, olderMatch]);
    const result = await fetchRankCandidates(client, engineer);
    assert.ok(result.rows!.some((row) => row.id === 9001));
    assert.ok(result.rows!.length < 500);
    assert.equal(result.total, 5201);
    const wide = queries.filter((q) => q.columns.includes("description"));
    assert.ok(wide.length > 0 && wide.every((q) => q.ids !== undefined && q.ids.length <= 200));
  });

  it("falls back to the newest 5,000 when selection fails", async () => {
    const { client } = fakeJobsClient([...filler, olderMatch], selectionFails);
    const result = await fetchRankCandidates(client, engineer);
    assert.equal(result.rows?.length, 5000);
  });
});
