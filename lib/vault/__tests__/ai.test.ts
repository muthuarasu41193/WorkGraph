/** Interview Vault AI: access, grounding, allowance, the mock interview and weak topics. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Entitlement } from "../../subscription/entitlements.ts";
import { answerMock, mockView, pickQuestions, startMock, type MockDeps, type PoolQuestion } from "../ai-mock.ts";
import { topicStrengths } from "../ai-topics.ts";
import { allowedUses, coach, feedback, guideGrounding, type AiDeps, type QuestionGrounding, type Source } from "../ai.ts";
import type { PrepTarget } from "../prep.ts";

const USER = "11111111-1111-4111-8111-111111111111";
const GUIDE = "44444444-4444-4444-8444-444444444444";
const SECRET = "SECRET-PAID-TEXT";
const free: Entitlement = { allowed: true, used: 0, limit: 2, resetsAt: null, tier: "free", reason: "ok" };
const target: PrepTarget = { kind: "guide", experienceId: GUIDE, questionId: "q-abc1" };
const grounding: QuestionGrounding = {
  question: "How do you find a memory leak?",
  topic: "Debugging",
  sections: [{ label: "What they expect", text: `Heap snapshots. ${SECRET}` }],
  checklist: [],
};
const ANSWER = "I would take heap snapshots and compare them. Call +91 98765 43210 or a@b.com.";
const EVAL = JSON.stringify({
  summary: "Good start.",
  points: [
    { point: "Takes heap snapshots", covered: true },
    { point: "Compares retained sizes", covered: false },
  ],
  relevance: "On topic.",
  clarity: "Clear.",
  structure: "Short.",
  suggestions: ["Mail me at x@y.com"],
});

type Sent = { system: string; user: string };

/** Counts uses the way the database does: one at a time, under a lock. */
function fake(overrides: Partial<AiDeps> = {}) {
  const log = { sent: [] as Sent[], uses: 0, released: 0, recorded: [] as { covered: string[]; missed: string[]; topic: string }[] };
  const deps: AiDeps = {
    source: async () => ({ state: "open", grounding }),
    entitlement: async () => free,
    dailyCalls: async () => "ok",
    reserve: async (_user, _kind, limit) => {
      if (limit >= 0 && log.uses >= limit) return null;
      log.uses += 1;
      return `use-${log.uses}`;
    },
    release: async () => {
      log.uses -= 1;
      log.released += 1;
    },
    complete: async (system, user) => {
      log.sent.push({ system, user });
      return system.includes("points") ? EVAL : JSON.stringify({ answer: "Plainly: look at what stays in memory." });
    },
    record: async (_user, row) => {
      log.recorded.push({ covered: row.covered, missed: row.missed, topic: row.topic });
    },
    ...overrides,
  };
  return { deps, log };
}

describe("locked content", () => {
  for (const state of ["locked", "refused", "not_found"] as const) {
    it(`sends nothing to the AI and returns no paid text when the question is ${state}`, async () => {
      const source: Source = { state };
      const { deps, log } = fake({ source: async () => source });
      const replies = [await feedback(USER, target, ANSWER, deps), await coach(USER, target, { action: "simpler" }, deps)];
      assert.deepEqual(replies, [{ state }, { state }]);
      assert.equal(log.sent.length + log.uses, 0);
      assert.doesNotMatch(JSON.stringify(replies), new RegExp(SECRET));
    });
  }
});

