import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { runWithAiContext } from "../context.ts";
import { trackedChatCompletion } from "../track.ts";
import type { AiStore, AiUsageRow } from "../store.ts";

const PARAMS = {
  model: "openai/gpt-oss-120b",
  messages: [{ role: "user" as const, content: "SECRET RESUME TEXT" }],
};
const USER = "11111111-1111-4111-8111-111111111111";

function fakeStore(overrides: Partial<AiStore> = {}) {
  const rows: AiUsageRow[] = [];
  const store: AiStore = {
    insertUsage: async (row) => void rows.push(row),
    readPricing: async () => null,
    readSettings: async () => null,
    readMonthSpend: async () => null,
    ...overrides,
  };
  return { store, rows };
}

const reply = (extra: Record<string, unknown> = {}) =>
  ({ choices: [{ message: { content: "hi" } }], ...extra }) as never;

describe("trackedChatCompletion", () => {
  it("records provider tokens and cost, with the user and feature from context", async () => {
    const { store, rows } = fakeStore();
    const result = await runWithAiContext({ userId: USER, feature: "ats_score" }, () =>
      trackedChatCompletion(PARAMS, {
        store,
        create: async () => reply({ usage: { prompt_tokens: 3000, completion_tokens: 2000 } }),
      }),
    );
    assert.equal(result.choices[0].message.content, "hi");
    assert.deepEqual(rows, [
      {
        userId: USER, feature: "ats_score", model: "openai/gpt-oss-120b", inputTokens: 3000, outputTokens: 2000,
        estimatedCostUsd: 0.00165, costIsEstimate: false, status: "ok", errorCode: null,
      },
    ]);
  });

  it("flags an estimate when the provider sends no usage, and never stores prompt text", async () => {
    const { store, rows } = fakeStore();
    await trackedChatCompletion(PARAMS, { store, create: async () => reply() });
    assert.equal(rows[0].costIsEstimate, true);
    assert.equal(rows[0].userId, null);
    assert.ok(!JSON.stringify(rows).includes("SECRET"));
  });

  it("uses the price from the table when there is one", async () => {
    const { store, rows } = fakeStore({ readPricing: async () => ({ inputUsdPerMtok: 1, outputUsdPerMtok: 2 }) });
    await trackedChatCompletion({ ...PARAMS, model: "other-model" }, {
      store,
      create: async () => reply({ usage: { prompt_tokens: 1_000_000, completion_tokens: 1_000_000 } }),
    });
    assert.equal(rows[0].estimatedCostUsd, 3);
  });

  it("records a failed call as an error without text, and still throws it", async () => {
    const { store, rows } = fakeStore();
    const failure = Object.assign(new Error("boom SECRET RESUME TEXT"), { status: 429 });
    await assert.rejects(trackedChatCompletion(PARAMS, { store, create: async () => Promise.reject(failure) }), failure);
    assert.equal(rows[0].status, "error");
    assert.equal(rows[0].errorCode, "rate_limited");
    assert.ok(!JSON.stringify(rows).includes("SECRET"));
  });

  it("does not fail the request when recording fails", async () => {
    const { store } = fakeStore({ insertUsage: async () => Promise.reject(new Error("db down")) });
    const originalError = console.error;
    console.error = () => undefined;
    try {
      const result = await trackedChatCompletion(PARAMS, { store, create: async () => reply() });
      assert.equal(result.choices[0].message.content, "hi");
    } finally {
      console.error = originalError;
    }
  });

  it("does not fail the request when the price lookup fails", async () => {
    const { store, rows } = fakeStore({ readPricing: async () => Promise.reject(new Error("x")) });
    await trackedChatCompletion(PARAMS, { store, create: async () => reply({ usage: { prompt_tokens: 10, completion_tokens: 10 } }) });
    assert.equal(rows.length, 1);
  });
});
