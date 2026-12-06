import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { JobRow } from "../../job-dashboard";
import { candidateOrFilters } from "../candidates";
import { loadPreferenceFeedPage, rankPreferenceRows, shouldApplyPreferences } from "../feed";
import type { StoredPreferences } from "../normalize";

const PROFILE = { skills: ["Sourcing", "Boolean search"] };
const PREFS: StoredPreferences = { targetRoles: ["Recruiter"] };

function row(id: number, partial: Partial<JobRow> = {}): JobRow {
  return {
    id,
    external_id: `job-${id}`,
    title: "Recruiter",
    company: "Acme",
    location: "Pune",
    description: "",
    apply_url: "",
    posted_at: new Date(Date.now() - id * 86_400_000).toISOString(),
    source: "greenhouse",
    kind: null,
    classification: null,
    is_community: false,
    ...partial,
  };
}

describe("shouldApplyPreferences", () => {
  const apply = (prefs: StoredPreferences | null, query: string, filters = {}) =>
    shouldApplyPreferences({ prefs, params: new URLSearchParams(query), filters });

  it("stands down when asked, when searching, and with nothing saved", () => {
    assert.equal(apply(PREFS, "prefs=off"), false);
    assert.equal(apply(PREFS, "q=nurse", { q: "nurse" }), false);
    assert.equal(apply(null, ""), false);
    assert.equal(apply({}, ""), false);
  });

  it("applies to a plain browse in any sort order", () => {
    assert.equal(apply(PREFS, "sort=salary"), true);
    assert.equal(apply(PREFS, ""), true);
  });
});

describe("candidateOrFilters", () => {
  it("strips filter syntax from user text and never touches description", () => {
    const { title, location } = candidateOrFilters({
      targetRoles: ["C++ (Backend), Senior"],
      preferredLocations: ['Pune%_,()"\\'],
    });
    for (const filter of [title ?? "", location ?? ""]) {
      assert.doesNotMatch(filter, /[()\\_]/);
      assert.doesNotMatch(filter, /description/);
      for (const part of filter.split(",")) assert.match(part, /^(title|location)\.ilike\."%[^"%]+%"$|^source\.eq\.[a-z]+$/);
    }
  });

  it("is wide enough for reordered titles and family neighbours", () => {
    const { title } = candidateOrFilters({ targetRoles: ["Product Manager"] });
    assert.match(title ?? "", /title\.ilike\."%product%"/);
    assert.match(title ?? "", /title\.ilike\."%product owner%"/);
  });

  it("lets remote listings through unless the person wants hybrid or on-site", () => {
    const open = candidateOrFilters({ preferredLocations: ["Pune"] }).location ?? "";
    assert.match(open, /location\.ilike\."%remote%"/);
    assert.match(open, /source\.eq\.remoteok/);
    const onsite = candidateOrFilters({ preferredLocations: ["Pune"], locationMode: "onsite" }).location ?? "";
    assert.doesNotMatch(onsite, /remote/);
  });

  it("keeps a place that holds punctuation wide enough for the in-memory match", () => {
    const { location } = candidateOrFilters({ preferredLocations: ["Pune (Hinjewadi)", "Noida, UP"] });
    assert.match(location ?? "", /location.ilike."%hinjewadi%"/);
    assert.match(location ?? "", /location.ilike."%noida%"/);
  });

  it("narrows by work mode when no location is set", () => {
    assert.match(candidateOrFilters({ locationMode: "remote" }).location ?? "", /source\.eq\.remoteok/);
    assert.match(candidateOrFilters({ locationMode: "hybrid" }).location ?? "", /%hybrid%/);
    assert.deepEqual(candidateOrFilters({ experienceLevel: "Mid (2-5yr)" }), { title: null, location: null });
  });
});

describe("rankPreferenceRows", () => {
  const rows = [
    row(1, { title: "Recruiter", description: "Run interviews." }),
    row(2, { title: "Staff Software Engineer" }),
    row(3, { title: "Recruiter", description: "Sourcing with Boolean search." }),
    row(4, { title: "Recruiter", description: "", posted_at: null }),
  ];

  it("filters, then ranks by skills without dropping zero-overlap jobs", () => {
    const ids = rankPreferenceRows(rows, PREFS, PROFILE, "match").map((r) => r.id);
    assert.equal(ids[0], 3);
    assert.deepEqual([...ids].sort(), [1, 3, 4]);
  });

  it("keeps the newest-first order it was given", () => {
    assert.deepEqual(rankPreferenceRows(rows, PREFS, PROFILE, "newest").map((r) => r.id), [1, 3, 4]);
  });
});

/** Narrowed queries (those using `.or`) fail; the plain catalogue still answers. */
function fakeSupabase(rows: JobRow[], options: { failNarrowed?: boolean } = { failNarrowed: true }) {
  const from = () => {
    let narrowed = false;
    let head = false;
    let range: [number, number] = [0, rows.length];
    const answer = () => {
      if (narrowed && options.failNarrowed !== false) return { data: null, count: null, error: { message: "timeout", code: "57014" } };
      if (head) return { data: null, count: rows.length, error: null };
      return { data: rows.slice(range[0], range[1] + 1), count: null, error: null };
    };
    const query = {
      select: (_columns: string, options?: { head?: boolean }) => {
        head = Boolean(options?.head);
        return query;
      },
      eq: () => query,
      order: () => query,
      or: () => {
        narrowed = true;
        return query;
      },
      range: (start: number, end: number) => {
        range = [start, end];
        return query;
      },
      then: (resolve: (value: ReturnType<typeof answer>) => unknown) => resolve(answer()),
    };
    return query;
  };
  return { from } as unknown as Parameters<typeof loadPreferenceFeedPage>[0];
}

describe("loadPreferenceFeedPage", () => {
  const options = { prefs: PREFS, profile: PROFILE, sort: "newest" as const, page: 1, pageSize: 2 };

  it("falls back to the catalogue and still filters when the narrowed query fails", async () => {
    const result = await loadPreferenceFeedPage(fakeSupabase([row(1), row(2, { title: "Nurse" })]), options);
    assert.deepEqual(result.jobs?.map((job) => job.id), ["job-1"]);
    assert.equal(result.total, 1);
  });

  it("reports an empty result as empty, not as an error", async () => {
    const result = await loadPreferenceFeedPage(fakeSupabase([row(1, { title: "Nurse" })]), options);
    assert.deepEqual(result, { jobs: [], total: 0, hasMore: false });
  });

  it("reads the narrowed query in batches and stops at a short batch", async () => {
    const many = Array.from({ length: 1500 }, (_, index) => row(index + 1));
    const result = await loadPreferenceFeedPage(fakeSupabase(many, { failNarrowed: false }), { ...options, pageSize: 100 });
    assert.equal(result.total, 1500);
    assert.equal(result.jobs?.length, 100);
    assert.equal(result.hasMore, true);
  });

  it("pages through the filtered rows", async () => {
    const result = await loadPreferenceFeedPage(fakeSupabase([row(1), row(2), row(3)]), { ...options, page: 2 });
    assert.deepEqual(result.jobs?.map((job) => job.id), ["job-3"]);
    assert.equal(result.total, 3);
    assert.equal(result.hasMore, false);
  });
});
