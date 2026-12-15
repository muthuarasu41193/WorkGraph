import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { handleUserExport, EXPORT_HEADER } from "../export.ts";
import type { UserListItem } from "../read-users.ts";
import { fakeStore, freshState, ok } from "./helpers/fake-store.ts";

const item = (over: Partial<UserListItem>): UserListItem => ({
  id: "11111111-1111-4111-8111-111111111111", email: "a@x.test", fullName: "Ann", createdAt: "2026-12-01T10:00:00Z",
  planState: "free", expiresAt: null, role: null, suspended: false, ...over,
});

function deps(items: UserListItem[]) {
  const state = freshState();
  return { state, deps: { store: fakeStore(state), list: async () => ok({ items, truncated: false }) } };
}

describe("user export", () => {
  it("support cannot export and nothing is audited", async () => {
    const { state, deps: d } = deps([item({})]);
    const result = await handleUserExport(d, { id: "s", role: "support" }, {});
    assert.equal(result.ok, false);
    assert.equal(state.audit.length, 0);
  });

  it("admin gets metadata-only columns, audited", async () => {
    const { state, deps: d } = deps([item({ suspended: true, planState: "paid" })]);
    const result = await handleUserExport(d, { id: "a", role: "admin" }, { plan: "paid" });
    assert.ok(result.ok);
    if (!result.ok) return;
    assert.equal(result.csv.split("\r\n")[0], EXPORT_HEADER.join(","));
    assert.match(result.csv, /a@x\.test,Ann,2026-12-01,paid,suspended/);
    assert.equal(state.audit[0].action, "users.export");
  });

  it("neutralises formula injection in names and emails", async () => {
    const { deps: d } = deps([item({ fullName: "=HYPERLINK(\"http://evil\")", email: "+1@x.test" })]);
    const result = await handleUserExport(d, { id: "a", role: "founder" }, {});
    assert.ok(result.ok);
    if (!result.ok) return;
    assert.doesNotMatch(result.csv, /(^|,)=/m);
    assert.match(result.csv, /'\+1@x\.test/);
    assert.match(result.csv, /"'=HYPERLINK/);
  });

  it("refuses when the audit table is missing", async () => {
    const { state, deps: d } = deps([item({})]);
    state.missing.add("audit");
    const result = await handleUserExport(d, { id: "a", role: "admin" }, {});
    assert.equal(!result.ok && result.code, "setup_required");
  });
});
