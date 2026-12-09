import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { stripSqlComments } from "../../account/migration-owners.ts";

const migrations = join(dirname(fileURLToPath(import.meta.url)), "../../../supabase/migrations");

function matchEngineSql(): string {
  const files = readdirSync(migrations).filter((name) => /_match_engine\.sql$/.test(name));
  assert.equal(files.length, 1, "exactly one match_engine migration");
  return stripSqlComments(readFileSync(join(migrations, files[0]), "utf8")).replace(/\s+/g, " ").toLowerCase();
}

describe("match engine migration", () => {
  it("creates job_requirement_sets with no user column", () => {
    const sql = matchEngineSql();
    assert.match(sql, /create table if not exists public\.job_requirement_sets/);
    const body = sql.slice(sql.indexOf("public.job_requirement_sets"), sql.indexOf("public.match_reports"));
    for (const column of [
      "content_hash text primary key",
      "items jsonb not null",
      "model text not null",
      "prompt_version text not null",
      "created_at timestamptz not null default now()",
    ]) {
      assert.ok(body.includes(column), `missing column: ${column}`);
    }
    assert.equal(/user_id/.test(body.split("alter table")[0]), false, "shared table holds no user data");
  });

  it("creates match_reports owned by the user, tied to the resume document", () => {
    const sql = matchEngineSql();
    assert.match(sql, /create table if not exists public\.match_reports/);
    assert.match(sql, /user_id uuid not null references auth\.users \(id\) on delete cascade/);
    assert.match(sql, /resume_document_id uuid not null references public\.resume_documents \(id\) on delete cascade/);
    for (const column of [
      "job_id text",
      "requirement_hash text not null",
      "resume_hash text not null",
      "score integer not null",
      "breakdown jsonb not null",
      "scorer_version text not null",
      "created_at timestamptz not null default now()",
    ]) {
      assert.ok(sql.includes(column), `missing column: ${column}`);
    }
  });

  it("bounds the score and the stored breakdown, and keys the cache", () => {
    const sql = matchEngineSql();
    assert.match(sql, /check \(score between 0 and 100\)/);
    assert.match(sql, /jsonb_typeof\(breakdown\) = 'object'/);
    assert.ok(sql.includes("pg_column_size(breakdown) <= 65536"));
    assert.match(sql, /unique \(user_id, resume_hash, requirement_hash, scorer_version\)/);
    assert.match(sql, /create index if not exists match_reports_user_created on public\.match_reports \(user_id, created_at desc\)/);
  });

  it("lets a user read and delete their own reports but never write one", () => {
    const sql = matchEngineSql();
    assert.match(sql, /alter table public\.match_reports enable row level security/);
    assert.ok(sql.includes("create policy match_reports_select_own"));
    assert.ok(sql.includes("create policy match_reports_delete_own"));
    assert.equal(/create policy match_reports_(insert|update)/.test(sql), false);
    assert.ok(sql.includes("using (auth.uid() = user_id)"));
    assert.equal(/using \(\s*true\s*\)/.test(sql), false);
    assert.match(sql, /revoke all on table public\.match_reports from public, anon/);
    assert.match(sql, /grant select, delete on table public\.match_reports to authenticated/);
    assert.equal(/grant [a-z, ]*(insert|update)[a-z, ]* on table public\.match_reports to authenticated/.test(sql), false);
  });

  it("gives job_requirement_sets to the server only", () => {
    const sql = matchEngineSql();
    assert.match(sql, /alter table public\.job_requirement_sets enable row level security/);
    assert.equal(/create policy job_requirement_sets/.test(sql), false);
    assert.match(sql, /revoke all on table public\.job_requirement_sets from public, anon, authenticated/);
    assert.match(sql, /grant [a-z, ]+ on table public\.job_requirement_sets to service_role/);
    assert.equal(/on table public\.job_requirement_sets to (authenticated|anon)/.test(sql), false);
  });

  it("can be applied twice", () => {
    const sql = matchEngineSql();
    assert.equal((sql.match(/create table /g) ?? []).length, (sql.match(/create table if not exists /g) ?? []).length);
    assert.equal((sql.match(/create policy /g) ?? []).length, (sql.match(/drop policy if exists /g) ?? []).length);
  });
});
