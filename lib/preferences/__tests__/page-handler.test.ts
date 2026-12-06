import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { RecommendedJobCard } from "../../job-dashboard";
import { handlePreferencePage } from "../page-handler";
import { readLimitedJson } from "../body";

const CARD = { id: "job-1" } as RecommendedJobCard;

function input(over: Partial<Parameters<typeof handlePreferencePage>[0]> = {}) {
  return {
    userId: "me",
    allowed: true,
    prefs: { targetRoles: ["Recruiter"] },
    loadPage: async () => ({ jobs: [CARD], total: 1, hasMore: false }),
    ...over,
  };
}

describe("handlePreferencePage", () => {
  it("answers 200 with the page", async () => {
    const result = await handlePreferencePage(input());
    assert.equal(result.status, 200);
    assert.deepEqual(result.body.jobs, [CARD]);
  });

  it("never falls back to unfiltered jobs", async () => {
    for (const [over, status] of [
      [{ userId: null }, 401],
      [{ prefs: null }, 409],
      [{ prefs: {} }, 409],
      [{ allowed: false }, 429],
      [{ loadPage: async () => ({ jobs: null, total: 0, hasMore: false }) }, 503],
    ] as const) {
      const result = await handlePreferencePage(input(over));
      assert.equal(result.status, status);
      assert.equal(result.body.ok, false);
      assert.equal(result.body.jobs, undefined);
    }
  });
});

describe("readLimitedJson", () => {
  const post = (body: string, headers: Record<string, string> = { "content-type": "application/json" }) =>
    new Request("http://localhost/api/preferences", { method: "PUT", body, headers });

  it("parses a small JSON body", async () => {
    assert.deepEqual(await readLimitedJson(post('{"a":1}'), 100), { ok: true, body: { a: 1 } });
  });

  it("rejects a large body, a wrong content type and invalid JSON", async () => {
    assert.deepEqual(await readLimitedJson(post("x".repeat(101)), 100), { ok: false, status: 413 });
    assert.deepEqual(await readLimitedJson(post("{}", { "content-type": "text/plain" }), 100), { ok: false, status: 415 });
    assert.deepEqual(await readLimitedJson(post("{nope"), 100), { ok: false, status: 400 });
  });
});
