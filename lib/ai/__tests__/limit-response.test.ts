import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { clearRateLimitBuckets } from "../../hidden-opportunities/rate-limit.ts";
import { aiBurstGuard, aiLimitResponse } from "../limit-response.ts";
import type { Entitlement } from "../../subscription/entitlements.ts";

const limited: Entitlement = {
  allowed: false, used: 20, limit: 20, resetsAt: "2027-01-01T00:00:00.000Z", tier: "free", reason: "limit_reached",
};

describe("aiLimitResponse", () => {
  it("returns the 402 limit_reached shape with /pricing and a readable message", async () => {
    const response = aiLimitResponse(limited);
    assert.equal(response.status, 402);
    const body = await response.json();
    assert.equal(body.error, "limit_reached");
    assert.equal(body.upgradeUrl, "/pricing");
    assert.equal(body.limit, 20);
    assert.equal(body.used, 20);
    assert.equal(body.resetsAt, "2027-01-01T00:00:00.000Z");
    assert.match(body.message, /1 January 2027/);
  });

  it("adds ok:false for routes that use that style", async () => {
    assert.equal((await aiLimitResponse(limited, "ok").json()).ok, false);
  });

  it("is a 503 with no internals when the check itself failed", async () => {
    const response = aiLimitResponse({ ...limited, reason: "unavailable" });
    assert.equal(response.status, 503);
    assert.deepEqual(Object.keys(await response.json()), ["error"]);
  });
});

describe("aiBurstGuard", () => {
  it("allows ten calls a minute per user and feature, then answers 429", () => {
    clearRateLimitBuckets();
    for (let i = 0; i < 10; i += 1) assert.equal(aiBurstGuard("u1", "ats_score"), null);
    const blocked = aiBurstGuard("u1", "ats_score");
    assert.equal(blocked?.status, 429);
    assert.ok(Number(blocked?.headers.get("Retry-After")) >= 1);
    assert.equal(aiBurstGuard("u2", "ats_score"), null);
    assert.equal(aiBurstGuard("u1", "resume_parse"), null);
    clearRateLimitBuckets();
  });
});
