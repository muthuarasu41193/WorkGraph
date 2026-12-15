import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { hideAdminFromSignedOut } from "../edge";
import { parsePaymentQuery } from "../read-billing";

describe("parsePaymentQuery", () => {
  it("accepts a known status and a page", () => {
    assert.deepEqual(parsePaymentQuery({ status: "refunded", page: "3" }), { status: "refunded", page: 3 });
  });

  it("falls back to defaults for bad values instead of erroring", () => {
    assert.deepEqual(parsePaymentQuery({ status: "drop table", page: "-5" }), { status: undefined, page: 1 });
    assert.deepEqual(parsePaymentQuery({ page: "abc" }), { status: undefined, page: 1 });
  });

  it("caps the page number", () => {
    assert.equal(parsePaymentQuery({ page: "100000" }).page, 1);
    assert.equal(parsePaymentQuery({ page: "1000" }).page, 1000);
  });

  it("uses the first value when a parameter is repeated", () => {
    assert.equal(parsePaymentQuery({ status: ["failed", "paid"] }).status, "failed");
  });
});

describe("billing admin pages are read-only and hidden from signed-out visitors", () => {
  it("signed-out requests get the true 404 rewrite", () => {
    assert.equal(hideAdminFromSignedOut("/admin/payments", false), true);
    assert.equal(hideAdminFromSignedOut("/admin/subscriptions", false), true);
    assert.equal(hideAdminFromSignedOut("/admin/payments", true), false);
  });

  it("the loader and pages never write", () => {
    for (const file of ["lib/admin/read-billing.ts", "app/admin/payments/page.tsx", "app/admin/subscriptions/page.tsx"]) {
      const source = readFileSync(file, "utf8");
      assert.doesNotMatch(source, /\.(insert|update|delete|upsert)\(/, file);
      assert.doesNotMatch(source, /method="post"/i, file);
    }
  });

  it("the payments loader pages with a fixed size and never builds a row", () => {
    const source = readFileSync("lib/admin/read-billing.ts", "utf8");
    assert.match(source, /PAYMENTS_PAGE_SIZE = 25/);
    assert.match(source, /\.range\(from, from \+ PAYMENTS_PAGE_SIZE - 1\)/);
    assert.match(source, /limit\(SUBSCRIPTION_SECTION_CAP\)/);
  });

  it("the nav lists both pages", () => {
    const layout = readFileSync("app/admin/layout.tsx", "utf8");
    assert.match(layout, /\/admin\/payments/);
    assert.match(layout, /\/admin\/subscriptions/);
  });
});
