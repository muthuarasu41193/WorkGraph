import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { describe, it } from "node:test";

import { VAULT_LIST_SELECT } from "../../vault.ts";
import { attachGuideBodies, VAULT_BODY_COLUMNS, VAULT_FACT_COLUMNS, VAULT_ROW_SELECT, VAULT_SERVER_COLUMNS, VAULT_STUDIO_COLUMNS } from "../guide-body.ts";

const MIGRATIONS = new URL("../../../supabase/migrations/", import.meta.url);
const sql = readdirSync(MIGRATIONS)
  .filter((file) => file.endsWith(".sql"))
  .map((file) => readFileSync(new URL(file, MIGRATIONS), "utf8"))
  .join("\n");

function fakeDb(bodies: Record<string, unknown>[], error: { message: string } | null = null) {
  const asked: string[][] = [];
  const db = {
    from: () => ({
      select: () => ({
        in: async (_column: string, ids: string[]) => {
          asked.push(ids);
          return { data: error ? null : bodies, error };
        },
      }),
    }),
  };
  return { db: db as never, asked };
}

describe("attachGuideBodies", () => {
  it("adds the body to the rows the viewer could already see, and asks for no others", async () => {
    const { db, asked } = fakeDb([{ id: "a", questions_html: "Q", tips_html: "T", rounds_data: [] }]);
    const rows = await attachGuideBodies(db, [{ id: "a", company: "Acme" }]);
    assert.deepEqual(asked, [["a"]]);
    assert.deepEqual(rows, [{ id: "a", company: "Acme", questions_html: "Q", tips_html: "T", rounds_data: [] }]);
  });

  it("asks in batches so a long list cannot overflow the request address", async () => {
    const { db, asked } = fakeDb([]);
    await attachGuideBodies(db, Array.from({ length: 250 }, (_, i) => ({ id: String(i) })));
    assert.deepEqual(asked.map((ids) => ids.length), [100, 100, 50]);
  });

  it("does not query for an empty list", async () => {
    const { db, asked } = fakeDb([]);
    assert.deepEqual(await attachGuideBodies(db, []), []);
    assert.deepEqual(asked, []);
  });

  it("fails loudly rather than showing a buyer an empty guide", async () => {
    const { db } = fakeDb([], { message: "denied" });
    await assert.rejects(attachGuideBodies(db, [{ id: "a" }]), /denied/);
  });
});

describe("paid guide text is not publicly readable", () => {
  it("is left out of every column list used with the viewer's own client", () => {
    for (const column of VAULT_BODY_COLUMNS) {
      assert.ok(!VAULT_ROW_SELECT.split(",").includes(column), column);
      assert.ok(!VAULT_LIST_SELECT.split(",").includes(column), column);
    }
  });

  it("the column list covers every other column the migrations create", () => {
    const table = sql.match(/create table if not exists public\.vault_experiences \(([\s\S]*?)\n\);/)![1];
    const columns = [
      ...[...table.matchAll(/^\s+([a-z_]+) /gm)].map((m) => m[1]),
      ...[...sql.matchAll(/alter table public\.vault_experiences\s+(add column if not exists [^;]+);/g)].flatMap((m) =>
        [...m[1].matchAll(/add column if not exists ([a-z_]+)/g)].map((added) => added[1]),
      ),
    ];
    const known = new Set([...VAULT_ROW_SELECT.split(","), ...VAULT_SERVER_COLUMNS, ...VAULT_STUDIO_COLUMNS, ...VAULT_FACT_COLUMNS]);
    assert.deepEqual([...new Set(columns)].filter((column) => !known.has(column)), []);
  });

  it("has a migration that withdraws public read access to those columns", () => {
    const migration = readFileSync(new URL("20261213120000_vault_lock_paid_body.sql", MIGRATIONS), "utf8");
    assert.match(migration, /revoke select on public\.vault_experiences from public, anon, authenticated/);
    for (const column of VAULT_BODY_COLUMNS) assert.ok(migration.includes(`'${column}'`), column);
  });

  it("no code selects every column of the guides table", () => {
    for (const file of ["../../vault-server.ts", "../../prep-pack/server.ts"]) {
      const source = readFileSync(new URL(file, import.meta.url), "utf8");
      for (const query of source.split('.from("vault_experiences")').slice(1)) {
        const statement = query.slice(0, query.indexOf(";"));
        assert.ok(!/\.select\(\s*(\)|"\*")/.test(statement), `${file}: ${statement.trim()}`);
      }
    }
  });
});
