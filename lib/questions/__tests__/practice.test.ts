/** Answer feedback, a Sprint's effect on question access, and the Phase 4 SQL in a real Postgres. */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { PGlite } from "@electric-sql/pglite";

import { addUsers, failureAs, readRepoFile, U1, U2 } from "../../access/__tests__/helpers/db.ts";
import { plansDb } from "../../plans/__tests__/helpers/db.ts";
import type { Entitlement } from "../../subscription/entitlements.ts";
import { unlockQuestion, viewQuestion, type QuestionView } from "../access.ts";
import { parseFeedback, practiceFeedback, type PracticeDeps, type PracticeSource } from "../practice.ts";

const free: Entitlement = { allowed: true, used: 0, limit: 2, resetsAt: null, tier: "free", reason: "ok" };
const open: QuestionView = {
  state: "open",
  content: { body: "Reverse a list.", checklist: ["Names the approach", "States the cost"] },
  allowance: { used: 0, limit: 5, resetsAt: null },
};
const REPLY = JSON.stringify({ summary: "Good start.", covered: [1, 9], suggestions: ["Mail me at a@b.com", "State the cost"] });

function fake(overrides: Partial<PracticeDeps> = {}) {
  const log: { reserved: [PracticeSource, number][]; released: number; sent: string[] } = { reserved: [], released: 0, sent: [] };
  const deps: PracticeDeps = {
    view: async () => open,
    entitlement: async () => free,
    sprintCovers: async () => false,
    reserve: async (_user, _question, source, limit) => {
      log.reserved.push([source, limit]);
      return "attempt-1";
    },
    release: async () => {
      log.released += 1;
    },
    complete: async (_system, user) => {
      log.sent.push(user);
      return REPLY;
    },
    ...overrides,
  };
  return { deps, log };
}

const ask = (deps: PracticeDeps) => practiceFeedback(U1, U2, "I would walk the list and swap links. Call +91 98765 43210.", deps);

describe("practice feedback", () => {
  it("uses our checklist wording and sends no contact details to the AI", async () => {
    const { deps, log } = fake();
    const result = await ask(deps);
    assert.ok(result.state === "ok");
    assert.deepEqual(result.feedback.covered, ["Names the approach"]);
    assert.deepEqual(result.feedback.missing, ["States the cost"]);
    assert.doesNotMatch(result.feedback.suggestions.join(" "), /a@b\.com/);
    assert.doesNotMatch(log.sent[0], /98765/);
    assert.deepEqual(log.reserved, [["free", 2]]);
  });

  it("keeps the points, never the answer, for weak topics, and survives failing to", async () => {
    const kept: unknown[] = [];
    const { deps } = fake({ record: async (...args) => void kept.push(args) });
    await ask(deps);
    assert.deepEqual(kept, [[U1, U2, { covered: ["Names the approach"], missed: ["States the cost"] }]]);
    const broken = fake({
      record: async () => {
        throw new Error("no table");
      },
    });
    assert.equal((await ask(broken.deps)).state, "ok");
  });

  it("gives nothing, and calls no AI, for a question that is not open", async () => {
    const { deps, log } = fake({ view: async () => ({ state: "locked", allowance: { used: 0, limit: 5, resetsAt: null } }) });
    assert.deepEqual(await ask(deps), { state: "locked" });
    assert.equal(log.sent.length + log.reserved.length, 0);
  });

  it("stops at the monthly cap before the AI call", async () => {
    const { deps, log } = fake({ reserve: async () => null });
    assert.deepEqual(await ask(deps), { state: "limit", limit: 2, source: "free" });
    assert.equal(log.sent.length, 0);
  });

  it("caps a Sprint and a Pass at 100, and leaves the founder uncapped", async () => {
    const sprint = fake({ sprintCovers: async () => true });
    await ask(sprint.deps);
    assert.deepEqual(sprint.log.reserved, [["sprint", 100]]);
    const pass = fake({ entitlement: async () => ({ ...free, limit: -1, tier: "premium" }) });
    await ask(pass.deps);
    assert.deepEqual(pass.log.reserved, [["paid", 100]]);
    const founder = fake({ entitlement: async () => ({ ...free, limit: -1, tier: "founder" }) });
    await ask(founder.deps);
    assert.deepEqual(founder.log.reserved, [["paid", -1]]);
  });

  it("gives the slot back only when the provider fails, not once the model has run", async () => {
    const down = fake({ complete: async () => Promise.reject(new Error("down")) });
    await assert.rejects(ask(down.deps));
    assert.equal(down.log.released, 1);
    const garbled = fake({ complete: async () => "not json" });
    assert.deepEqual(await ask(garbled.deps), { state: "failed" });
    assert.equal(garbled.log.released, 0);
    const rejected = fake({ complete: async () => Promise.reject(Object.assign(new Error("bad json"), { status: 400 })) });
    await assert.rejects(ask(rejected.deps));
    assert.equal(rejected.log.released, 0);
    assert.equal(parseFeedback("{}", []), null);
  });

  it("opens a Sprint company's question without using a free unlock", async () => {
    const deps = {
      entitlement: async () => free,
      db: {
        hasUnlock: async () => false,
        unlock: async () => assert.fail("no unlock is used"),
        readContent: async () => ({ body: "b", checklist: [] }),
        sprintCovers: async () => true,
      },
    };
    assert.equal((await viewQuestion(U1, U2, deps)).state, "open");
    assert.equal((await unlockQuestion(U1, U2, deps)).state, "open");
    const suspended = { ...deps, entitlement: async () => ({ ...free, allowed: false, reason: "suspended" as const }) };
    assert.equal((await viewQuestion(U1, U2, suspended)).state, "refused");
  });
});