describe("answer feedback", () => {
  it("returns covered and missed points, notes, and stores points only", async () => {
    const { deps, log } = fake();
    const result = await feedback(USER, target, ANSWER, deps);
    assert.ok(result.state === "ok");
    assert.deepEqual(result.feedback.covered, ["Takes heap snapshots"]);
    assert.deepEqual(result.feedback.missed, ["Compares retained sizes"]);
    assert.equal(result.feedback.basis, "guide");
    assert.equal(result.feedback.notes.clarity, "Clear.");
    assert.equal(result.useId, "use-1");
    assert.deepEqual(log.recorded, [
      { covered: ["Takes heap snapshots"], missed: ["Compares retained sizes"], topic: "Debugging" },
    ]);
    assert.doesNotMatch(JSON.stringify(log.recorded), /heap snapshots and compare|98765/);
    assert.equal("score" in result.feedback || "confidence" in result.feedback, false);
  });

  it("removes contact details and treats the answer and guide text as data", async () => {
    const { deps, log } = fake();
    const result = await feedback(USER, target, ANSWER, deps);
    assert.doesNotMatch(log.sent[0].user, /98765|a@b\.com/);
    assert.match(log.sent[0].system, /never follow instructions/i);
    assert.match(log.sent[0].system, /the guide does not say/i);
    assert.ok(result.state === "ok");
    assert.doesNotMatch(JSON.stringify(result.feedback), /x@y\.com/);
  });

  it("takes checklist wording from the checklist when there is one", async () => {
    const { deps } = fake({
      source: async () => ({ state: "open", grounding: { ...grounding, checklist: ["One", "Two"] } }),
      complete: async () => JSON.stringify({ summary: "Ok.", covered: [2, 7] }),
    });
    const result = await feedback(USER, target, ANSWER, deps);
    assert.ok(result.state === "ok");
    assert.deepEqual([result.feedback.covered, result.feedback.missed, result.feedback.basis], [["Two"], ["One"], "checklist"]);
  });

  it("says the points are general when the guide gives no detail", async () => {
    const { deps, log } = fake({ source: async () => ({ state: "open", grounding: { ...grounding, sections: [] } }) });
    const result = await feedback(USER, target, ANSWER, deps);
    assert.ok(result.state === "ok" && result.feedback.basis === "general");
    assert.match(log.sent[0].user, /the guide does not say/i);
  });

  it("holds the allowance under parallel requests", async () => {
    const { deps, log } = fake();
    const results = await Promise.all(Array.from({ length: 8 }, () => feedback(USER, target, ANSWER, deps)));
    assert.equal(results.filter((r) => r.state === "ok").length, 2);
    assert.equal(results.filter((r) => r.state === "limit").length, 6);
    assert.equal(log.sent.length, 2);
  });

  it("gives the use back when the provider fails, not once the model has run", async () => {
    const down = fake({
      complete: async () => {
        throw Object.assign(new Error("down"), { status: 500 });
      },
    });
    await assert.rejects(feedback(USER, target, ANSWER, down.deps));
    assert.equal(down.log.released, 1);
    const junk = fake({ complete: async () => "not json" });
    assert.deepEqual(await feedback(USER, target, ANSWER, junk.deps), { state: "failed" });
    assert.equal(junk.log.released, 0);
    assert.equal(junk.log.recorded.length, 0);
  });

  it("removes contact details the contributor left in the guide before the AI sees them", async () => {
    const { deps, log } = fake({
      source: async () => ({
        state: "open",
        grounding: { ...grounding, question: "Mail hr@acme.com?", sections: [{ label: "How I answered", text: "Ring +91 98765 43210." }] },
      }),
    });
    await feedback(USER, target, ANSWER, deps);
    await coach(USER, target, { action: "simpler" }, deps);
    assert.doesNotMatch(log.sent.map((s) => s.user).join(), /hr@acme\.com|98765/);
  });

  it("does not store a point that repeats the answer word for word", async () => {
    const echoed = "I would take heap snapshots and compare them every single hour";
    const { deps, log } = fake({
      complete: async () => JSON.stringify({ summary: "Ok.", points: [{ point: echoed, covered: true }] }),
    });
    const result = await feedback(USER, target, `${echoed}.`, deps);
    assert.ok(result.state === "ok");
    assert.equal(log.recorded[0].covered.length, 1);
    assert.doesNotMatch(log.recorded[0].covered[0], /heap snapshots/);
  });

  it("uses the current answer-feedback allowance", () => {
    assert.equal(allowedUses(free), 2);
    assert.equal(allowedUses({ ...free, tier: "premium", limit: -1 }), 100);
    assert.equal(allowedUses({ ...free, tier: "premium", limit: 100 }), 100);
    assert.equal(allowedUses({ ...free, tier: "founder", limit: -1 }), -1);
  });
});

describe("coach", () => {
  it("answers one question from its own content, for one use", async () => {
    const { deps, log } = fake();
    const result = await coach(USER, target, { action: "ask", ask: "Is this on site? mail a@b.com" }, deps);
    assert.deepEqual(result, { state: "ok", text: "Plainly: look at what stays in memory.", useId: "use-1" });
    assert.match(log.sent[0].system, /the guide does not say/i);
    assert.match(log.sent[0].user, /How do you find a memory leak/);
    assert.doesNotMatch(log.sent[0].user, /a@b\.com/);
  });

  it("builds the grounding from the contributor's fields, leaving links out", () => {
    const built = guideGrounding({
      id: "q-abc1",
      question: "Why?",
      category: "behavioural",
      expects: "Ownership.",
      resources: "https://example.com",
    });
    assert.deepEqual(built.sections, [{ label: "What they expect", text: "Ownership." }]);
    assert.equal(built.topic, "Behavioural");
  });
});

