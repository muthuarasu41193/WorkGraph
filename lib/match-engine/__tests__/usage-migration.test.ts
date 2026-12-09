import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { stripSqlComments } from "../../account/migration-owners.ts";
import { PAID_FEATURES } from "../../subscription/features.ts";

const migrations = join(dirname(fileURLToPath(import.meta.url)), "../../../supabase/migrations");

function usageSql(): string {
  const files = readdirSync(migrations).filter((name) => /_resume_report_usage\.sql$/.test(name));
  assert.equal(files.length, 1, "exactly one resume_report_usage migration");
  return stripSqlComments(readFileSync(join(migrations, files[0]), "utf8")).replace(/\s+/g, " ").toLowerCase();
}

describe("resume_report usage migration", () => {
  it("re-creates the feature check with every paid feature, including resume_report", () => {
    const sql = usageSql();
    assert.match(sql, /alter table public\.feature_usage drop constraint if exists feature_usage_feature_check/);
    const listed = sql.match(/check \(feature in \(([^)]*)\)\)/)?.[1] ?? "";
    const names = [...listed.matchAll(/'([a-z_]+)'/g)].map((match) => match[1]).sort();
    assert.deepEqual(names, [...PAID_FEATURES].sort());
    assert.ok(names.includes("resume_report"));
  });

  it("leaves the original migration alone", () => {
    const original = readFileSync(join(migrations, "20261024183000_subscription_guard_and_usage.sql"), "utf8");
    assert.equal(original.includes("resume_report"), false);
  });
});
