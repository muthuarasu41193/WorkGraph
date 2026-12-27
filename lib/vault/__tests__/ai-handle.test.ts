/** The Vault AI routes: origin, sign-in, the off switch, validation and what each outcome says. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { handleAiCoach, handleAiFeedback, handleAiRating, handleMockAnswer, handleMockStart, type AiRouteDeps } from "../ai-handle.ts";
import { vaultAiSwitchedOn } from "../ai-flag.ts";

const GUIDE = "44444444-4444-4444-8444-444444444444";
const USE = "77777777-7777-4777-8777-777777777777";
const target = { kind: "guide", experienceId: GUIDE, questionId: "q-abc1" };
const answer = "I would take heap snapshots and compare them.";

let user = 0;
/** A new person each call, so the per-minute guard does not carry between tests. */
function deps(overrides: Partial<NonNullable<AiRouteDeps["ai"]>> = {}, extra: AiRouteDeps = {}): AiRouteDeps {
  user += 1;
  const id = `user-${user}`;
  return {
    getUser: async () => ({ id }),
    enabled: async () => true,
    ai: {
      source: async () => ({ state: "locked" }),
      entitlement: async () => ({ allowed: true, used: 0, limit: 2, resetsAt: null, tier: "free", reason: "ok" }),
      dailyCalls: async () => "ok",
      reserve: async () => null,
      release: async () => {},
      complete: async () => "",
      record: async () => {},
      pool: async () => [],
      createSession: async () => "s1",
      session: async () => null,
      answers: async () => [],
      claim: async () => true,
      finish: async () => {},
      unclaim: async () => {},
      ...overrides,
    },
    ...extra,
  };
}

const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("https://getworkgraph.com/api/vault/ai", {
    method: "POST",
    headers: { "Content-Type": "application/json", origin: "https://getworkgraph.com", host: "getworkgraph.com", ...headers },
    body: JSON.stringify(body),
  });

const open = async () => ({
  state: "open" as const,
  grounding: { question: "Why?", topic: "Debugging", sections: [], checklist: [] },
});

describe("vault AI routes", () => {
  it("refuses another origin and a signed-out person", async () => {
    const other = await handleAiFeedback(post({ target, answer }, { origin: "https://evil.example" }), deps());
    assert.equal(other.status, 403);
    const out = await handleAiCoach(post({ target, action: "simpler" }), deps({}, { getUser: async () => null }));
    assert.equal(out.status, 401);
  });

  it("does nothing while switched off", async () => {
    const off = deps({}, { enabled: async () => false });
    for (const response of [
      await handleAiFeedback(post({ target, answer }), off),
      await handleAiCoach(post({ target, action: "simpler" }), off),
      await handleMockStart(post({ level: "any", category: "any", difficulty: "any", count: 3, minutes: 10 }), off),
    ]) {
      assert.equal(response.status, 503);
    }
  });

  it("is on unless the environment says false", () => {
    assert.equal(vaultAiSwitchedOn({}), true);
    assert.equal(vaultAiSwitchedOn({ VAULT_AI_ENABLED: "true" }), true);
    assert.equal(vaultAiSwitchedOn({ VAULT_AI_ENABLED: " FALSE " }), false);
  });

  it("rejects a bad target, a short answer and an empty question to the coach", async () => {
    assert.equal((await handleAiFeedback(post({ target: { ...target, experienceId: undefined }, answer }), deps())).status, 400);
    assert.equal((await handleAiFeedback(post({ target, answer: "short" }), deps())).status, 400);
    assert.equal((await handleAiCoach(post({ target, action: "ask", ask: " " }), deps())).status, 400);
    assert.equal((await handleAiCoach(post({ target, action: "write_my_cv" }), deps())).status, 400);
  });

  it("answers 403 for a locked question and 402 when the month is used up", async () => {
    const locked = await handleAiFeedback(post({ target, answer }), deps());
    assert.equal(locked.status, 403);
    assert.equal(locked.headers.get("cache-control"), "private, no-store");
    const limit = await handleAiCoach(post({ target, action: "simpler" }), deps({ source: open }));
    assert.equal(limit.status, 402);
    const body = (await limit.json()) as { error: string; upgrade: boolean };
    assert.equal(body.upgrade, true);
    assert.match(body.error, /2 free AI/);
  });

  it("says so when no question matches a mock", async () => {
    const response = await handleMockStart(post({ level: "any", category: "any", difficulty: "any", count: 3, minutes: 10 }), deps());
    assert.equal(response.status, 422);
  });

  it("needs an answer or a skip for a mock question", async () => {
    assert.equal((await handleMockAnswer(post({ position: 0 }), "66666666-6666-4666-8666-666666666666", deps())).status, 400);
    assert.equal((await handleMockAnswer(post({ position: 0, skip: true }), "not-an-id", deps())).status, 404);
  });

  it("saves a rating for the signed-in person only", async () => {
    const seen: unknown[] = [];
    const extra: AiRouteDeps = {
      rate: async (id, useId, useful) => {
        seen.push([id, useId, useful]);
        return false;
      },
    };
    const d = deps({}, extra);
    const response = await handleAiRating(post({ useId: USE, useful: true }), d);
    assert.equal(response.status, 404);
    assert.deepEqual(seen, [[(await d.getUser!())!.id, USE, true]]);
  });
});