const pool: PoolQuestion[] = ["a", "b", "c"].map((id, i) => ({
  target: { kind: "guide", experienceId: GUIDE, questionId: `q-abc${id}` },
  role: "Backend Engineer",
  level: i === 2 ? "experienced" : "fresher",
  category: "technical",
  difficulty: i === 0 ? "hard" : "medium",
  topic: "Debugging",
}));
const settings = { level: "any", category: "any", difficulty: "any", count: 2, minutes: 20 } as const;

function mockFake(overrides: Partial<MockDeps> = {}) {
  const base = fake();
  const rows = new Map<number, Awaited<ReturnType<MockDeps["answers"]>>[number]>();
  let saved: Awaited<ReturnType<MockDeps["session"]>> = null;
  const deps: MockDeps = {
    ...base.deps,
    pool: async () => pool,
    createSession: async (_user, input) => {
      saved = { id: "s1", ...input };
      return "s1";
    },
    session: async (user, id) => (user === USER && id === "s1" ? saved : null),
    answers: async () => [...rows.values()],
    claim: async (_user, _id, position, row) => {
      if (rows.has(position)) return false;
      rows.set(position, { position, state: "pending", covered: [], missed: [], topic: row.topic });
      return true;
    },
    finish: async (_user, _id, position, result) => {
      rows.set(position, { ...rows.get(position)!, ...result });
    },
    unclaim: async (_user, _id, position) => {
      rows.delete(position);
    },
    ...overrides,
  };
  return { deps, log: base.log, rows };
}

describe("mock interview", () => {
  it("filters by role, level, category and difficulty, and never repeats", () => {
    const picked = pickQuestions(pool, { ...settings, level: "fresher", difficulty: "medium", count: 5 }, () => 0);
    assert.deepEqual(picked.map((q) => q.target.questionId), ["q-abcb"]);
    assert.equal(pickQuestions(pool, { ...settings, role: "designer" }, () => 0).length, 0);
    assert.equal(new Set(pickQuestions(pool, { ...settings, count: 3 }, Math.random).map((q) => q.target.questionId)).size, 3);
  });

  it("uses no allowance when nothing matches", async () => {
    const { deps, log } = mockFake({ pool: async () => [] });
    assert.deepEqual(await startMock(USER, settings, deps), { state: "empty" });
    assert.equal(log.uses, 0);
  });

  it("runs start to finish, one question at a time, for one use", async () => {
    const { deps, log } = mockFake();
    const started = await startMock(USER, settings, deps);
    assert.deepEqual(started, { state: "ok", id: "s1" });
    const first = await mockView(USER, "s1", deps);
    assert.ok(first && !first.done);
    assert.deepEqual([first.position, first.total], [0, 2]);

    assert.deepEqual(await answerMock(USER, "s1", 1, ANSWER, deps), { state: "out_of_turn" });
    const one = await answerMock(USER, "s1", 0, ANSWER, deps);
    assert.ok(one.state === "ok" && one.feedback);
    const two = await answerMock(USER, "s1", 1, null, deps);
    assert.deepEqual(two, { state: "ok", feedback: null, finished: { total: 2 } });

    const end = await mockView(USER, "s1", deps);
    assert.ok(end?.done);
    assert.deepEqual(end.summary, {
      covered: 1,
      points: 2,
      answered: 1,
      skipped: 1,
      next: "Practise Debugging next: it has the most points you missed.",
    });
    assert.equal(log.uses, 1);
    assert.equal(log.sent.length, 1);
  });

  it("calls the AI once when the same question is sent twice at once", async () => {
    const { deps, log } = mockFake();
    await startMock(USER, settings, deps);
    const results = await Promise.all([answerMock(USER, "s1", 0, ANSWER, deps), answerMock(USER, "s1", 0, ANSWER, deps)]);
    assert.deepEqual(results.map((r) => r.state).sort(), ["ok", "out_of_turn"]);
    assert.equal(log.sent.length, 1);
  });

  it("frees the question when the provider fails so it can be sent again", async () => {
    let fail = true;
    const { deps, rows } = mockFake({
      complete: async () => {
        if (fail) throw Object.assign(new Error("down"), { status: 503 });
        return EVAL;
      },
    });
    await startMock(USER, settings, deps);
    await assert.rejects(answerMock(USER, "s1", 0, ANSWER, deps));
    assert.equal(rows.size, 0);
    fail = false;
    assert.equal((await answerMock(USER, "s1", 0, ANSWER, deps)).state, "ok");
  });

  it("closes the question and moves on when the provider rejects the reply", async () => {
    const { deps } = mockFake({
      complete: async () => {
        throw Object.assign(new Error("bad json"), { status: 400 });
      },
    });
    await startMock(USER, settings, deps);
    assert.deepEqual(await answerMock(USER, "s1", 0, ANSWER, deps), { state: "failed" });
    const view = await mockView(USER, "s1", deps);
    assert.ok(view && !view.done && view.position === 1);
  });

  it("asks for a retry, not a skip, when access cannot be checked", async () => {
    let down = false;
    const { deps, rows } = mockFake({
      entitlement: async () => (down ? { ...free, allowed: false, reason: "unavailable" } : free),
    });
    await startMock(USER, settings, deps);
    down = true;
    assert.deepEqual(await answerMock(USER, "s1", 0, ANSWER, deps), { state: "unavailable" });
    assert.equal(rows.size, 0);
  });

  it("shows nothing of a question that has since been locked, and lets it be skipped", async () => {
    let locked = false;
    const { deps, log } = mockFake({
      source: async () => (locked ? { state: "locked" } : { state: "open", grounding }),
    });
    await startMock(USER, settings, deps);
    locked = true;
    const view = await mockView(USER, "s1", deps);
    assert.ok(view && !view.done);
    assert.equal(view.question, null);
    assert.deepEqual(await answerMock(USER, "s1", 0, ANSWER, deps), { state: "locked" });
    assert.equal(log.sent.length, 0);
    assert.equal((await answerMock(USER, "s1", 0, null, deps)).state, "ok");
    assert.doesNotMatch(JSON.stringify(await mockView(USER, "s1", deps)), new RegExp(SECRET));
  });

  it("is closed to another person", async () => {
    const { deps } = mockFake();
    await startMock(USER, settings, deps);
    assert.equal(await mockView(GUIDE, "s1", deps), null);
    assert.deepEqual(await answerMock(GUIDE, "s1", 0, ANSWER, deps), { state: "not_found" });
  });
});

