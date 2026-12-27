import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { BillingError } from "../../billing/errors";
import { resolveVaultOrderAmount } from "../../billing/vault-order";
import { closedByRemoval } from "../listing";

const SELLER = "22222222-2222-4222-8222-222222222222";
const BUYER = "11111111-1111-4111-8111-111111111111";
const removed = { seller_id: SELLER, removed_at: "2026-12-01T00:00:00Z" };

describe("a removed guide", () => {
  it("cannot be ordered", () => {
    assert.throws(
      () =>
        resolveVaultOrderAmount({
          buyerId: BUYER,
          listing: { id: "g", sellerId: SELLER, status: "published", priceInr: 499, removedAt: removed.removed_at },
          purchase: null,
        }),
      (error: unknown) => error instanceof BillingError && error.code === "vault_not_found",
    );
  });

  it("is closed to strangers and unpaid buyers", () => {
    for (const status of [null, "pending", "failed"]) {
      assert.equal(closedByRemoval(removed, BUYER, status), true);
    }
    assert.equal(closedByRemoval(removed, null, null), true);
  });

  it("stays open to its seller and to someone who paid", () => {
    assert.equal(closedByRemoval(removed, SELLER, null), false);
    assert.equal(closedByRemoval(removed, BUYER, "verified"), false);
  });

  it("leaves other guides alone", () => {
    assert.equal(closedByRemoval({ seller_id: SELLER, removed_at: null }, null, null), false);
  });

  it("is read from the database for orders", () => {
    const store = readFileSync("lib/billing/vault-store.ts", "utf8");
    assert.match(store, /\.select\("[^"]*seller_id[^"]*removed_at[^"]*"\)/);
  });
});
