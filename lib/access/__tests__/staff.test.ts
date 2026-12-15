import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { authorizeStaff } from "../require-staff.ts";
import { getStaffRole, resolveStaffRole, roleAtLeast } from "../staff.ts";
import { ERROR, fakeDb, ok } from "./helpers/fake-db.ts";

const USER = "11111111-1111-4111-8111-111111111111";
const LISTED = (email: string | null | undefined) => email === "boss@example.test";
const CONFIGURED = () => true;
const confirmed = ok({ email: "boss@example.test", emailConfirmed: true });

const bridgeDeps = { isAdminEmail: LISTED, adminListConfigured: CONFIGURED };

describe("resolveStaffRole", () => {
  it("returns the stored role", async () => {
    const r = await resolveStaffRole(USER, { db: fakeDb({ role: ok("support") }), ...bridgeDeps });
    assert.deepEqual(r, { status: "ok", role: "support", source: "table" });
  });

  it("denies when the role table cannot be read, even for a listed email", async () => {
    const r = await resolveStaffRole(USER, { db: fakeDb({ role: ERROR, identity: confirmed }), ...bridgeDeps });
    assert.deepEqual(r, { status: "unreadable" });
    assert.equal(await getStaffRole(USER, { db: fakeDb({ role: ERROR, identity: confirmed }), ...bridgeDeps }), null);
  });

  it("bridge: table missing and a confirmed ADMIN_EMAILS email is the founder", async () => {
    const r = await resolveStaffRole(USER, { db: fakeDb({ identity: confirmed }), ...bridgeDeps });
    assert.deepEqual(r, { status: "ok", role: "founder", source: "bridge" });
  });

  it("bridge: table exists with no founder row still counts the listed email", async () => {
    const db = fakeDb({ role: ok(null), founders: ok(0), identity: confirmed });
    assert.equal(await getStaffRole(USER, { db, ...bridgeDeps }), "founder");
  });

  it("bridge switches off once any founder row exists", async () => {
    const db = fakeDb({ role: ok(null), founders: ok(1), identity: confirmed });
    assert.equal(await getStaffRole(USER, { db, ...bridgeDeps }), null);
  });

  it("bridge needs a confirmed email, a listed email and a configured list", async () => {
    const unconfirmed = ok({ email: "boss@example.test", emailConfirmed: false });
    assert.equal(await getStaffRole(USER, { db: fakeDb({ identity: unconfirmed }), ...bridgeDeps }), null);
    const other = ok({ email: "other@example.test", emailConfirmed: true });
    assert.equal(await getStaffRole(USER, { db: fakeDb({ identity: other }), ...bridgeDeps }), null);
    const db = fakeDb({ identity: confirmed });
    assert.equal(await getStaffRole(USER, { db, ...bridgeDeps, adminListConfigured: () => false }), null);
  });

  it("denies when the founder count or identity cannot be read", async () => {
    const a = await resolveStaffRole(USER, { db: fakeDb({ role: ok(null), founders: ERROR }), ...bridgeDeps });
    assert.deepEqual(a, { status: "unreadable" });
    const b = await resolveStaffRole(USER, { db: fakeDb({ identity: ERROR }), ...bridgeDeps });
    assert.deepEqual(b, { status: "unreadable" });
  });

  it("returns no role for an invalid id without reading anything", async () => {
    const r = await resolveStaffRole("not-a-uuid", { db: fakeDb({ role: ok("founder") }), ...bridgeDeps });
    assert.deepEqual(r, { status: "ok", role: null, source: "none" });
  });
});

describe("roleAtLeast", () => {
  it("orders founder over admin over support", () => {
    assert.equal(roleAtLeast("founder", "admin"), true);
    assert.equal(roleAtLeast("admin", "admin"), true);
    assert.equal(roleAtLeast("support", "admin"), false);
    assert.equal(roleAtLeast(null, "support"), false);
  });
});

describe("authorizeStaff (route protection)", () => {
  const user = { id: USER, email: "boss@example.test", provider: "supabase" as const };

  it("gives non-staff a 404, signed in or not", async () => {
    const db = fakeDb({ role: ok(null), founders: ok(1) });
    assert.deepEqual(await authorizeStaff("admin", { db, getUser: async () => user }), { ok: false, status: 404 });
    assert.deepEqual(await authorizeStaff("admin", { db, getUser: async () => null }), { ok: false, status: 404 });
  });

  it("lets an admin in at admin level but not a support user", async () => {
    const asAdmin = await authorizeStaff("admin", { db: fakeDb({ role: ok("admin") }), getUser: async () => user });
    assert.equal(asAdmin.ok, true);
    const asSupport = await authorizeStaff("admin", { db: fakeDb({ role: ok("support") }), getUser: async () => user });
    assert.equal(asSupport.ok, false);
  });

  it("denies the founder when roles cannot be read", async () => {
    const result = await authorizeStaff("support", { db: fakeDb({ role: ERROR }), getUser: async () => user });
    assert.equal(result.ok, false);
  });

  it("lets the bridge founder in while the table is missing", async () => {
    const result = await authorizeStaff("admin", { db: fakeDb({ identity: confirmed }), ...bridgeDeps, getUser: async () => user });
    assert.equal(result.ok && result.role, "founder");
  });
});
