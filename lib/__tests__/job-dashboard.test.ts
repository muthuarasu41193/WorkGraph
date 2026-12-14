import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadProfileJobDashboard } from "../job-dashboard";

const row = (n: number, title: string) => ({
  id: n, external_id: `job-${n}`, title, company: "Acme", location: "Remote", description: "Build things with React.",
  apply_url: `https://example.test/${n}`, posted_at: "2026-12-01T00:00:00Z", source: "greenhouse",
  kind: "listing", classification: "employer_hiring", is_community: false,
});

/** Records how many rows each jobs query could bring back. */
function fakeSupabase(matching: number) {
  const asked: { rows: number; skills: string[] | null }[] = [];
  const from = (table: string) => {
    const query = { head: false, community: false, limit: Infinity };
    const chain: Record<string, unknown> = {};
    const same = () => chain;
    Object.assign(chain, {
      select: (_columns: string, options?: { head?: boolean }) => ((query.head = Boolean(options?.head)), chain),
      eq: (column: string, value: unknown) => ((query.community ||= column === "is_community" && value === true), chain),
      order: same, in: same, gt: same, gte: same, or: same, not: same, is: same,
      limit: (n: number) => ((query.limit = n), chain),
      range: (start: number, end: number) => ((query.limit = end - start + 1), chain),
      then: (resolve: (value: unknown) => unknown) => {
        if (table !== "jobs" || query.community) return resolve({ data: [], error: null, count: 0 });
        if (query.head) return resolve({ data: null, error: null, count: 5000 });
        asked.push({ rows: query.limit, skills: null });
        const data = Array.from({ length: Math.min(query.limit, 5000) }, (_, i) => row(i, "React Developer"));
        return resolve({ data, error: null });
      },
    });
    return chain;
  };
  const rpc = async (_name: string, { f }: { f: { skills: string[]; limit: number; offset: number } }) => {
    asked.push({ rows: f.limit, skills: f.skills });
    const length = Math.max(0, Math.min(f.limit, matching - f.offset));
    const jobs = Array.from({ length }, (_, i) => ({ ...row(f.offset + i, "React Developer"), id: `job-${f.offset + i}` }));
    return { data: { jobs }, error: null };
  };
  return { client: { from, rpc } as unknown as SupabaseClient, asked };
}

const load = (client: SupabaseClient, skills: string[]) =>
  loadProfileJobDashboard(client, "user-1", { skills, headline: "Developer", summary: null });

describe("loadProfileJobDashboard", () => {
  it("has the database rank jobs by skill, without reading the whole catalogue", async () => {
    const { client, asked } = fakeSupabase(900);
    const payload = await load(client, ["React", "Machine Learning"]);
    const total = asked.reduce((sum, query) => sum + query.rows, 0);
    assert.ok(total <= 600, `asked for ${total} rows`);
    assert.deepEqual(asked.find((query) => query.skills)?.skills, ["React", "Machine Learning"]);
    assert.equal(payload.liveListings, 5000);
    assert.ok(payload.recommended.length > 0 && payload.recommended.length <= 60);
    assert.equal(payload.recommended[0].id.startsWith("job-"), true);
  });

  it("counts no more matches than it can list", async () => {
    const { client } = fakeSupabase(900);
    const payload = await load(client, ["React"]);
    assert.ok(payload.matchedListings <= payload.recommended.length, `${payload.matchedListings} counted`);
  });

  it("falls back to the newest jobs when the ranking returns nothing", async () => {
    const { client, asked } = fakeSupabase(0);
    const payload = await load(client, ["Falconry"]);
    assert.ok(asked.every((query) => query.rows <= 600));
    assert.ok(payload.recommended.length > 0);
  });
});
