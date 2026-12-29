import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

import { adminDb, failureAs, readRepoFile } from "../../admin/__tests__/helpers/db.ts";
import { isBot, visitPath } from "../path.ts";

const MIGRATION = "supabase/migrations/20270104120000_site_visits.sql";

describe("visitPath", () => {
  it("keeps known pages and drops query strings", () => {
    assert.equal(visitPath("/"), "/");
    assert.equal(visitPath("/jobs?q=nurse"), "/jobs");
    assert.equal(visitPath("/interview-vault/"), "/interview-vault");
  });

  it("names every fixed page under app/, so none is lumped into /other", () => {
    const pages = readdirSync(path.join(process.cwd(), "app"), { recursive: true, encoding: "utf8" })
      .map((file) => file.replace(/\\/g, "/"))
      .filter((file) => /(^|\/)page\.tsx$/.test(file))
      .map((file) => "/" + file.split("/").slice(0, -1).filter((part) => !part.startsWith("(")).join("/"))
      .filter((route) => !route.includes("[") && !/^\/(admin|dev)(\/|$)/.test(route));
    for (const route of pages) assert.equal(visitPath(route), route, route);
  });

  it("never keeps ids or other free text", () => {
    assert.equal(visitPath("/jobs/3f2b8c1a-1111-2222-3333-444455556666"), "/jobs/:id");
    assert.equal(visitPath("/r/SOMECODE"), "/r/:id");
    assert.equal(visitPath("/interview-vault/acme-nurse-x1"), "/interview-vault/:id");
    assert.equal(visitPath("/interview-vault/questions"), "/interview-vault/questions");
  });

  it("puts unknown pages in one bucket so the table stays small", () => {
    assert.equal(visitPath("/wp-admin/setup.php"), "/other");
  });

  it("does not count staff pages, the API or anything that is not a path", () => {
    for (const bad of ["/admin", "/admin/users", "/api/visit", "/_next/x", "https://x.test/", "", "jobs"]) {
      assert.equal(visitPath(bad), null, bad);
    }
  });

  it("spots crawlers", () => {
    assert.equal(isBot("Mozilla/5.0 (compatible; Googlebot/2.1)"), true);
    assert.equal(isBot(null), true);
    assert.equal(isBot("Mozilla/5.0 (Windows NT 10.0) Chrome/130 Safari/537.36"), false);
  });
});

describe("site_visits migration", () => {
  it("adds up views and visits for a day and page, and runs twice", async () => {
    const db = await adminDb();
    await db.exec(readRepoFile(MIGRATION));
    await db.exec(readRepoFile(MIGRATION));
    await db.query("select public.record_visit('/jobs', true)");
    await db.query("select public.record_visit('/jobs', false)");
    const { rows } = await db.query<{ views: number; visits: number }>("select views, visits from public.site_visits");
    assert.deepEqual(rows.map((r) => [Number(r.views), Number(r.visits)]), [[2, 1]]);
  });

  it("is closed to the public roles", async () => {
    const db = await adminDb();
    await db.exec(readRepoFile(MIGRATION));
    for (const role of ["anon", "authenticated"] as const) {
      assert.match(await failureAs(db, role, "select public.record_visit('/jobs', true)"), /permission denied/i);
      assert.match(await failureAs(db, role, "select * from public.site_visits"), /permission denied/i);
    }
  });

  it("the run-now copy matches the migration", () => {
    assert.equal(readRepoFile("supabase/site-visits-run-now.sql"), readRepoFile(MIGRATION));
  });
});
