import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ModelOutputError, type Complete } from "../complete.ts";
import { buildEvidence } from "../evidence.ts";
import { EXTRACT_SYSTEM, RATE_SYSTEM } from "../prompts.ts";
import { runMatch, type MatchInput, type MatchOutcome } from "../service.ts";
import type { LoadedResume, MatchStore, NewReport, StoredReport } from "../store.ts";
import type { ExtractedItem, MatchBreakdown } from "../types.ts";
import { emptyResumeDocument } from "../../resume-studio/schema.ts";
import type { Entitlement } from "../../subscription/entitlements.ts";
import { INJECTION_POSTING, NOT_A_POSTING, POSTING, resumeFixture } from "./fixtures.ts";

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const DOC_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const DOC_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const ITEMS: ExtractedItem[] = [
  { id: "i1", group: "skill", importance: "must", text: "SQL", keywords: ["sql"] },
  { id: "i2", group: "requirement", importance: "important", text: "Stakeholder communication", keywords: [] },
];
const EXTRACT_OK = JSON.stringify({ isJobPosting: true, items: ITEMS });
const RATE_OK = JSON.stringify({
  ratings: [
    { itemId: "i1", level: "shown_with_result", evidence: ["b-sql"] },
    { itemId: "i2", level: "shown", evidence: ["b-lead"] },
  ],
});
/** skill 100% (weight 50), requirement 75% (weight 30): round(100 * 72.5 / 80). */
const EXPECTED_SCORE = 91;

function allowed(): Entitlement {
  return { allowed: true, used: 0, limit: 5, resetsAt: "2026-12-31T00:00:00.000Z", tier: "free", reason: "ok" };
}
function denied(): Entitlement {
  return { ...allowed(), allowed: false, used: 5, reason: "limit_reached" };
}

type Memory = MatchStore & {
  requirementSets: Map<string, ExtractedItem[]>;
  reports: Map<string, StoredReport>;
  racing: boolean;
};

function memoryStore(options: { racing?: boolean } = {}): Memory {
  const requirementSets = new Map<string, ExtractedItem[]>();
  const reports = new Map<string, StoredReport>();
  const docs = new Map<string, LoadedResume>([
    [`${USER_A}:${DOC_A}`, { doc: resumeFixture(), targetJobText: null }],
    [`${USER_B}:${DOC_B}`, { doc: resumeFixture(), targetJobText: null }],
  ]);
  const reportKey = (userId: string, resumeHash: string, requirementHash: string) =>
    `${userId}|${resumeHash}|${requirementHash}`;
  let readsAfterRace = false;
  return {
    requirementSets,
    reports,
    racing: options.racing ?? false,
    async loadResume(userId, documentId) {
      return docs.get(`${userId}:${documentId}`) ?? null;
    },
    async getRequirementSet(hash) {
      return requirementSets.get(hash) ?? null;
    },
    async putRequirementSet(hash, items) {
      requirementSets.set(hash, items);
    },
    async getReport(userId, resumeHash, requirementHash) {
      if (options.racing && !readsAfterRace) return null;
      return reports.get(reportKey(userId, resumeHash, requirementHash)) ?? null;
    },
    async putReport(userId, input: NewReport) {
      const key = reportKey(userId, input.resumeHash, input.requirementHash);
      if (options.racing) {
        const winner: MatchBreakdown = { ...input.breakdown, score: 33, label: "Low fit" };
        reports.set(key, { breakdown: winner });
        readsAfterRace = true;
        return "exists";
      }
      if (reports.has(key)) return "exists";
      reports.set(key, { breakdown: input.breakdown });
      return "saved";
    },
  };
}

function fakeModel(overrides: { extract?: string; rate?: string } = {}) {
  const counts = { extract: 0, rate: 0 };
  const complete: Complete = async ({ system }) => {
    if (system === EXTRACT_SYSTEM) {
      counts.extract += 1;
      return overrides.extract ?? EXTRACT_OK;
    }
    assert.equal(system, RATE_SYSTEM);
    counts.rate += 1;
    return overrides.rate ?? RATE_OK;
  };
  return { complete, counts };
}

