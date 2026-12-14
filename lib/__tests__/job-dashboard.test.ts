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
  const asked: { rows: number; search: string | null }[] = [];
  const from = (table: string) => {
    const query = { head: false, community: false, search: null as string | null, limit: Infinity };
    const chain: Record<string, unknown> = {};
    const same = () => chain;
    Object.assign(chain, {
      select: (_columns: string, options?: { head?: boolean }) => ((query.head = Boolean(options?.head)), chain),
      eq: (column: string, value: unknown) => ((query.community ||= column === "is_community" && value === true), chain),
      textSearch: (_column: string, value: string) => ((query.search = value), chain),
      order: same, in: same, gt: same, gte: same, or: same, not: same, is: same,
      limit: (n: number) => ((query.limit = n), chain),
      range: (start: number, end: number) => ((query.limit = end - start + 1), chain),
      then: (resolve: (value: unknown) => unknown) => {
        if (table !== "jobs" || query.community) return resolve({ data: [], error: null, count: 0 });
        if (query.head) return resolve({ data: null, error: null, count: query.search ? matching : 5000 });
        asked.push({ rows: query.limit, search: query.search });
        const found = query.search ? matching : 5000;
        const data = Array.from({ length: Math.min(query.limit, found) }, (_, i) => row(i, "React Developer"));
        return resolve({ data, error: null });
      },
    });
    return chain;
  };
  return { client: { from } as unknown as SupabaseClient, asked };
}

const load = (client: SupabaseClient, skills: string[]) =>
  loadProfileJobDashboard(client, "user-1", { skills, headline: "Developer", summary: null });

describe("loadProfileJobDashboard", () => {
  it("asks only for jobs that mention the profile's skills, never the whole catalogue", async () => {
    const { client, asked } = fakeSupabase(900);
    const payload = await load(client, ["React", "Machine Learning"]);
    const total = asked.reduce((sum, query) => sum + query.rows, 0);
    assert.ok(total <= 600, `asked for ${total} rows`);
    assert.equal(asked.find((query) => query.search)?.search, '"React" or "Machine Learning"');
    assert.equal(payload.liveListings, 5000);
    assert.ok(payload.recommended.length > 0 && payload.recommended.length <= 60);
  });

  it("falls back to the newest jobs when nothing mentions a skill", async () => {
    const { client, asked } = fakeSupabase(0);
    const payload = await load(client, ["Falconry"]);
    assert.ok(asked.every((query) => query.rows <= 600));
    assert.ok(payload.recommended.length > 0);
  });
});
