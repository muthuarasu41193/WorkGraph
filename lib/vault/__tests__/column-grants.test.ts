import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

const root = join(import.meta.dirname, "../../..");
const migration = join(root, "supabase/migrations/20261228120000_vault_protect_columns.sql");

/** Columns only the server or a database trigger may set. */
const PROTECTED = ["removed_at", "view_count", "sales_count", "avg_rating", "created_at", "updated_at"];

function granted(action: "insert" | "update"): string[] {
  const sql = readFileSync(migration, "utf8");
  const match = sql.match(new RegExp(`grant ${action} \\(([^)]*)\\)\\s+on public\\.vault_experiences to authenticated`));
  assert.ok(match, `no column grant for ${action}`);
  return match[1].split(",").map((name) => name.trim());
}

describe("vault_experiences column protection", () => {
  it("takes away whole-row writes before granting columns", () => {
    assert.ok(existsSync(migration));
    assert.match(
      readFileSync(migration, "utf8"),
      /revoke insert, update on public\.vault_experiences from public, anon, authenticated;/,
    );
  });

  it("never lets a seller write takedowns, counts or ratings", () => {
    for (const column of PROTECTED) {
      assert.ok(!granted("insert").includes(column), `insert ${column}`);
      assert.ok(!granted("update").includes(column), `update ${column}`);
    }
    assert.ok(!granted("update").includes("seller_id"));
  });

  it("still grants every column the app writes as the seller", () => {
    const server = readFileSync(join(root, "lib/vault-server.ts"), "utf8");
    const insert = server.match(/\.insert\(\{\s*seller_id: user\.id,([\s\S]*?)\}\)/);
    assert.ok(insert);
    const inserted = ["seller_id", ...[...insert[1].matchAll(/^\s*([a-z_]+):/gm)].map((m) => m[1])];
    const patched = [...server.matchAll(/patch\.([a-z_]+) =/g)]
      .map((m) => m[1])
      .filter((name) => !name.startsWith("hidden"));
    for (const column of inserted) assert.ok(granted("insert").includes(column), `insert ${column}`);
    for (const column of patched) assert.ok(granted("update").includes(column), `update ${column}`);
    assert.ok(granted("update").includes("content_confirmed_at"));
  });

  it("counts views on the server, not with the viewer's own rights", () => {
    const server = readFileSync(join(root, "lib/vault-server.ts"), "utf8");
    const body = server.match(/export async function incrementViewCount[\s\S]*?\n}/);
    assert.ok(body);
    assert.match(body[0], /createSupabaseAdminClient\(\)/);
  });
});
