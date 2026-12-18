/** PGlite with phases 1 to 4 applied. */
import type { PGlite } from "@electric-sql/pglite";

import { adminDb, readRepoFile } from "../../../admin/__tests__/helpers/db.ts";

export { addUsers, failureAs, readRepoFile } from "../../../admin/__tests__/helpers/db.ts";

export const PLANS_MIGRATION = "supabase/migrations/20261223120000_plans_and_features.sql";

export const PRICE_INR_MIGRATION = "supabase/migrations/20261226130000_plans_price_inr.sql";

export async function plansDb(): Promise<PGlite> {
  const db = await adminDb();
  await db.exec(readRepoFile(PLANS_MIGRATION));
  await db.exec(readRepoFile(PRICE_INR_MIGRATION));
  return db;
}
