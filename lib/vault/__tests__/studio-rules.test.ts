/** What the server does with a guide update before saving it. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import type { VaultExperienceInsert } from "../../vault";
import { checkStudioRules, type StudioRuleReads } from "../studio-rules";

const STORED = { price_inr: 499, company: "Acme", role: "Electrician", status: "draft" };
const SUMMARY =
  "Two rounds for a site electrician role over two weeks, with what each panel asked and how I prepared.";
const ROUNDS = [
  { name: "Practical", description: "", asked: "Wire a changeover switch" },
  { name: "Panel", description: "", asked: "Why this site?" },
];

function reads(patch: Partial<StudioRuleReads> = {}): StudioRuleReads {
  return {
    studio: async () => ({ ready: true, fields: { guideType: "full_guide", summary: SUMMARY } }),
    proven: async () => false,
    storedRounds: async () => ROUNDS,
    ...patch,
  };
}

const run = (input: VaultExperienceInsert, stored = STORED, patch: Partial<StudioRuleReads> = {}) =>
  checkStudioRules(input, stored, reads(patch));

describe("server price band check", () => {
  it("rejects a price outside the band", async () => {
    for (const price_inr of [0, 98, 198, 1000, 9999, 499.5, "499" as unknown as number, null as unknown as number]) {
      assert.equal((await run({ price_inr })).ok, false, String(price_inr));
    }
    assert.equal((await run({ price_inr: 999 })).ok, true);
  });

  it("holds the price to the guide type, new or stored", async () => {
    assert.equal((await run({ guide_type: "single_round" })).ok, false);
    assert.equal((await run({ guide_type: "single_round", price_inr: 149 })).ok, true);
    assert.equal((await run({ guide_type: "other" as "full_guide" })).ok, false);
  });

  it("allows up to 1999 only for a proven seller", async () => {
    assert.equal((await run({ price_inr: 1999 })).ok, false);
    assert.equal((await run({ price_inr: 1999 }, STORED, { proven: async () => true })).ok, true);
    assert.equal((await run({ price_inr: 2000 }, STORED, { proven: async () => true })).ok, false);
  });

  it("leaves an older out of band price alone until it changes or is published", async () => {
    const old = { ...STORED, price_inr: 4999 };
    assert.equal((await run({ price_inr: 4999 }, old)).ok, true);
    assert.equal((await run({ price_inr: 5000 }, old)).ok, false);
    assert.equal((await run({ status: "published" }, old)).ok, false);
  });

  it("checks the template at publish, from the stored rounds when none are sent", async () => {
    assert.equal((await run({ status: "published" })).ok, true);
    assert.equal((await run({ status: "published" }, STORED, { storedRounds: async () => [] })).ok, false);
    assert.equal((await run({ status: "published", preview_summary: "short" })).ok, false);
  });

  it("refuses rounds it could not save whole, so no text is cut", async () => {
    const long = "a".repeat(10_001);
    for (const rounds_data of [null, "x", [null], [{ name: "R", asked: long }], Array(21).fill({ name: "R" })]) {
      assert.equal((await run({ rounds_data: rounds_data as never })).ok, false);
    }
    assert.equal((await run({ status: "published", rounds_data: null as never })).ok, false);
    assert.equal((await run({ rounds_data: ROUNDS })).ok, true);
  });

  it("keeps a published studio guide inside its template and type", async () => {
    const live = { ...STORED, status: "published" };
    assert.equal((await run({ guide_type: "single_round", price_inr: 149 }, live)).ok, false);
    assert.equal((await run({ rounds_data: [ROUNDS[0]!] }, live)).ok, false);
    assert.equal((await run({ preview_summary: "" }, live)).ok, false);
    assert.equal((await run({ rounds_data: ROUNDS }, live)).ok, true);
    const legacy = async () => ({ ready: true, fields: { guideType: "full_guide" as const, summary: "" } });
    assert.equal((await run({ rounds_data: [ROUNDS[0]!] }, live, { studio: legacy })).ok, true);
  });

  it("before the SQL is run: full guide band, no template, no new columns", async () => {
    const studio = async () => ({ ready: false });
    assert.deepEqual(await run({ guide_type: "single_round", preview_summary: "x" }, STORED, { studio }), {
      ok: true,
      columns: {},
    });
    assert.equal((await run({ price_inr: 149 }, STORED, { studio })).ok, false);
    assert.equal((await run({ status: "published" }, STORED, { studio, storedRounds: async () => [] })).ok, true);
  });

  it("runs in the update path before anything is saved", () => {
    const server = readFileSync(new URL("../../vault-server.ts", import.meta.url), "utf8");
    const body = server.slice(server.indexOf("export async function updateExperienceForSeller"));
    const check = body.indexOf("checkStudioRules(");
    assert.ok(check > 0 && check < body.indexOf("recordSellerAgreement(") && check < body.indexOf(".update(patch)"));
  });
});
