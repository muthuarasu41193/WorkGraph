import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { handleReaction, loadReactionState, type ReactionStore } from "../reactions";

const GUIDE = "0b7a2c1e-5d2e-4a43-9a53-0d1f2c3b4a59";

function fakeStore(over: Partial<ReactionStore> = {}) {
  const calls: string[] = [];
  const store: ReactionStore = {
    async add(kind, userId, id) {
      calls.push(`add ${kind} ${userId} ${id}`);
    },
    async remove(kind, userId, id) {
      calls.push(`remove ${kind} ${userId} ${id}`);
    },
    async mine(kind) {
      return kind === "bookmark" ? [GUIDE] : [];
    },
    async helpfulCounts() {
      return [{ experienceId: GUIDE, count: 3 }];
    },
    ...over,
  };
  return { store, calls };
}

describe("handleReaction", () => {
  it("refuses a visitor who is not signed in", async () => {
    const { store, calls } = fakeStore();
    const result = await handleReaction({ userId: null, store, experienceId: GUIDE, on: true, body: { kind: "bookmark" } });
    assert.equal(result.status, 401);
    assert.deepEqual(calls, []);
  });

  it("rejects a bad guide id or kind", async () => {
    const { store, calls } = fakeStore();
    for (const [experienceId, body] of [["nope", { kind: "bookmark" }], [GUIDE, { kind: "like" }], [GUIDE, null]] as const) {
      const result = await handleReaction({ userId: "u1", store, experienceId, on: true, body });
      assert.equal(result.status, 400);
    }
    assert.deepEqual(calls, []);
  });

  it("adds and removes for the signed-in user only", async () => {
    const { store, calls } = fakeStore();
    await handleReaction({ userId: "u1", store, experienceId: GUIDE, on: true, body: { kind: "helpful" } });
    await handleReaction({ userId: "u1", store, experienceId: GUIDE, on: false, body: { kind: "bookmark" } });
    assert.deepEqual(calls, [`add helpful u1 ${GUIDE}`, `remove bookmark u1 ${GUIDE}`]);
  });

  it("reports a refused write without leaking the database message", async () => {
    const { store } = fakeStore({
      async add() {
        throw new Error("new row violates row-level security policy");
      },
    });
    const result = await handleReaction({ userId: "u1", store, experienceId: GUIDE, on: true, body: { kind: "helpful" } });
    assert.equal(result.status, 500);
    assert.doesNotMatch(String(result.body.error), /row-level/);
  });
});

describe("loadReactionState", () => {
  it("combines my marks with public helpful counts", async () => {
    const state = await loadReactionState(fakeStore().store, "u1", [GUIDE]);
    assert.deepEqual(state[GUIDE], { bookmarked: true, helpful: false, helpfulCount: 3 });
  });

  it("is empty, not broken, when the tables are not there yet", async () => {
    const { store } = fakeStore({
      async mine() {
        throw new Error("relation does not exist");
      },
    });
    assert.deepEqual(await loadReactionState(store, "u1", [GUIDE]), {});
  });
});