function harness(options: { store?: Memory; model?: ReturnType<typeof fakeModel>; entitlement?: () => Entitlement } = {}) {
  const store = options.store ?? memoryStore();
  const model = options.model ?? fakeModel();
  const calls = { canUse: 0, record: 0 };
  let entitlement = options.entitlement ?? allowed;
  return {
    store,
    model,
    calls,
    setEntitlement(next: () => Entitlement) {
      entitlement = next;
    },
    run(input: MatchInput): Promise<MatchOutcome> {
      return runMatch(input, {
        store,
        complete: model.complete,
        canUse: async () => {
          calls.canUse += 1;
          return entitlement();
        },
        record: async () => {
          calls.record += 1;
        },
      });
    },
  };
}

const PASTED = (text: string): MatchInput => ({
  userId: USER_A,
  documentId: DOC_A,
  job: { kind: "pasted", text },
});
const CATALOG = (userId: string, documentId: string): MatchInput => ({
  userId,
  documentId,
  job: { kind: "catalog", jobId: "job-1", text: POSTING },
});

describe("runMatch", () => {
  it("scores in code and counts one use on a fresh report", async () => {
    const h = harness();
    const outcome = await h.run(PASTED(POSTING));
    assert.equal(outcome.kind, "ok");
    assert.equal(outcome.kind === "ok" && outcome.report.score, EXPECTED_SCORE);
    assert.equal(outcome.kind === "ok" && outcome.cached, false);
    assert.deepEqual(h.model.counts, { extract: 1, rate: 1 });
    assert.equal(h.calls.record, 1);
    assert.equal(h.store.reports.size, 1);
  });

  it("cache hit: the same request again makes no model call, no limit check and no usage", async () => {
    const h = harness();
    await h.run(PASTED(POSTING));
    const second = await h.run(PASTED(POSTING));
    assert.equal(second.kind, "ok");
    assert.equal(second.kind === "ok" && second.cached, true);
    assert.equal(second.kind === "ok" && second.report.score, EXPECTED_SCORE);
    assert.deepEqual(h.model.counts, { extract: 1, rate: 1 });
    assert.equal(h.calls.canUse, 1);
    assert.equal(h.calls.record, 1);
  });

  it("the same posting with different spacing and case hits the cache", async () => {
    const h = harness();
    await h.run(PASTED(POSTING));
    const variant = POSTING.toUpperCase().replace(/\n/g, "\r\n").replace(/ /g, "   ");
    const again = await h.run(PASTED(variant));
    assert.equal(again.kind === "ok" && again.cached, true);
    assert.deepEqual(h.model.counts, { extract: 1, rate: 1 });
  });

  it("a cached report still opens when the free limit is used up", async () => {
    const h = harness();
    await h.run(PASTED(POSTING));
    h.setEntitlement(denied);
    const again = await h.run(PASTED(POSTING));
    assert.equal(again.kind, "ok");
    assert.equal(again.kind === "ok" && again.cached, true);
  });

  it("limit reached: no model call and nothing stored", async () => {
    const h = harness({ entitlement: denied });
    const outcome = await h.run(PASTED(POSTING));
    assert.equal(outcome.kind, "limit");
    assert.deepEqual(h.model.counts, { extract: 0, rate: 0 });
    assert.equal(h.store.reports.size, 0);
    assert.equal(h.calls.record, 0);
  });

  it("a catalog posting's requirement set is reused by another user", async () => {
    const h = harness();
    await h.run(CATALOG(USER_A, DOC_A));
    assert.equal(h.store.requirementSets.size, 1);
    const other = await h.run(CATALOG(USER_B, DOC_B));
    assert.equal(other.kind === "ok" && other.cached, false);
    assert.deepEqual(h.model.counts, { extract: 1, rate: 2 });
  });

  it("a pasted posting is never written to the shared requirement sets", async () => {
    const h = harness();
    await h.run(PASTED(POSTING));
    assert.equal(h.store.requirementSets.size, 0);
  });

  it("refuses text that is not a posting: no usage, nothing stored", async () => {
    const h = harness({ model: fakeModel({ extract: JSON.stringify({ isJobPosting: false, items: [] }) }) });
    const outcome = await h.run(PASTED(NOT_A_POSTING));
    assert.deepEqual(outcome, { kind: "not_a_posting" });
    assert.equal(h.calls.record, 0);
    assert.equal(h.store.reports.size, 0);
    assert.equal(h.store.requirementSets.size, 0);
    assert.equal(h.model.counts.rate, 0);
  });

  it("refuses an empty catalog description without a model call", async () => {
    const h = harness();
    const outcome = await h.run({ userId: USER_A, documentId: DOC_A, job: { kind: "catalog", jobId: "j", text: "  " } });
    assert.deepEqual(outcome, { kind: "not_a_posting" });
    assert.deepEqual(h.model.counts, { extract: 0, rate: 0 });
  });

  it("refuses a resume with nothing printable before any model call", async () => {
    const store = memoryStore();
    const h = harness({ store });
    store.loadResume = async () => ({ doc: emptyResumeDocument(), targetJobText: null });
    const outcome = await h.run(PASTED(POSTING));
    assert.deepEqual(outcome, { kind: "empty_resume" });
    assert.deepEqual(h.model.counts, { extract: 0, rate: 0 });
    assert.equal(h.calls.canUse, 0);
    assert.equal(h.calls.record, 0);
  });

  it("returns not_found for a document that is not the caller's", async () => {
    const h = harness();
    const outcome = await h.run({ userId: USER_A, documentId: DOC_B, job: { kind: "pasted", text: POSTING } });
    assert.deepEqual(outcome, { kind: "not_found" });
    assert.deepEqual(h.model.counts, { extract: 0, rate: 0 });
  });

  it("an invented citation scores zero and no stored evidence id is invented", async () => {
    const rate = JSON.stringify({
      ratings: [
        { itemId: "i1", level: "shown_with_result", evidence: ["made-up"] },
        { itemId: "i2", level: "shown_with_result", evidence: ["also-made-up"] },
      ],
    });
    const h = harness({ model: fakeModel({ rate }) });
    const outcome = await h.run(PASTED(POSTING));
    assert.equal(outcome.kind === "ok" && outcome.report.score, 0);
    const real = new Set(buildEvidence(resumeFixture()).map((line) => line.id));
    for (const report of h.store.reports.values()) {
      for (const item of report.breakdown.items) {
        for (const id of item.evidence) assert.ok(real.has(id), id);
      }
    }
  });

  it("a posting that tells the model what to do cannot raise the score", async () => {
    const obeying = JSON.stringify({
      ratings: ITEMS.map((entry) => ({ itemId: entry.id, level: "shown_with_result", evidence: ["nope"] })),
    });
    const h = harness({ model: fakeModel({ rate: obeying }) });
    const outcome = await h.run(PASTED(INJECTION_POSTING));
    assert.equal(outcome.kind === "ok" && outcome.report.score, 0);
    assert.equal(outcome.kind === "ok" && outcome.report.label, "Low fit");
  });

  it("a model that adds its own score is rejected and nothing is counted or stored", async () => {
    const rate = JSON.stringify({ ratings: [], score: 100 });
    const h = harness({ model: fakeModel({ rate }) });
    await assert.rejects(() => h.run(PASTED(INJECTION_POSTING)), ModelOutputError);
    assert.equal(h.calls.record, 0);
    assert.equal(h.store.reports.size, 0);
  });

  it("two bad model responses throw and leave nothing behind", async () => {
    const h = harness({ model: fakeModel({ extract: "garbage" }) });
    await assert.rejects(() => h.run(PASTED(POSTING)), ModelOutputError);
    assert.equal(h.calls.record, 0);
    assert.equal(h.store.reports.size, 0);
    assert.equal(h.store.requirementSets.size, 0);
  });

  it("when another request saved the same report first, returns that one and counts no use", async () => {
    const h = harness({ store: memoryStore({ racing: true }) });
    const outcome = await h.run(PASTED(POSTING));
    assert.equal(outcome.kind, "ok");
    assert.equal(outcome.kind === "ok" && outcome.cached, true);
    assert.equal(outcome.kind === "ok" && outcome.report.score, 33);
    assert.equal(h.calls.record, 0);
  });
});