const QUESTION = "00000000-0000-4000-8000-000000000001";
const MIGRATION = "supabase/migrations/20261231140000_practice_and_pay.sql";

describe("phase 4 SQL", () => {
  let db: PGlite;

  before(async () => {
    db = await plansDb();
    await db.exec(readRepoFile("supabase/migrations/20261229120000_question_bank.sql"));
    await db.exec(readRepoFile(MIGRATION));
    await db.exec(readRepoFile(MIGRATION)); // safe to run again
    await addUsers(db);
    await db.exec(`
      insert into public.question_companies (slug, name) values ('acme', 'Acme');
      insert into public.questions (id, company_slug, title, role, round, topic, difficulty, status)
        values ('${QUESTION}', 'acme', 'Question number 1', 'Engineer', 'coding', 'Arrays', 'easy', 'published');
    `);
  });

  after(() => db.close());

  async function asService(sql: string, params: unknown[]): Promise<unknown> {
    await db.exec("set role service_role");
    try {
      return (await db.query<{ r: unknown }>(sql, params)).rows[0].r;
    } finally {
      await db.exec("reset role");
    }
  }
  const claim = (user: string, key: string) => asService("select public.claim_countdown($1, $2, 1) as r", [user, key]);
  const reserve = (source: PracticeSource, limit: number) =>
    asService("select public.reserve_practice_attempt($1, $2, $3, $4) as r", [U1, QUESTION, source, limit]);

  it("is the same SQL as the file the owner runs", () => {
    const lf = (text: string) => text.replace(/\r\n/g, "\n").trim();
    assert.ok(lf(readRepoFile("supabase/question-bank-run-now.sql")).includes(lf(readRepoFile(MIGRATION))));
  });

  it("never lets a visitor or signed-in user add rows or call the functions", async () => {
    for (const role of ["anon", "authenticated"]) {
      for (const sql of [
        `insert into public.countdowns (user_id, countdown_key) values ('${U1}', 'x')`,
        "delete from public.countdowns",
        "delete from public.practice_attempts",
        `select public.claim_countdown('${U1}', 'x', -1)`,
        `select public.reserve_practice_attempt('${U1}', '${QUESTION}', 'free', -1)`,
      ]) {
        assert.match((await failureAs(db, role, sql)) ?? "", /permission denied/i, `${role}: ${sql}`);
      }
    }
  });

  it("gives one free Countdown a month, and keeps it open", async () => {
    assert.equal(await claim(U1, "acme|engineer"), "claimed");
    assert.equal(await claim(U1, "acme|engineer"), "already");
    assert.equal(await claim(U1, "globex|engineer"), "limit");
    assert.equal(await claim(U2, "globex|engineer"), "claimed");
  });

  it("counts free and Sprint feedback separately", async () => {
    assert.ok(await reserve("free", 2));
    assert.ok(await reserve("free", 2));
    assert.equal(await reserve("free", 2), null);
    assert.ok(await reserve("sprint", 100));
  });

  it("adds editable limits to the plan tables", async () => {
    const { rows } = await db.query<{ feature_key: string; limit_value: number }>(
      "select feature_key, limit_value from public.plan_features where plan_key = 'free' and feature_key in ('countdown', 'practice_feedback') order by feature_key",
    );
    assert.deepEqual(rows.map((row) => [row.feature_key, row.limit_value]), [["countdown", 1], ["practice_feedback", 2]]);
  });
});
