import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { adminDb, failureAs, readRepoFile } from "../../admin/__tests__/helpers/db.ts";
import { referrerHost, visitSource } from "../source.ts";

const MIGRATION = "supabase/migrations/20270105120000_site_visit_sources.sql";

describe("visitSource", () => {
  it("names the sites and apps people usually come from", () => {
    for (const [host, name] of [
      ["www.linkedin.com", "LinkedIn"], ["lnkd.in", "LinkedIn"], ["com.linkedin.android", "LinkedIn"],
      ["www.google.co.in", "Google"], ["l.instagram.com", "Instagram"], ["lm.facebook.com", "Facebook"],
      ["t.co", "X"], ["web.whatsapp.com", "WhatsApp"], ["t.me", "Telegram"], ["old.reddit.com", "Reddit"],
      ["youtu.be", "YouTube"], ["www.bing.com", "Bing"],
      ["mobile.twitter.com", "X"], ["com.twitter.android", "X"],
    ]) assert.equal(visitSource(host, ""), name, host);
  });

  it("lets a tag on the link win over the referring site", () => {
    assert.equal(visitSource("www.google.com", "WhatsApp"), "WhatsApp");
    assert.equal(visitSource("", "college-group_2"), "college-group_2");
  });

  it("accepts a site name as a tag, but never a number or an id", () => {
    assert.equal(visitSource("", "chatgpt.com"), "chatgpt.com");
    assert.equal(visitSource("", "linkedin.com"), "LinkedIn");
    assert.equal(visitSource("", "9876543210"), "Direct");
    assert.equal(visitSource("www.google.com", "3f2b8c1a-1111-2222-3333-444455556666"), "Google");
  });

  it("calls a visit with neither Direct, and keeps other sites by host name only", () => {
    assert.equal(visitSource("", ""), "Direct");
    assert.equal(visitSource("www.example.org", ""), "example.org");
    assert.equal(visitSource("x.example", ""), "x.example");
  });

  it("never keeps free text", () => {
    assert.equal(visitSource("", "someone@example.com"), "Direct");
    assert.equal(visitSource("bad host/../", ""), "Direct");
    assert.equal(visitSource({}, 7), "Direct");
  });

  it("does not count the way back from sign-in or payment as a source", () => {
    for (const host of ["accounts.google.com", "abc.supabase.co", "api.razorpay.com"]) {
      assert.equal(visitSource(host, ""), null, host);
    }
  });

  it("reads only the host of a referrer", () => {
    assert.equal(referrerHost("https://www.linkedin.com/feed/?id=1"), "www.linkedin.com");
    assert.equal(referrerHost(""), "");
    assert.equal(referrerHost("not a url"), "");
  });
});

describe("site_visit_sources migration", () => {
  it("adds up visits by source, and runs twice", async () => {
    const db = await adminDb();
    await db.exec(readRepoFile(MIGRATION));
    await db.exec(readRepoFile(MIGRATION));
    await db.query("select public.record_visit_source('LinkedIn')");
    await db.query("select public.record_visit_source('LinkedIn')");
    const { rows } = await db.query<{ source: string; visits: number }>("select source, visits from public.site_visit_sources");
    assert.deepEqual(rows.map((r) => [r.source, Number(r.visits)]), [["LinkedIn", 2]]);
  });

  it("puts new names under Other once a day has 200, so the table stays small", async () => {
    const db = await adminDb();
    await db.exec(readRepoFile(MIGRATION));
    await db.query("select public.record_visit_source('s' || n) from generate_series(1, 205) as n");
    await db.query("select public.record_visit_source('s1')");
    const { rows } = await db.query<{ source: string; visits: number }>(
      "select source, visits from public.site_visit_sources where source in ('Other', 's1') order by source",
    );
    assert.deepEqual(rows.map((r) => [r.source, Number(r.visits)]), [["Other", 5], ["s1", 2]]);
  });

  it("still counts the well-known names after made-up ones have filled the day", async () => {
    const db = await adminDb();
    await db.exec(readRepoFile(MIGRATION));
    await db.query("select public.record_visit_source('s' || n) from generate_series(1, 200) as n");
    await db.query("select public.record_visit_source('LinkedIn')");
    await db.query("select public.record_visit_source('Direct')");
    const { rows } = await db.query<{ source: string }>(
      "select source from public.site_visit_sources where source in ('LinkedIn', 'Direct', 'Other') order by source",
    );
    assert.deepEqual(rows.map((r) => r.source), ["Direct", "LinkedIn"]);
  });

  it("is closed to the public roles", async () => {
    const db = await adminDb();
    await db.exec(readRepoFile(MIGRATION));
    for (const role of ["anon", "authenticated"] as const) {
      assert.match(await failureAs(db, role, "select public.record_visit_source('x')"), /permission denied/i);
      assert.match(await failureAs(db, role, "select * from public.site_visit_sources"), /permission denied/i);
    }
  });

  it("the run-now copy matches the migration", () => {
    assert.equal(readRepoFile("supabase/site-visit-sources-run-now.sql"), readRepoFile(MIGRATION));
  });
});
