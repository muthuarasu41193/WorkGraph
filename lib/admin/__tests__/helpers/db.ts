/** PGlite with the phase 1, 2 and 3 migrations applied, plus stand-ins for profiles and feature_usage. */
import type { PGlite } from "@electric-sql/pglite";

import { FEATURE_USAGE_STUB, freshDb, readRepoFile } from "../../../access/__tests__/helpers/db.ts";

export { addUsers, failureAs, readRepoFile, U1, U2, U3 } from "../../../access/__tests__/helpers/db.ts";

export const PHASE1_MIGRATION = "supabase/migrations/20261220120000_founder_roles_and_access.sql";
export const AI_MIGRATION = "supabase/migrations/20261221120000_ai_limits_and_cost.sql";
export const ADMIN_MIGRATION = "supabase/migrations/20261222120000_admin_panel_v1.sql";

const PROFILES_STUB = `
  create table public.profiles (
    id uuid primary key references auth.users (id) on delete cascade,
    full_name text,
    email text,
    created_at timestamptz not null default now()
  );
`;

export async function adminDb(): Promise<PGlite> {
  const db = await freshDb();
  await db.exec(PROFILES_STUB);
  await db.exec(readRepoFile(PHASE1_MIGRATION));
  await db.exec(FEATURE_USAGE_STUB);
  await db.exec(readRepoFile(AI_MIGRATION));
  await db.exec(readRepoFile(ADMIN_MIGRATION));
  return db;
}
