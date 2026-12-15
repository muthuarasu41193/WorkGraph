/** A real Postgres (PGlite, in memory) with the founder access migration applied. */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

export const FOUNDER_MIGRATION = "supabase/migrations/20261220120000_founder_roles_and_access.sql";

export const SUPABASE_STUBS = `
  create role anon;
  create role authenticated;
  create role service_role bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  create schema auth;
  grant usage on schema auth to service_role;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql as 'select null::uuid';
`;

export function readRepoFile(relative: string): string {
  return readFileSync(fileURLToPath(new URL(`../../../../${relative}`, import.meta.url)), "utf8");
}

export async function freshDb(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(SUPABASE_STUBS);
  return db;
}

export async function dbWithMigration(): Promise<PGlite> {
  const db = await freshDb();
  await db.exec(readRepoFile(FOUNDER_MIGRATION));
  return db;
}

export const U1 = "11111111-1111-4111-8111-111111111111";
export const U2 = "22222222-2222-4222-8222-222222222222";
export const U3 = "33333333-3333-4333-8333-333333333333";

export async function addUsers(db: PGlite): Promise<void> {
  await db.exec(
    `insert into auth.users (id, email) values ('${U1}','a@x.test'),('${U2}','b@x.test'),('${U3}','c@x.test')`,
  );
}

/** Run SQL as a given database role and return the error message, or null on success. */
export async function failureAs(db: PGlite, role: string, sql: string): Promise<string | null> {
  await db.exec(`set role ${role}`);
  try {
    await db.exec(sql);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  } finally {
    await db.exec("reset role");
  }
}
