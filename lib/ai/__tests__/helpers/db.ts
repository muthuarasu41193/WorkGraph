/** PGlite with the phase 1 and phase 2 migrations applied, plus a stand-in for feature_usage. */
import type { PGlite } from "@electric-sql/pglite";

import { FEATURE_USAGE_STUB, freshDb, readRepoFile } from "../../../access/__tests__/helpers/db.ts";

export { addUsers, failureAs, readRepoFile, U1, U2, U3 } from "../../../access/__tests__/helpers/db.ts";

export const PHASE1_MIGRATION = "supabase/migrations/20261220120000_founder_roles_and_access.sql";
export const AI_MIGRATION = "supabase/migrations/20261221120000_ai_limits_and_cost.sql";

export async function aiDb(): Promise<PGlite> {
  const db = await freshDb();
  await db.exec(readRepoFile(PHASE1_MIGRATION));
  await db.exec(FEATURE_USAGE_STUB);
  await db.exec(readRepoFile(AI_MIGRATION));
  return db;
}
