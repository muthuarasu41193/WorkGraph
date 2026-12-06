import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { loadLiveJobCardsPage } from "../jobs-catalog";
import { fakeJobsClient, jobRow } from "./helpers/fake-jobs-client";

/** 30 matching listings; the only skill match is the OLDEST, so newest-first buries it. */
function catalogue() {
  const rows = Array.from({ length: 30 }, (_, i) =>
    jobRow(i + 1, { title: "Backend Engineer", description: "Work on billing systems." }),
  );
  rows[0] = jobRow(1, {
    title: "Rust Engineer",
    description: "Rust, tokio and systems programming.",
    posted_at: new Date(Date.now() - 10 * 86_400_000).toISOString(),
  });
  rows.push(jobRow(100, { title: "Designer", description: "Figma only." }));
  return rows;
}

const profile = { skills: ["Rust"], headline: "Rust engineer", summary: "" };

describe("loadLiveJobCardsPage with a search or filter and rank by profile", () => {
  it("ranks the filtered rows by match, not by posted date", async () => {
    const { client } = fakeJobsClient(catalogue());
    const result = await loadLiveJobCardsPage(client, ["Rust"], {
      page: 1,
      pageSize: 5,
      filters: { q: "engineer" },
      rankByProfile: true,
      includeHiringSignals: false,
      profile,
    });
    assert.equal(result.ranked, true);
    assert.equal(result.filtered, true);
    assert.equal(result.total, 30);
    assert.equal(result.jobs?.length, 5);
    assert.equal(result.jobs?.[0].title, "Rust Engineer");
    assert.equal(result.hasMore, true);
  });

  it("pages through the ranked filtered rows without repeats", async () => {
    const { client } = fakeJobsClient(catalogue());
    const base = { pageSize: 10, filters: { q: "engineer" }, rankByProfile: true, includeHiringSignals: false, profile };
    const first = await loadLiveJobCardsPage(client, ["Rust"], { ...base, page: 1 });
    const second = await loadLiveJobCardsPage(client, ["Rust"], { ...base, page: 2 });
    const ids = [...(first.jobs ?? []), ...(second.jobs ?? [])].map((job) => job.id);
    assert.equal(new Set(ids).size, 20);
  });

  it("keeps newest-first when rankByProfile is false", async () => {
    const { client } = fakeJobsClient(catalogue());
    const result = await loadLiveJobCardsPage(client, ["Rust"], {
      page: 1,
      pageSize: 5,
      filters: { q: "engineer" },
      rankByProfile: false,
      includeHiringSignals: false,
      profile,
    });
    assert.equal(result.ranked, false);
    assert.notEqual(result.jobs?.[0].title, "Rust Engineer");
  });
});

describe("ranking a filtered result set larger than one PostgREST response", () => {
  it("considers up to 2,500 of the newest matches and reports the full total", async () => {
    const rows = Array.from({ length: 2600 }, (_, i) =>
      jobRow(i + 1, { title: "Backend Engineer", description: "Billing." }),
    );
    // id 1200 is 1,400th newest: past the 1,000-row response cap, inside the 2,500 cap.
    rows[1199] = jobRow(1200, { title: "Rust Engineer", description: "Rust and tokio." });
    // id 5 is 2,596th newest: outside the cap.
    rows[4] = jobRow(5, { title: "Rust Engineer", description: "Rust and tokio." });
    const { client } = fakeJobsClient(rows);
    const result = await loadLiveJobCardsPage(client, ["Rust"], {
      page: 1,
      pageSize: 5,
      filters: { q: "engineer" },
      rankByProfile: true,
      includeHiringSignals: false,
      profile,
    });
    assert.equal(result.total, 2600);
    assert.equal(result.jobs?.[0].title, "Rust Engineer");
    assert.ok(result.jobs?.every((job) => job.id !== "5" && job.id !== 5));
  });
});

describe("a filtered ranked page", () => {
  it("keeps hits that score below the browse threshold, after the better matches", async () => {
    const rows = catalogue();
    // Stale listings score below zero; a search still has to show them.
    rows[5] = jobRow(6, { title: "Backend Engineer", posted_at: "2020-01-01T00:00:00.000Z" });
    const { client } = fakeJobsClient(rows);
    const result = await loadLiveJobCardsPage(client, ["Rust"], {
      page: 1,
      pageSize: 100,
      filters: { q: "engineer" },
      rankByProfile: true,
      includeHiringSignals: false,
      profile,
    });
    assert.equal(result.jobs?.length, 30);
    assert.equal(result.total, 30);
    assert.equal(result.hasMore, false);
    assert.equal(result.jobs?.[0].title, "Rust Engineer");
    assert.equal(result.jobs?.at(-1)?.id, "x:6");
  });
});
