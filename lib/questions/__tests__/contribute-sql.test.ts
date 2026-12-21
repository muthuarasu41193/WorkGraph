/**
 * Phase 2 in a real Postgres (PGlite), driven by the app's own handlers: a report goes from the
 * form to a published page, nothing is public before approval, and rewards stay inside their cap.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import type { PGlite } from "@electric-sql/pglite";

import { addUsers, failureAs, readRepoFile, U1, U2, U3 } from "../../access/__tests__/helpers/db.ts";
import { plansDb } from "../../plans/__tests__/helpers/db.ts";
import { viewQuestion, unlockQuestion, type QuestionAccessDb } from "../access.ts";
import { DEBRIEF_ATTESTATION_VERSION } from "../contribute.ts";
import { handleCompanyRequest, handleDebrief, handleSighting, handleTakedown } from "../contribute-handle.ts";
import type { Rpc, RpcResult } from "../contribute-store.ts";
import { handleReviewAction, type ReviewStore } from "../review.ts";

const PHASE1 = "supabase/migrations/20261229120000_question_bank.sql";
const PHASE2 = "supabase/migrations/20261230120000_question_contribute.sql";
const NOW = new Date("2026-12-19T10:00:00Z");
const STAFF = { id: "99999999-9999-4999-8999-999999999999", role: "admin" as const };
const lf = (text: string) => text.replace(/\r\n/g, "\n").trim();

/** Calls the database function by name, as service_role, the way supabase.rpc() does. */
function rpcOn(db: PGlite): Rpc {
  return async (fn, args) => {
    const names = Object.keys(args);
    const values = names.map((name) => {
      const value = args[name];
      return value !== null && typeof value === "object" ? JSON.stringify(value) : value;
    });
    const call = names.map((name, index) => `${name} => $${index + 1}`).join(", ");
    await db.exec("set role service_role");
    try {
      const { rows } = await db.query<{ result: RpcResult }>(`select public.${fn}(${call}) as result`, values);
      return rows[0].result;
    } finally {
      await db.exec("reset role");
    }
  };
}

function post(body: unknown, origin = "http://localhost") {
  return new Request("http://localhost/api", {
    method: "POST",
    headers: { "Content-Type": "application/json", host: "localhost", origin },
    body: JSON.stringify(body),
  });
}

const report = {
  company: "Acme Labs",
  role: "Backend Engineer",
  month: "2026-11",
  experienceLevel: "fresher",
  driveType: "campus",
  result: "waiting",
  lines: [
    { round: "coding", topic: "Data structures", text: "Priya asked me to reverse a linked list. Mail priya@acme.test" },
    { round: "hr", topic: "Behavioural", text: "Why do you want to work here, and call me on +91 98765 43210" },
  ],
  attested: true,
  attestationVersion: DEBRIEF_ATTESTATION_VERSION,
};

/** Stands in for the model: renames the person, and tries to leak an address back. */
const complete = async (_system: string, user: string) => {
  assert.doesNotMatch(user, /priya@acme|98765/, "contact details must be gone before the AI sees the text");
  return JSON.stringify({
    items: [
      { n: 1, title: "Reverse a linked list", text: "[name removed] asked me to reverse a linked list.", difficulty: "easy" },
      { n: 2, title: "Why do you want to work here?", text: "Why do you want to work here? x@y.test", difficulty: "easy" },
    ],
    flags: ["person_name", "made_up_flag"],
  });
};

const deps = (db: PGlite, userId: string) => ({
  rpc: rpcOn(db),
  getUser: async () => ({ id: userId }),
  rateLimit: () => ({ allowed: true, retryAfterSec: 0 }),
  enabled: true,
  isBarred: async () => false,
  complete,
  now: NOW,
});

function reviewStore(db: PGlite, audit: string[] = []): ReviewStore {
  return {
    insertAudit: async (entry) => {
      audit.push(entry.action);
      return { kind: "ok", value: null };
    },
    rpc: rpcOn(db),
    closeTakedown: async () => "ok",
  };
}

async function rows<T>(db: PGlite, sql: string, params: unknown[] = []): Promise<T[]> {
  return (await db.query<T>(sql, params)).rows;
}

const pending = (db: PGlite, userId: string) =>
  rows<{ id: string }>(db, "select id from public.question_submissions where user_id = $1 and status = 'pending'", [userId]);

function approval(id: string, titles: string[]) {
  return {
    action: "approve_debrief",
    id,
    companySlug: "acme-labs",
    companyName: "Acme Labs",
    role: "Backend Engineer",
    items: titles.map((title) => ({
      title,
      body: `Body of ${title}`,
      round: "coding",
      topic: "Data structures",
      difficulty: "easy",
    })),
  };
}

