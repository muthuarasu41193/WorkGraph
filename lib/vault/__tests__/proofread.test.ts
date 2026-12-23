import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { changesContent, guideProofreadEnabled, proofreadGuideText } from "../proofread";
import { handleProofread } from "../proofread-handle";

const ORIGINAL = "they ask me how to isolate a motor starter and i explaned the lockout steps in 2 minute";
const FIXED = "They asked me how to isolate a motor starter, and I explained the lockout steps in 2 minutes.";

describe("proofreading guard", () => {
  it("accepts spelling and grammar fixes", () => {
    assert.equal(changesContent(ORIGINAL, FIXED), false);
  });

  it("rejects invented questions, new numbers and dropped text", () => {
    assert.ok(changesContent(ORIGINAL, `${FIXED} Then the panel offered me the supervisor position.`));
    assert.ok(changesContent(ORIGINAL, FIXED.replace("2 minutes", "5 minutes")));
    assert.ok(changesContent(ORIGINAL, "They asked about motors."));
  });

  it("does not return a reply that changes content", async () => {
    const result = await proofreadGuideText(ORIGINAL, "u", async () => `${FIXED} I got the offer with 40 percent more.`);
    assert.equal(result.ok, false);
  });

  it("never sends contact details, empty or oversized text to the AI", async () => {
    let calls = 0;
    const complete = async () => {
      calls += 1;
      return "x";
    };
    for (const text of ["mail me@example.com", "", 5, "a".repeat(3001)]) {
      assert.equal((await proofreadGuideText(text, "u", complete)).ok, false);
    }
    assert.equal(calls, 0);
  });
});

describe("proofreading route", () => {
  const request = () =>
    new Request("http://localhost/api/vault/proofread", { method: "POST", body: JSON.stringify({ text: ORIGINAL }) });
  const deps = { enabled: () => true, userId: async () => "u1", usedToday: async () => 0, complete: async () => FIXED };

  it("is closed unless switched on", async () => {
    assert.equal(guideProofreadEnabled({}), false);
    assert.equal(guideProofreadEnabled({ GUIDE_PROOFREAD_ENABLED: "true" }), true);
    assert.equal((await handleProofread(request(), { ...deps, enabled: () => false })).status, 404);
  });

  it("needs a signed-in user and stops at the daily limit", async () => {
    assert.equal((await handleProofread(request(), { ...deps, userId: async () => null })).status, 401);
    assert.equal((await handleProofread(request(), { ...deps, usedToday: async () => 30 })).status, 429);
  });

  it("returns the suggestion", async () => {
    const response = await handleProofread(request(), deps);
    assert.deepEqual(await response.json(), { ok: true, text: FIXED });
  });
});
