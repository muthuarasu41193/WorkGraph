import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { handleGetPreferences, handlePutPreferences } from "../handlers";
import type { StoredPreferences } from "../normalize";
import { createSupabasePreferenceStore, type PreferenceStore } from "../store";

function memoryStore(initial: Record<string, StoredPreferences> = {}) {
  const rows = new Map(Object.entries(initial));
  const store: PreferenceStore = {
    read: async (userId) => rows.get(userId) ?? null,
    write: async (userId, prefs) => {
      rows.set(userId, prefs);
    },
  };
  return { rows, store };
}

const DATABASE_TEXT = 'permission denied for table "job_preferences"';

describe("preference handlers", () => {
  it("requires a session", async () => {
    const { store, rows } = memoryStore();
    assert.equal((await handleGetPreferences({ userId: null, store })).status, 401);
    assert.equal((await handlePutPreferences({ userId: null, store, body: {} })).status, 401);
    assert.equal(rows.size, 0);
  });

  it("answers 503 when no store is configured", async () => {
    assert.equal((await handleGetPreferences({ userId: "me", store: null })).status, 503);
    assert.equal((await handlePutPreferences({ userId: "me", store: null, body: {} })).status, 503);
  });

  it("returns only the signed-in user's preferences", async () => {
    const { store } = memoryStore({ me: { targetRoles: ["Recruiter"] }, other: { targetRoles: ["Nurse"] } });
    const result = await handleGetPreferences({ userId: "me", store });
    assert.deepEqual(result, { status: 200, body: { ok: true, preferences: { targetRoles: ["Recruiter"] } } });
  });

  it("rejects a client user id and writes nothing", async () => {
    const { store, rows } = memoryStore();
    const result = await handlePutPreferences({ userId: "me", store, body: { user_id: "other" } });
    assert.equal(result.status, 400);
    assert.equal(result.body.ok, false);
    assert.equal(rows.size, 0);
  });

  it("rejects a minimum above the maximum", async () => {
    const { store, rows } = memoryStore();
    const result = await handlePutPreferences({ userId: "me", store, body: { salaryMin: 200, salaryMax: 50 } });
    assert.equal(result.status, 400);
    assert.equal(rows.size, 0);
  });

  it("stores only preference fields under the session id", async () => {
    const { store, rows } = memoryStore();
    const body = { targetRoles: ["Recruiter"], headline: "x" };
    const result = await handlePutPreferences({ userId: "me", store, body });
    assert.equal(result.status, 200);
    assert.deepEqual([...rows], [["me", { targetRoles: ["Recruiter"] }]]);
    assert.deepEqual(result.body.preferences, { targetRoles: ["Recruiter"] });
  });

  it("never returns database text", async () => {
    const failing: PreferenceStore = {
      read: async () => {
        throw new Error(DATABASE_TEXT);
      },
      write: async () => {
        throw new Error(DATABASE_TEXT);
      },
    };
    for (const result of [
      await handleGetPreferences({ userId: "me", store: failing }),
      await handlePutPreferences({ userId: "me", store: failing, body: {} }),
    ]) {
      assert.equal(result.status, 500);
      assert.doesNotMatch(JSON.stringify(result.body), /permission|job_preferences/);
    }
  });
});

type Answer = { data: unknown; error: { code?: string; message?: string } | null };

function fakeClient(answer: Answer) {
  const filters: Array<[string, unknown]> = [];
  const query = {
    select: () => query,
    eq: (column: string, value: unknown) => {
      filters.push([column, value]);
      return query;
    },
    maybeSingle: async () => answer,
  };
  const client = { from: () => query } as unknown as Parameters<typeof createSupabasePreferenceStore>[0];
  return { client, filters };
}

describe("supabase preference store", () => {
  it("filters on the user id and reads a missing table as no preferences", async () => {
    const { client, filters } = fakeClient({ data: null, error: { code: "PGRST205" } });
    assert.equal(await createSupabasePreferenceStore(client).read("me"), null);
    assert.deepEqual(filters, [["user_id", "me"]]);
  });

  it("throws on any other read error", async () => {
    const { client } = fakeClient({ data: null, error: { code: "42501", message: DATABASE_TEXT } });
    await assert.rejects(createSupabasePreferenceStore(client).read("me"));
  });

  it("ignores stored JSON that no longer validates", async () => {
    const { client } = fakeClient({ data: { preferences: { jobTypes: ["Gig"] } }, error: null });
    assert.equal(await createSupabasePreferenceStore(client).read("me"), null);
  });
});
