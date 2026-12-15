import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { computeCostUsd, estimateTokens, pricingFor, UNKNOWN_MODEL_PRICING } from "../pricing.ts";
import { measureUsage, reportedUsage } from "../usage.ts";

const PRICE = { inputUsdPerMtok: 0.15, outputUsdPerMtok: 0.6 };

describe("cost maths", () => {
  it("prices 3000 tokens in and 2000 out at about a sixth of a cent", () => {
    assert.equal(computeCostUsd({ inputTokens: 3000, outputTokens: 2000 }, PRICE), 0.00165);
  });
  it("is zero for no tokens and never negative or NaN", () => {
    assert.equal(computeCostUsd({ inputTokens: 0, outputTokens: 0 }, PRICE), 0);
    assert.equal(computeCostUsd({ inputTokens: -5, outputTokens: 0 }, PRICE), 0);
    assert.equal(computeCostUsd({ inputTokens: Number.NaN, outputTokens: 0 }, PRICE), 0);
  });
  it("uses the table price, then the built-in one, then a cautious unknown price", () => {
    assert.deepEqual(pricingFor("m", { m: PRICE }), PRICE);
    assert.equal(pricingFor("openai/gpt-oss-120b").inputUsdPerMtok, 0.15);
    assert.deepEqual(pricingFor("brand-new-model"), UNKNOWN_MODEL_PRICING);
  });
  it("estimates about four characters a token", () => {
    assert.equal(estimateTokens("abcdefgh"), 2);
    assert.equal(estimateTokens(""), 0);
  });
});

describe("usage measurement", () => {
  const messages = [{ content: "a".repeat(400) }, { content: "b".repeat(40) }];
  it("takes provider-reported tokens when present", () => {
    const response = { usage: { prompt_tokens: 120, completion_tokens: 30 }, choices: [] };
    assert.deepEqual(reportedUsage(response), { inputTokens: 120, outputTokens: 30 });
    assert.deepEqual(measureUsage(response, messages), { inputTokens: 120, outputTokens: 30, isEstimate: false });
  });
  it("flags an estimate when the provider reports nothing", () => {
    const response = { choices: [{ message: { content: "c".repeat(80) } }] };
    assert.deepEqual(measureUsage(response, messages), { inputTokens: 110, outputTokens: 20, isEstimate: true });
  });
  it("ignores malformed usage", () => {
    assert.equal(reportedUsage({ usage: { prompt_tokens: "x", completion_tokens: -1 } }), null);
    assert.equal(reportedUsage(null), null);
  });
});
