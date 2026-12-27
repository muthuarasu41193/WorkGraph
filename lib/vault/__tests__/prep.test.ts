import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { hasVaultEntitlement } from "../../security/vault-entitlement.ts";
import {
  buildPreparation,
  canOpenPrepTarget,
  PREP_NOTE_MAX,
  prepKey,
  prepSchema,
  revertPrep,
  savePrep,
  type PrepAccessDeps,
  type PrepCatalogEntry,
  type PrepItem,
  type PrepStore,
  type PrepTarget,
} from "../prep.ts";
import { handlePrep } from "../prep-handle.ts";

const ALICE = "11111111-1111-4111-8111-111111111111";
const BOB = "22222222-2222-4222-8222-222222222222";
const SELLER = "33333333-3333-4333-8333-333333333333";
const GUIDE = "44444444-4444-4444-8444-444444444444";
const BANK_Q = "55555555-5555-4555-8555-555555555555";

const guideTarget: PrepTarget = { kind: "guide", experienceId: GUIDE, questionId: "q-abc1" };

function memoryStore() {
  const rows = new Map<string, PrepItem & { userId: string }>();
  const keyOf = (userId: string, target: PrepTarget) => `${userId}|${prepKey(target)}`;
  const blank = (target: PrepTarget): PrepItem => ({
    ...target,
    bookmarked: false,
    status: null,
    note: "",
    lastSeenAt: null,
    updatedAt: "2026-12-27T00:00:00Z",
  });
  const store: PrepStore = {
    async save(userId, target, changes) {
      const key = keyOf(userId, target);
      rows.set(key, { ...(rows.get(key) ?? blank(target)), ...changes, userId });
    },
    async clear(userId, target, changes) {
      const key = keyOf(userId, target);
      const row = rows.get(key);
      if (row) rows.set(key, { ...row, ...changes });
    },
  };
  return { rows, store };
}

/** A paid guide Bob has not bought, with the real entitlement rule. */
function access(purchases: Record<string, "verified" | "pending">): PrepAccessDeps {
  return {
    bank: async (_userId, questionId) => questionId === BANK_Q,
    guide: async (userId, experienceId) =>
      experienceId === GUIDE
        ? {
            unlocked: hasVaultEntitlement({
              viewerId: userId,
              sellerId: SELLER,
              priceInr: 199,
              purchase: purchases[userId] ? { payment_status: purchases[userId] } : null,
            }),
            questionIds: ["q-abc1"],
          }
        : null,
  };
}

describe("what may be saved", () => {
  it("opens guide questions only to people entitled to the guide", async () => {
    const deps = access({ [ALICE]: "verified", [BOB]: "pending" });
    assert.equal(await canOpenPrepTarget(ALICE, guideTarget, deps), true);
    assert.equal(await canOpenPrepTarget(SELLER, guideTarget, deps), true);
    assert.equal(await canOpenPrepTarget(BOB, guideTarget, deps), false);
  });

  it("refuses a question the guide does not hold, and a guide that is not visible", async () => {
    const deps = access({ [ALICE]: "verified" });
    assert.equal(await canOpenPrepTarget(ALICE, { ...guideTarget, questionId: "q-nope" }, deps), false);
    assert.equal(await canOpenPrepTarget(ALICE, { ...guideTarget, experienceId: BOB }, deps), false);
  });

  it("asks the question bank about bank questions", async () => {
    const deps = access({});
    assert.equal(await canOpenPrepTarget(BOB, { kind: "bank", questionId: BANK_Q }, deps), true);
    assert.equal(await canOpenPrepTarget(BOB, { kind: "bank", questionId: ALICE }, deps), false);
  });
});

describe("saving", () => {
  const can = (deps: PrepAccessDeps) => (userId: string, target: PrepTarget) =>
    canOpenPrepTarget(userId, target, deps);

  it("attaches nothing to a locked guide question", async () => {
    const { rows, store } = memoryStore();
    for (const changes of [{ note: "hi" }, { bookmarked: true }, { status: "done" as const }, { seen: true as const }]) {
      const result = await savePrep(BOB, { ...guideTarget, ...changes }, { store, canOpen: can(access({})) });
      assert.equal(result.state, "locked");
    }
    assert.equal(rows.size, 0);
  });

  it("lets a person clear their own item after losing access, without creating rows", async () => {
    const { rows, store } = memoryStore();
    await savePrep(ALICE, { ...guideTarget, bookmarked: true }, { store, canOpen: async () => true });
    const locked = { store, canOpen: async () => false };
    assert.equal((await savePrep(ALICE, { ...guideTarget, bookmarked: false }, locked)).state, "ok");
    assert.equal([...rows.values()][0].bookmarked, false);
    assert.equal((await savePrep(BOB, { ...guideTarget, bookmarked: false, note: "" }, locked)).state, "ok");
    assert.equal(rows.size, 1);
  });

  it("changes only what was sent, and records when a question was seen", async () => {
    const { rows, store } = memoryStore();
    const deps = { store, canOpen: async () => true, now: () => new Date("2026-12-27T10:00:00Z") };
    await savePrep(ALICE, { ...guideTarget, note: "  Use STAR  " }, deps);
    await savePrep(ALICE, { ...guideTarget, status: "revise" }, deps);
    await savePrep(ALICE, { ...guideTarget, seen: true }, deps);
    const [row] = [...rows.values()];
    assert.equal(row.note, "Use STAR");
    assert.equal(row.status, "revise");
    assert.equal(row.lastSeenAt, "2026-12-27T10:00:00.000Z");
  });

  it("validates the request", () => {
    const bad = [
      { kind: "guide", questionId: "q-abc1", bookmarked: true },
      { kind: "bank", questionId: "q-abc1", bookmarked: true },
      { kind: "bank", questionId: BANK_Q, experienceId: GUIDE, bookmarked: true },
      { ...guideTarget },
      { ...guideTarget, status: "later" },
      { ...guideTarget, note: "x".repeat(PREP_NOTE_MAX + 1) },
      { ...guideTarget, bookmarked: true, userId: BOB },
    ];
    for (const input of bad) assert.equal(prepSchema.safeParse(input).success, false, JSON.stringify(input).slice(0, 80));
  });
});

