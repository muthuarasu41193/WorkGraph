/** What the server does with the guide facts, and with the move to published. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import type { VaultExperienceInsert } from "../../vault";
import { checkFactRules, type FactRuleReads, type FactStoredGuide } from "../fact-rules";
import { loadFactFields } from "../facts-store";

const DRAFT: FactStoredGuide = {
  status: "draft",
  company: "Acme",
  role: "Electrician",
  skills: ["Wiring"],
  difficulty: "medium",
  result: "offer",
  interview_date: "2026-10-01",
};
const SUMMARY =
  "Two rounds for a site electrician role over two weeks, with what each panel asked and how I prepared.";
const FACTS = { experienceYears: 2, interviewMode: "online" as const, city: "Pune", appliedVia: null, processWeeks: null };
const EMPTY = { experienceYears: null, interviewMode: null, city: "", appliedVia: null, processWeeks: null };

function reads(patch: Partial<FactRuleReads> = {}): FactRuleReads {
  return {
    facts: async () => ({ ready: true, fields: FACTS }),
    studio: async () => ({ ready: true, fields: { guideType: "full_guide", summary: SUMMARY } }),
    storedRounds: async () => [
      { name: "Practical", asked: "Wire a changeover switch" },
      { name: "Panel", asked: "Why this site?" },
    ],
    ...patch,
  };
}

const run = (input: VaultExperienceInsert, stored = DRAFT, patch: Partial<FactRuleReads> = {}) =>
  checkFactRules(input, stored, reads(patch));

const noFacts = async () => ({ ready: true, fields: EMPTY });

describe("saving guide facts", () => {
  it("saves the values it was sent, tidied", async () => {
    assert.deepEqual(
      await run({ experience_years: 0, interview_mode: "both", city: " Pune ", applied_via: "campus", process_weeks: 3 }),
      {
        ok: true,
        columns: { experience_years: 0, interview_mode: "both", city: "Pune", applied_via: "campus", process_weeks: 3 },
      },
    );
    assert.deepEqual(await run({ city: "", applied_via: null }), { ok: true, columns: { city: "", applied_via: null } });
  });

  it("refuses values that are not on the list, out of range or a contact", async () => {
    for (const input of [
      { experience_years: 80 },
      { experience_years: "3" as unknown as number },
      { interview_mode: "phone" as "online" },
      { city: "me@example.com" },
      { city: 5 as unknown as string },
      { applied_via: "bribe" as "other" },
      { process_weeks: 1.5 },
    ]) {
      assert.equal((await run(input)).ok, false, JSON.stringify(input));
    }
  });

  it("writes none of the new columns before the SQL is run", async () => {
    const facts = async () => ({ ready: false });
    assert.deepEqual(await run({ city: "Pune" }, DRAFT, { facts }), { ok: true, columns: {} });
    assert.equal((await run({ status: "published" }, DRAFT, { facts })).ok, true);
  });
});

describe("publishing", () => {
  it("publishes a complete draft, from stored values or the ones sent", async () => {
    assert.equal((await run({ status: "published" })).ok, true);
    assert.equal((await run({ status: "published" }, DRAFT, { facts: noFacts })).ok, false);
    const sent = { status: "published" as const, experience_years: 1, interview_mode: "online" as const, city: "Remote" };
    assert.equal((await run(sent, DRAFT, { facts: noFacts })).ok, true);
  });

  it("refuses a draft missing an older required field", async () => {
    for (const patch of [{ difficulty: null }, { result: null }, { interview_date: null }, { skills: [] }]) {
      const result = await run({ status: "published" }, { ...DRAFT, ...patch });
      assert.equal(result.ok, false, JSON.stringify(patch));
    }
    assert.equal((await run({ status: "published", skills: [" "] })).ok, false);
    assert.equal((await run({ status: "published" }, DRAFT, { storedRounds: async () => [] })).ok, false);
  });

  it("holds an archived guide to the rules when it goes back up", async () => {
    assert.equal((await run({ status: "published" }, { ...DRAFT, status: "archived" }, { facts: noFacts })).ok, false);
  });

  it("does not force the new fields on a guide that is already published", async () => {
    const live = { ...DRAFT, status: "published", difficulty: null };
    assert.equal((await run({ status: "published" }, live, { facts: noFacts })).ok, true);
    assert.equal((await run({ company: "Acme Ltd" }, live, { facts: noFacts })).ok, true);
  });

  it("runs in the update path before anything is saved", () => {
    const server = readFileSync(new URL("../../vault-server.ts", import.meta.url), "utf8");
    const body = server.slice(server.indexOf("export async function updateExperienceForSeller"));
    const check = body.indexOf("checkFactRules(");
    assert.ok(check > 0 && check < body.indexOf("recordSellerAgreement(") && check < body.indexOf(".update(patch)"));
    assert.ok(body.indexOf("facts.columns") < body.indexOf(".update(patch)"));
  });
});

describe("reading guide facts", () => {
  const db = (result: { data: unknown; error: unknown }) =>
    ({ from: () => ({ select: () => ({ in: async () => result }) }) }) as never;

  it("reports not ready while the columns are missing, and throws other errors", async () => {
    const missing = await loadFactFields(db({ data: null, error: { code: "42703", message: "no column" } }), ["a"]);
    assert.equal(missing.ready, false);
    await assert.rejects(loadFactFields(db({ data: null, error: { code: "500", message: "down" } }), ["a"]), /down/);
  });

  it("keys the cleaned facts by guide id", async () => {
    const found = await loadFactFields(db({ data: [{ id: "a", city: "Pune", experience_years: 4 }], error: null }), ["a"]);
    assert.equal(found.byId.get("a")?.city, "Pune");
    assert.equal(found.byId.get("a")?.experienceYears, 4);
  });
});
