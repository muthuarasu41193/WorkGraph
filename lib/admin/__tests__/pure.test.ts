import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { csvCell, toCsv } from "../csv.ts";
import { hideAdminFromSignedOut } from "../edge.ts";
import { can, canActOnTarget } from "../permissions.ts";
import { derivePlanState } from "../plan-state.ts";
import { parseUserListQuery, sanitizeSearchTerm } from "../schemas.ts";

const NOW = new Date("2026-12-15T00:00:00Z");

describe("csv", () => {
  it("prefixes formula characters with a quote", () => {
    for (const bad of ["=1+1", "+1", "-1", "@SUM(A1)", "\tx", "\rx"]) {
      assert.ok(csvCell(bad).replace(/^"/, "").startsWith("'"), bad);
    }
  });
  it("quotes commas, quotes and newlines and keeps plain text", () => {
    assert.equal(csvCell('a,"b"'), '"a,""b"""');
    assert.equal(csvCell("line\nbreak"), '"line\nbreak"');
    assert.equal(csvCell("plain"), "plain");
    assert.equal(csvCell(null), "");
  });
  it("builds rows with a header", () => {
    assert.equal(toCsv(["a", "b"], [[1, "=x"]]), "a,b\r\n1,'=x\r\n");
  });
});

describe("permissions", () => {
  it("matrix", () => {
    assert.equal(can("support", "write"), false);
    assert.equal(can("support", "export"), false);
    assert.equal(can("support", "read"), true);
    assert.equal(can("admin", "write"), true);
    assert.equal(can("admin", "manage_staff"), false);
    assert.equal(can("founder", "manage_staff"), true);
    assert.equal(can(null, "read"), false);
  });
  it("target rules", () => {
    assert.equal(canActOnTarget({ id: "a", role: "admin" }, { id: "a", role: "admin" }).ok, false);
    assert.equal(canActOnTarget({ id: "a", role: "founder" }, { id: "b", role: "founder" }).ok, false);
    assert.equal(canActOnTarget({ id: "a", role: "admin" }, { id: "b", role: "support" }).ok, false);
    assert.equal(canActOnTarget({ id: "a", role: "founder" }, { id: "b", role: "support" }).ok, true);
    assert.equal(canActOnTarget({ id: "a", role: "admin" }, { id: "b", role: null }).ok, true);
  });
});

describe("plan state", () => {
  const base = { hasComplimentary: false, now: NOW };
  it("classifies", () => {
    assert.equal(derivePlanState({ ...base, tier: "premium", expiresAt: "2027-01-01T00:00:00Z" }), "paid");
    assert.equal(derivePlanState({ ...base, tier: "premium", expiresAt: null }), "paid");
    assert.equal(derivePlanState({ ...base, tier: "premium", expiresAt: "2026-01-01T00:00:00Z" }), "expired");
    assert.equal(derivePlanState({ ...base, tier: "free", expiresAt: null }), "free");
    assert.equal(derivePlanState({ ...base, tier: "free", expiresAt: null, hasComplimentary: true }), "complimentary");
    assert.equal(derivePlanState({ ...base, tier: "premium", expiresAt: "2026-01-01T00:00:00Z", hasComplimentary: true }), "complimentary");
    assert.equal(derivePlanState({ ...base, tier: "premium", expiresAt: "2027-01-01T00:00:00Z", hasComplimentary: true }), "paid");
  });
});

describe("edge gate", () => {
  it("hides admin pages from signed-out visitors only", () => {
    assert.equal(hideAdminFromSignedOut("/admin", false), true);
    assert.equal(hideAdminFromSignedOut("/admin/users", false), true);
    assert.equal(hideAdminFromSignedOut("/admin/users", true), false);
    assert.equal(hideAdminFromSignedOut("/administrator", false), false);
    assert.equal(hideAdminFromSignedOut("/jobs", false), false);
  });
});

describe("list query", () => {
  it("falls back to defaults on bad input and caps the page", () => {
    const q = parseUserListQuery({ sort: "hack", page: "-4", plan: "free", q: ["a", "b"] });
    assert.equal(q.sort, "newest");
    assert.equal(q.page, 1);
    assert.equal(q.plan, "free");
    assert.equal(q.q, "a");
    assert.equal(parseUserListQuery({ page: "99999" }).page, 1);
  });
  it("strips filter syntax from search terms", () => {
    assert.equal(sanitizeSearchTerm("a,b)(or=x%"), "abor=x".replace("=", ""));
    assert.ok(!/[,()%*]/.test(sanitizeSearchTerm("x),email.eq.(y%*")));
    assert.equal(sanitizeSearchTerm("a_b@x.com"), "a\\_b@x.com");
  });
});