/** The reads lib/questions/server.ts makes. */
function accessDb(db: PGlite): QuestionAccessDb {
  const rpc = rpcOn(db);
  return {
    hasUnlock: async (userId, questionId) =>
      (await rows(db, "select 1 from public.question_unlocks where user_id = $1 and question_id = $2", [userId, questionId]))
        .length > 0,
    unlock: async (userId, questionId, limit) =>
      (await rpc("unlock_question", { p_user: userId, p_question: questionId, p_limit: limit })) as never,
    readContent: async (questionId) =>
      (await rows<{ body: string; checklist: string[] }>(
        db,
        "select body, checklist from public.question_content where question_id = $1",
        [questionId],
      ))[0] ?? null,
  };
}

const free = async () => ({
  allowed: false, used: 0, limit: 0, resetsAt: null, tier: "free" as const, reason: "limit_reached" as const,
});

describe("contributing, from form to published page", () => {
  let db: PGlite;
  let published: string[] = [];

  before(async () => {
    db = await plansDb();
    await db.exec(readRepoFile(PHASE1));
    await db.exec(readRepoFile(PHASE2));
    await db.exec(readRepoFile(PHASE2)); // safe to run again
    await addUsers(db);
  });

  after(() => db.close());

  it("keeps every contribution private from visitors and signed-in users", async () => {
    for (const role of ["anon", "authenticated"]) {
      for (const sql of [
        "select * from public.question_submissions",
        "select * from public.question_rewards",
        "select * from public.question_sightings",
        "select * from public.question_company_requests",
        "select * from public.takedown_requests",
        `select public.submit_debrief('${U1}', '{}'::jsonb, 9, 9)`,
        `select public.approve_debrief('${U1}', '${U1}', 'a', 'A', 'r', '[]'::jsonb, 9)`,
        `select public.review_sightings('${U1}', '${U1}', true)`,
      ]) {
        assert.match((await failureAs(db, role, sql)) ?? "", /permission denied/i, `${role}: ${sql}`);
      }
    }
  });

  it("is closed unless the flag is on", async () => {
    const response = await handleDebrief(post(report), { ...deps(db, U1), enabled: false });
    assert.equal(response.status, 404);
    assert.equal((await pending(db, U1)).length, 0);
  });

  it("refuses another site, an unattested report and an old interview", async () => {
    assert.equal((await handleDebrief(post(report, "https://evil.test"), deps(db, U1))).status, 403);
    assert.equal((await handleDebrief(post({ ...report, attested: false }), deps(db, U1))).status, 400);
    assert.equal((await handleDebrief(post({ ...report, month: "2020-01" }), deps(db, U1))).status, 400);
    assert.equal((await handleDebrief(post({ ...report, month: "2027-02" }), deps(db, U1))).status, 400);
    assert.equal((await pending(db, U1)).length, 0);
  });

  it("refuses a suspended account", async () => {
    const response = await handleDebrief(post(report), { ...deps(db, U1), isBarred: async () => true });
    assert.equal(response.status, 403);
    assert.equal((await pending(db, U1)).length, 0);
  });

  it("stores a submission without contact details and publishes nothing", async () => {
    assert.equal((await handleDebrief(post(report), deps(db, U1))).status, 200);
    const [row] = await rows<{ items: unknown; tidied: unknown; risk_flags: string[] }>(
      db,
      "select items, tidied, risk_flags from public.question_submissions where user_id = $1",
      [U1],
    );
    assert.doesNotMatch(JSON.stringify([row.items, row.tidied]), /@acme|98765|x@y\.test/);
    assert.deepEqual([...row.risk_flags].sort(), ["contact_details", "person_name"]);
    assert.equal((await rows(db, "select 1 from public.questions")).length, 0);
    assert.equal((await rows(db, "select 1 from public.question_companies")).length, 0);
  });

  it("publishes only when a writing staff member approves, with an audit entry", async () => {
    const [{ id }] = await pending(db, U1);
    const body = approval(id, ["Reverse a linked list", "Why do you want to work here?"]);
    const refused = await handleReviewAction({ store: reviewStore(db) }, { id: U2, role: "support" }, body);
    assert.equal(refused.ok, false);
    assert.equal((await rows(db, "select 1 from public.questions")).length, 0);

    const audit: string[] = [];
    const done = await handleReviewAction({ store: reviewStore(db, audit) }, STAFF, body);
    assert.ok(done.ok);
    assert.equal(done.data.reward, "pass_days");
    published = done.data.questionIds as string[];
    assert.deepEqual(audit, ["question.approve_debrief"]);

    // The public read a company or question page makes.
    await db.exec("set role anon");
    const seen = await rows<{ title: string; label: string; month: string }>(
      db,
      "select title, label, to_char(last_reported_on, 'YYYY-MM-DD') as month from public.questions order by title",
    );
    await db.exec("reset role");
    assert.deepEqual(seen, [
      { title: "Reverse a linked list", label: "reported", month: "2026-11-01" },
      { title: "Why do you want to work here?", label: "reported", month: "2026-11-01" },
    ]);

    const grants = await rows<{ scope_key: string; days: number }>(
      db,
      "select scope_key, round(extract(epoch from expires_at - created_at) / 86400)::int as days from public.access_grants where user_id = $1",
      [U1],
    );
    assert.deepEqual(grants, [{ scope_key: "premium", days: 7 }]);

    const again = await handleReviewAction({ store: reviewStore(db) }, STAFF, body);
    assert.equal(again.ok, false);
    assert.equal((await rows(db, "select 1 from public.question_rewards")).length, 1);
  });

  it("pays 10 unlocks for later reports and stops at the monthly cap", async () => {
    const rewards: unknown[] = [];
    for (let n = 1; n <= 3; n += 1) {
      await handleDebrief(post(report), deps(db, U1));
      const [{ id }] = await pending(db, U1);
      const done = await handleReviewAction(
        { store: reviewStore(db) },
        STAFF,
        approval(id, [`Later question number ${n}`]),
      );
      assert.ok(done.ok);
      rewards.push(done.data.reward);
    }
    assert.deepEqual(rewards, ["unlocks", "unlocks", "none"]);
  });

  it("counts a repeat of a published title as another report, not a new question", async () => {
    await handleDebrief(post({ ...report, month: "2026-12" }), deps(db, U2));
    const [{ id }] = await pending(db, U2);
    const before = (await rows(db, "select 1 from public.questions")).length;
    const done = await handleReviewAction({ store: reviewStore(db) }, STAFF, approval(id, ["reverse a linked list"]));
    assert.ok(done.ok);
    assert.equal((await rows(db, "select 1 from public.questions")).length, before);
    const [row] = await rows<{ month: string }>(
      db,
      "select to_char(last_reported_on, 'YYYY-MM') as month from public.questions where title = 'Reverse a linked list'",
    );
    assert.equal(row.month, "2026-12");
  });

  it("rejects without publishing", async () => {
    await handleDebrief(post(report), deps(db, U3));
    const [{ id }] = await pending(db, U3);
    const done = await handleReviewAction(
      { store: reviewStore(db) },
      STAFF,
      { action: "reject_debrief", id, note: "Not first hand" },
    );
    assert.ok(done.ok);
    assert.equal((await pending(db, U3)).length, 0);
    assert.equal((await rows(db, "select 1 from public.question_rewards where user_id = $1", [U3])).length, 0);
    const [kept] = await rows<{ items: unknown[] }>(db, "select items from public.question_submissions where id = $1", [id]);
    assert.deepEqual(kept.items, [], "rejected text is not kept");
  });

  it("limits reports waiting for review", async () => {
    const statuses: number[] = [];
    let aiCalls = 0;
    const counted = {
      ...deps(db, U3),
      complete: (system: string, user: string) => {
        aiCalls += 1;
        return complete(system, user);
      },
    };
    for (let n = 0; n < 4; n += 1) statuses.push((await handleDebrief(post(report), counted)).status);
    assert.deepEqual(statuses, [200, 200, 200, 429]);
    assert.equal(aiCalls, 3, "a refused report must not cost an AI call");
  });

  it("opens a question with an earned unlock once the free allowance is gone", async () => {
    const access = { db: { ...accessDb(db), bonusBalance: async () => 20 }, entitlement: free };
    assert.equal((await viewQuestion(U1, published[0], access)).state, "locked");
    assert.equal((await unlockQuestion(U1, published[0], access)).state, "open");
    const [row] = await rows<{ source: string }>(db, "select source from public.question_unlocks where user_id = $1", [U1]);
    assert.equal(row.source, "bonus");
    // U2 has one approved report (Pass days) and no earned unlocks.
    assert.equal((await accessDb(db).unlock(U2, published[0], 0)).status, "limit");
  });

  it("counts 'I got this too' only after approval", async () => {
    const [target] = published;
    await db.exec(`update public.questions set last_reported_on = '2026-01-01' where id = '${target}'`);
    assert.equal((await handleSighting(post({}), target, deps(db, U2))).status, 200);
    const month = async () =>
      (await rows<{ m: string }>(db, "select to_char(last_reported_on, 'YYYY-MM') as m from public.questions where id = $1", [target]))[0].m;
    assert.equal(await month(), "2026-01");
    const done = await handleReviewAction(
      { store: reviewStore(db) },
      STAFF,
      { action: "review_sightings", questionId: target, approve: true },
    );
    assert.ok(done.ok);
    assert.notEqual(await month(), "2026-01");
  });

  it("records a company request once", async () => {
    for (let n = 0; n < 2; n += 1) {
      const response = await handleCompanyRequest(post({ company: "Zoho" }), deps(db, U1));
      assert.equal(response.status, 200);
    }
    assert.equal((await rows(db, "select 1 from public.question_company_requests")).length, 1);
  });

  it("takes a removal request from someone with no account, up to a daily cap", async () => {
    const complaint = {
      questionId: published[0],
      reason: "confidential",
      details: "This question is from our private assessment.",
      email: "legal@acme.test",
    };
    const guest = { ...deps(db, U1), getUser: async () => null, ip: () => "203.0.113.9" };
    const statuses: number[] = [];
    for (let n = 0; n < 6; n += 1) statuses.push((await handleTakedown(post(complaint), guest)).status);
    assert.deepEqual(statuses, [200, 200, 200, 200, 200, 429]);
    assert.equal((await rows(db, "select 1 from public.takedown_requests where user_id is null")).length, 5);
    // Filing alone never hides anything.
    assert.equal((await rows(db, "select 1 from public.questions where id = $1 and status = 'published'", [published[0]])).length, 1);
  });

  it("accepts text with control characters instead of failing after the AI call", async () => {
    await db.exec("delete from public.question_submissions where status = 'pending'");
    const dirty = { ...report, role: "Backend\u0000 Engineer" };
    assert.equal((await handleDebrief(post(dirty), deps(db, U2))).status, 200);
  });

  it("keeps the removal form open to signed-in people after an anonymous flood", async () => {
    await db.exec(`insert into public.takedown_requests (reason, details, contact_email)
      select 'other', 'flood of requests', 'bot' || n || '@spam.test' from generate_series(1, 200) n`);
    const complaint = { questionId: null, reason: "wrong", details: "Please correct this question.", email: "new@acme.test" };
    const from = { ...deps(db, U2), ip: () => "203.0.113.10" };
    assert.equal((await handleTakedown(post(complaint), { ...from, getUser: async () => null })).status, 429);
    assert.equal((await handleTakedown(post(complaint), from)).status, 200);
  });

  it("drops a filled hidden field without saving anything", async () => {
    const before = await db.query("select count(*)::int as n from public.takedown_requests");
    const bot = { questionId: null, reason: "other", details: "Buy my things right now.", email: "b@spam.test", website: "x" };
    assert.equal((await handleTakedown(post(bot), deps(db, U2))).status, 200);
    const after = await db.query("select count(*)::int as n from public.takedown_requests");
    assert.deepEqual(after.rows, before.rows);
  });

  it("removes rejected reports after 30 days and keeps recent ones", async () => {
    await db.exec(`update public.question_submissions set status = 'rejected', reviewed_at = now() - interval '31 days'
      where id = (select id from public.question_submissions limit 1)`);
    const count = async () =>
      (await db.query<{ n: number }>("select count(*)::int as n from public.question_submissions")).rows[0].n;
    const before = await count();
    await db.exec("select public.purge_question_bank()");
    assert.equal(await count(), before - 1);
  });

  it("gives someone already on a paid Pass unlocks, not Pass days", async () => {
    const U4 = "5a5a5a5a-5a5a-4a5a-8a5a-5a5a5a5a5a5a";
    await db.query("insert into auth.users (id, email) values ($1, 'd@x.test')", [U4]);
    await db.exec(`create table if not exists public.profiles (id uuid primary key);
      alter table public.profiles add column if not exists subscription_tier text,
        add column if not exists subscription_expires_at timestamptz;
      grant select on public.profiles to service_role;
      insert into public.profiles (id, subscription_tier) values ('${U4}', 'premium')
        on conflict (id) do update set subscription_tier = 'premium'`);
    await db.exec("delete from public.question_submissions where status = 'pending'");
    assert.equal((await handleDebrief(post(report), deps(db, U4))).status, 200);
    const [{ id }] = await pending(db, U4);
    const done = await handleReviewAction({ store: reviewStore(db) }, STAFF, approval(id, ["A paid user question"]));
    assert.ok(done.ok);
    assert.equal(done.data.reward, "unlocks");
  });

  it("shows up as applied in verify-live-schema.sql", async () => {
    const checks = await rows<{ check_name: string; status: string }>(db, readRepoFile("supabase/verify-live-schema.sql"));
    const contribute = checks.filter((row) => row.check_name.startsWith("contribute "));
    assert.equal(contribute.length, 12);
    assert.deepEqual(contribute.filter((row) => row.status !== "ok"), []);
  });

  it("is in the run-now bundle, after phase 1", () => {
    const bundle = lf(readRepoFile("supabase/question-bank-run-now.sql"));
    assert.ok(bundle.indexOf(lf(readRepoFile(PHASE2))) > bundle.indexOf(lf(readRepoFile(PHASE1))));
  });
});
