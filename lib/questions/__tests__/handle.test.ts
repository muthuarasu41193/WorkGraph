import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Entitlement } from "../../subscription/entitlements.ts";
import type { QuestionAccessDb } from "../access.ts";
import { handleQuestionUnlock, handleQuestionView, type QuestionRouteDeps } from "../handle.ts";

const USER = "11111111-1111-4111-8111-111111111111";
const QUESTION = "22222222-2222-4222-8222-222222222222";

const db: QuestionAccessDb = {
  hasUnlock: async () => false,
  unlock: async () => ({ status: "limit", used: 5 }),
  readContent: async () => ({ body: "SECRET", checklist: ["SECRET"] }),
};

const spent: Entitlement = { allowed: false, used: 5, limit: 5, resetsAt: null, tier: "free", reason: "limit_reached" };
const free: QuestionRouteDeps = { db, getUser: async () => ({ id: USER }), entitlement: async () => spent };

const post = (origin: string) =>
  new Request(`https://getworkgraph.com/api/questions/${QUESTION}`, {
    method: "POST",
    headers: { host: "getworkgraph.com", origin },
  });

async function read(response: Response) {
  const text = await response.text();
  assert.doesNotMatch(text, /SECRET/);
  return JSON.parse(text) as { ok: boolean; state?: string };
}

describe("question API", () => {
  it("asks a visitor to sign in", async () => {
    const response = await handleQuestionView(QUESTION, { ...free, getUser: async () => null });
    assert.equal(response.status, 401);
    await read(response);
  });

  it("returns no text when a free user looks or asks for a 6th question", async () => {
    const look = await handleQuestionView(QUESTION, free);
    assert.equal(look.headers.get("cache-control"), "private, no-store");
    assert.equal((await read(look)).state, "limit");
    const unlock = await handleQuestionUnlock(post("https://getworkgraph.com"), QUESTION, free);
    assert.equal(unlock.status, 402);
    await read(unlock);
  });

  it("refuses a post from another site", async () => {
    const response = await handleQuestionUnlock(post("https://example.com"), QUESTION, free);
    assert.equal(response.status, 403);
    await read(response);
  });

  it("returns 404 for something that is not an id", async () => {
    const response = await handleQuestionView("nope", free);
    assert.equal(response.status, 404);
  });
});
