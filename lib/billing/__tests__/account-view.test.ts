import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import type { AccessGrant } from "../../access/types";
import { describePlanStatus, describeUsage, statusHeadline, toPaymentRow } from "../account-view";

const NOW = new Date("2026-03-01T00:00:00.000Z");
const FUTURE = new Date("2026-04-01T00:00:00.000Z");
const PAST = new Date("2026-02-01T00:00:00.000Z");
const planGrant = (over: Partial<AccessGrant> = {}): AccessGrant => ({
  kind: "allow",
  scopeType: "plan",
  scopeKey: "premium",
  expiresAt: FUTURE,
  revokedAt: null,
  ...over,
});
const free = { tier: "free", isActive: false };

describe("describePlanStatus", () => {
  it("labels the founder as founder access, never as a paid Pass", () => {
    const status = describePlanStatus({ founder: true, subscription: free, grants: [], now: NOW });
    assert.equal(status.kind, "founder");
    assert.match(statusHeadline(status), /not a paid Pass/);
  });

  it("labels a paid Pass with its expiry", () => {
    const status = describePlanStatus({ founder: false, subscription: { tier: "premium", isActive: true, expiresAt: FUTURE }, grants: [], now: NOW });
    assert.equal(status.kind, "paid");
    assert.match(statusHeadline(status), /WorkGraph Pass active until/);
  });

  it("labels complimentary access honestly and says it was not paid for", () => {
    const status = describePlanStatus({ founder: false, subscription: free, grants: [planGrant()], now: NOW });
    assert.equal(status.kind, "complimentary");
    assert.match(statusHeadline(status), /did not pay/);
  });

  it("ignores revoked, expired, blocking and feature grants", () => {
    const grants = [
      planGrant({ revokedAt: PAST }),
      planGrant({ expiresAt: PAST }),
      planGrant({ kind: "deny" }),
      planGrant({ scopeType: "feature", scopeKey: "cover_letter" }),
    ];
    assert.equal(describePlanStatus({ founder: false, subscription: free, grants, now: NOW }).kind, "free");
  });

  it("shows an ended Pass as expired and a paid Pass wins over a grant", () => {
    assert.equal(describePlanStatus({ founder: false, subscription: { tier: "premium", isActive: false, expiresAt: PAST }, grants: [], now: NOW }).kind, "expired");
    const both = describePlanStatus({ founder: false, subscription: { tier: "premium", isActive: true, expiresAt: FUTURE }, grants: [planGrant()], now: NOW });
    assert.equal(both.kind === "paid" && both.alsoComplimentary, true);
  });
});

describe("payment rows and usage", () => {
  const base = { id: "p1", planId: "pass_30", amountPaise: 37900, createdAt: "2026-02-10T08:00:00.000Z", refundAmountPaise: null };

  it("labels statuses and refunds", () => {
    assert.equal(toPaymentRow({ ...base, status: "paid" }, "Pass").statusLabel, "Paid");
    assert.equal(toPaymentRow({ ...base, status: "created" }, null).statusLabel, "Not completed");
    assert.equal(toPaymentRow({ ...base, status: "failed" }, null).statusLabel, "Failed");
    const full = toPaymentRow({ ...base, status: "refunded", refundAmountPaise: 37900 }, null);
    assert.equal(full.statusLabel, "Refunded");
    assert.match(full.refundNote ?? "", /refunded/);
    assert.equal(toPaymentRow({ ...base, status: "paid", refundAmountPaise: 1000 }, null).statusLabel, "Partly refunded");
  });

  it("describes vault payments and usage limits", () => {
    assert.equal(toPaymentRow({ ...base, planId: "vault:abc", status: "paid" }, null).what, "Interview Vault guide");
    assert.equal(describeUsage("cover_letter", 2, 3).usage, "2 of 3 used this month");
    assert.match(describeUsage("tailoring", 5, -1).usage, /no limit/);
    assert.match(describeUsage("ats_score", 0, 0).usage, /Not included/);
  });
});

describe("account page source", () => {
  const page = readFileSync("app/(app)/account/subscription/page.tsx", "utf8");

  it("takes the user only from the session and sends signed-out visitors to login", () => {
    assert.match(page, /getSessionUser\(\)/);
    assert.match(page, /redirect\("\/login\?next=\/account\/subscription"\)/);
    assert.match(page, /loadAccountView\(user\.id\)/);
    assert.doesNotMatch(page, /searchParams|params\b|headers\(\)|cookies\(\)/);
  });

  it("the loader reads payments by the id it is given and takes nothing from a request", () => {
    const loader = readFileSync("lib/billing/account-load.ts", "utf8");
    assert.match(loader, /\.eq\("user_id", userId\)/);
    assert.doesNotMatch(loader, /Request|searchParams/);
  });

  it("/billing redirects to the account page", () => {
    assert.match(readFileSync("app/billing/page.tsx", "utf8"), /redirect\("\/account\/subscription"\)/);
  });
});
