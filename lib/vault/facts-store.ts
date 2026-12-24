/**
 * Reads of the guide facts columns. They work before their SQL is run: the facts
 * then read as "not ready".
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { logRouteError } from "../security/log";
import { VAULT_FACT_COLUMNS } from "./guide-body";
import { publicFacts, type GuideFacts } from "./required-fields";
import { isMissingColumn } from "./studio-store";

/** For rows the viewer may already see. Other errors throw. */
export async function loadFactFields(
  db: SupabaseClient,
  ids: string[],
): Promise<{ ready: boolean; byId: Map<string, GuideFacts> }> {
  const byId = new Map<string, GuideFacts>();
  for (let start = 0; start < ids.length; start += 100) {
    const { data, error } = await db
      .from("vault_experiences")
      .select(["id", ...VAULT_FACT_COLUMNS].join(","))
      .in("id", ids.slice(start, start + 100));
    if (error) {
      if (isMissingColumn(error)) return { ready: false, byId };
      throw new Error(error.message);
    }
    for (const row of (data ?? []) as unknown as Record<string, unknown>[]) {
      byId.set(String(row.id), publicFacts(row));
    }
  }
  return { ready: true, byId };
}

/** For display: the same, but a failed read just means no facts. */
export async function readFactFields(db: SupabaseClient, ids: string[]) {
  try {
    return await loadFactFields(db, ids);
  } catch (error) {
    logRouteError("vault/fact-fields", error);
    return { ready: false, byId: new Map<string, GuideFacts>() };
  }
}

/** True when the columns exist, for a seller who has no draft yet. */
export async function factsReady(db: SupabaseClient): Promise<boolean> {
  const { error } = await db.from("vault_experiences").select(VAULT_FACT_COLUMNS.join(",")).limit(1);
  return !error;
}