function request(body: unknown, headers: Record<string, string> = {}) {
  return new Request("https://getworkgraph.com/api/vault/prep", {
    method: "PUT",
    headers: { "content-type": "application/json", host: "getworkgraph.com", ...headers },
    body: JSON.stringify(body),
  });
}

describe("the route", () => {
  const { rows, store } = memoryStore();
  const deps = (userId: string | null) => ({
    getUser: async () => (userId ? { id: userId } : null),
    store,
    canOpen: (id: string, target: PrepTarget) => canOpenPrepTarget(id, target, access({ [ALICE]: "verified" })),
  });

  it("needs a signed-in person from the same site", async () => {
    const body = { ...guideTarget, bookmarked: true };
    assert.equal((await handlePrep(request(body), deps(null))).status, 401);
    assert.equal((await handlePrep(request(body, { origin: "https://evil.test" }), deps(ALICE))).status, 403);
  });

  it("writes under the session's user id, never one from the body", async () => {
    assert.equal((await handlePrep(request({ ...guideTarget, bookmarked: true, userId: BOB }), deps(ALICE))).status, 400);
    assert.equal((await handlePrep(request({ ...guideTarget, bookmarked: true }), deps(ALICE))).status, 200);
    assert.deepEqual([...rows.values()].map((row) => row.userId), [ALICE]);
  });

  it("cannot touch another person's item", async () => {
    await handlePrep(request({ ...guideTarget, bookmarked: false }), deps(BOB));
    assert.equal([...rows.values()][0].bookmarked, true);
    assert.equal((await handlePrep(request({ ...guideTarget, note: "mine" }), deps(BOB))).status, 403);
  });

  it("stops a script that saves over and over", async () => {
    const body = { ...guideTarget, bookmarked: true };
    const spam = { ...deps(SELLER), getUser: async () => ({ id: "66666666-6666-4666-8666-666666666666" }), canOpen: async () => true, store: memoryStore().store };
    let status = 200;
    for (let call = 0; call < 61; call += 1) status = (await handlePrep(request(body), spam)).status;
    assert.equal(status, 429);
  });

  it("says so when the table is not there yet", async () => {
    const missing = async () => {
      throw Object.assign(new Error("missing"), { code: "42P01" });
    };
    const response = await handlePrep(request({ ...guideTarget, bookmarked: true }), {
      ...deps(ALICE),
      store: { save: missing, clear: missing },
    });
    assert.equal(response.status, 503);
  });
});

describe("the My preparation page", () => {
  const item = (questionId: string, over: Partial<PrepItem> = {}): PrepItem => ({
    kind: "bank",
    questionId,
    bookmarked: false,
    status: null,
    note: "",
    lastSeenAt: null,
    updatedAt: "2026-12-20T00:00:00Z",
    ...over,
  });
  const entry = (topic: string, locked = false): PrepCatalogEntry => ({
    title: locked ? null : "A question",
    context: "Acme",
    href: "/x",
    topic,
    locked,
  });
  const page = buildPreparation(
    [
      item("a", { status: "revise", lastSeenAt: "2026-12-21T00:00:00Z" }),
      item("b", { status: "done", lastSeenAt: "2026-12-25T00:00:00Z" }),
      item("c", { bookmarked: true }),
      item("d", { note: "remember", status: "revise" }),
      item("e", { lastSeenAt: "2026-12-26T00:00:00Z" }),
      item("gone", { bookmarked: true }),
    ],
    new Map([
      ["bank::a", entry("SQL")],
      ["bank::b", entry("SQL")],
      ["bank::c", entry("APIs")],
      ["bank::d", entry("SQL")],
      ["bank::e", entry("SQL", true)],
    ]),
  );
  const ids = (list: { questionId: string }[]) => list.map((row) => row.questionId);

  it("continues at the latest question that can still be opened", () => {
    assert.equal(page.continueItem?.questionId, "b");
  });

  it("sorts items into revise, saved and completed", () => {
    assert.deepEqual(ids(page.revise), ["a", "d"]);
    assert.deepEqual(ids(page.completed), ["b"]);
    assert.deepEqual(ids(page.saved), ["c", "d", "gone"]);
  });

  it("keeps an item whose question was removed, without a title", () => {
    assert.equal(page.saved.find((row) => row.questionId === "gone")?.entry, null);
  });

  it("counts topics marked for revision and nothing else", () => {
    assert.deepEqual(page.topics, [{ topic: "SQL", toRevise: 2 }]);
  });
});

describe("a save that failed", () => {
  it("puts back only what it changed", () => {
    const before = { bookmarked: false, status: null, note: "", lastSeenAt: null };
    const current = { ...before, bookmarked: true, status: "done" as const };
    assert.deepEqual(revertPrep(current, before, { bookmarked: true }), { ...before, status: "done" });
  });
});
