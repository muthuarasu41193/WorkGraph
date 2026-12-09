import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { stripSqlComments } from "../../account/migration-owners.ts";
import { RESUME_LIMITS } from "../schema.ts";

const migrations = join(dirname(fileURLToPath(import.meta.url)), "../../../supabase/migrations");

function resumeDocumentsSql(): string {
  const files = readdirSync(migrations).filter((name) => /_resume_documents\.sql$/.test(name));
  assert.equal(files.length, 1, "exactly one resume_documents migration");
  return stripSqlComments(readFileSync(join(migrations, files[0]), "utf8")).replace(/\s+/g, " ").toLowerCase();
}

describe("resume_documents migration", () => {
  it("creates the table with the spec columns and cascades from auth.users", () => {
    const sql = resumeDocumentsSql();
    assert.match(sql, /create table if not exists public\.resume_documents/);
    assert.match(sql, /user_id uuid not null references auth\.users \(id\) on delete cascade/);
    for (const column of [
      "title text not null",
      "is_base boolean not null default false",
      "target_job_id text",
      "target_job_title text",
      "target_company text",
      "target_job_text text",
      "content jsonb not null",
      "template_id text not null default 'plain'",
      "version integer not null default 1",
      "created_at timestamptz not null default now()",
      "updated_at timestamptz not null default now()",
    ]) {
      assert.ok(sql.includes(column), `missing column: ${column}`);
    }
  });

  it("bounds size, shape, template and title in the database", () => {
    const sql = resumeDocumentsSql();
    assert.match(sql, /jsonb_typeof\(content\) = 'object'/);
    assert.ok(sql.includes(`pg_column_size(content) <= ${RESUME_LIMITS.contentBytes}`));
    assert.match(sql, /template_id in \('plain', 'compact'\)/);
    assert.match(sql, /char_length\(target_job_text\) <= 20000/);
    assert.match(sql, /char_length\(title\) between 1 and 120/);
  });

  it("allows one base resume per user and indexes the list query", () => {
    const sql = resumeDocumentsSql();
    assert.match(sql, /create unique index if not exists resume_documents_one_base on public\.resume_documents \(user_id\) where is_base/);
    assert.match(sql, /create index if not exists resume_documents_user_updated on public\.resume_documents \(user_id, updated_at desc\)/);
  });

  it("turns on row level security with four owner-only policies and no open predicate", () => {
    const sql = resumeDocumentsSql();
    assert.match(sql, /alter table public\.resume_documents enable row level security/);
    for (const action of ["select", "insert", "update", "delete"]) {
      assert.ok(sql.includes(`create policy resume_documents_${action}_own`), `missing ${action} policy`);
    }
    assert.ok(sql.includes("using (auth.uid() = user_id)"));
    assert.ok(sql.includes("with check (auth.uid() = user_id)"));
    assert.equal(/using \(\s*true\s*\)/.test(sql), false);
    assert.equal(/with check \(\s*true\s*\)/.test(sql), false);
  });

  it("removes public and anonymous access and grants only signed-in users and the service role", () => {
    const sql = resumeDocumentsSql();
    assert.match(sql, /revoke all on table public\.resume_documents from public, anon/);
    assert.match(sql, /grant select, insert, update, delete on table public\.resume_documents to authenticated/);
    assert.equal(/to anon/.test(sql), false);
  });

  it("can be applied twice", () => {
    const sql = resumeDocumentsSql();
    assert.equal((sql.match(/create table /g) ?? []).length, (sql.match(/create table if not exists /g) ?? []).length);
    assert.equal((sql.match(/create policy /g) ?? []).length, (sql.match(/drop policy if exists /g) ?? []).length);
  });
});