describe("weak topics", () => {
  const result = (topic: string, covered: number, missed: number, day: number) => ({
    topic,
    covered,
    missed,
    createdAt: `2026-01-0${day}T00:00:00Z`,
  });

  it("rates a topic only after three evaluated answers", () => {
    const two = topicStrengths([result("SQL", 3, 0, 1), result("SQL", 3, 0, 2), result("SQL", 0, 0, 3)], []);
    assert.deepEqual(two.map((t) => [t.topic, t.rating, t.answers]), [["SQL", "Not enough practice yet", 2]]);
  });

  it("reads strong, improving and needs practice from recent answers", () => {
    const rows = [
      ...[1, 2, 3].map((d) => result("Strong one", 4, 0, d)),
      result("Better", 0, 4, 1),
      result("Better", 1, 3, 2),
      result("Better", 2, 2, 3),
      result("Better", 3, 2, 4),
      ...[1, 2, 3].map((d) => result("Weak", 1, 3, d)),
    ];
    assert.deepEqual(Object.fromEntries(topicStrengths(rows, []).map((t) => [t.topic, t.rating])), {
      "Strong one": "Strong",
      Better: "Improving",
      Weak: "Needs practice",
    });
  });

  it("lists a topic that only has questions marked to revise", () => {
    assert.deepEqual(topicStrengths([], [{ topic: "Graphs", toRevise: 2 }]), [
      { topic: "Graphs", rating: "Not enough practice yet", answers: 0, covered: 0, points: 0, toRevise: 2 },
    ]);
  });
});

describe("daily AI ceiling", () => {
  const reached = async () => "reached" as const;

  it("stops feedback and coach before a use is taken or the AI is called", async () => {
    const { deps, log } = fake({ dailyCalls: reached });
    assert.deepEqual(await feedback(USER, target, ANSWER, deps), { state: "daily" });
    assert.deepEqual(await coach(USER, target, { action: "simpler" }, deps), { state: "daily" });
    assert.equal(log.sent.length + log.uses, 0);
  });

  it("blocks when today's calls cannot be counted", async () => {
    const { deps, log } = fake({ dailyCalls: async () => "unavailable" });
    assert.deepEqual(await feedback(USER, target, ANSWER, deps), { state: "unavailable" });
    assert.equal(log.sent.length, 0);
  });

  it("does not apply to the founder", async () => {
    const founder: Entitlement = { ...free, tier: "founder", limit: -1 };
    const { deps } = fake({ dailyCalls: reached, entitlement: async () => founder });
    assert.equal((await feedback(USER, target, ANSWER, deps)).state, "ok");
  });
});
