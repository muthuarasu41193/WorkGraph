/**
 * The paid part of a guide, and the seller's account id. The database does not
 * let visitors or signed-in users read these columns, because published rows are
 * public. The server reads them with the service role, and only for rows the
 * viewer's own client already returned, then decides what to show.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export const VAULT_BODY_COLUMNS = ["questions_html", "tips_html", "rounds_data"] as const;

/** Everything only the server reads. seller_id also names the seller's profile photo file. */
export const VAULT_SERVER_COLUMNS = [...VAULT_BODY_COLUMNS, "seller_id"] as const;

/** Public guide studio columns, read apart (./studio-store.ts) so pages work before their SQL is run. */
export const VAULT_STUDIO_COLUMNS = ["guide_type", "preview_summary"] as const;

/** Public facts about the interview, read apart (./facts-store.ts) so pages work before their SQL is run. */
export const VAULT_FACT_COLUMNS = [
  "experience_years",
  "interview_mode",
  "city",
  "applied_via",
  "process_weeks",
] as const;

/** Every other column of vault_experiences. Use this instead of "*". */
export const VAULT_ROW_SELECT =
  "id,company,role,level,interview_round,skills,difficulty,rounds,result,interview_date,price_inr,status,draft_step,view_count,sales_count,avg_rating,created_at,updated_at,published_at,content_confirmed_at,attestation_accepted_at,attestation_version,removed_at";

/** Ids travel in the request address, so ask for a limited number at a time. */
const BATCH = 100;

type Row = Record<string, unknown>;

export async function attachGuideBodies(
  db: SupabaseClient,
  rows: Row[],
  columns: readonly (typeof VAULT_SERVER_COLUMNS)[number][] = VAULT_SERVER_COLUMNS,
): Promise<Row[]> {
  const ids = rows.map((row) => String(row.id));
  const bodies = new Map<string, Row>();
  for (let start = 0; start < ids.length; start += BATCH) {
    const { data, error } = await db
      .from("vault_experiences")
      .select(["id", ...columns].join(","))
      .in("id", ids.slice(start, start + BATCH));
    if (error) throw new Error(error.message);
    for (const body of data as unknown as Row[]) bodies.set(String(body.id), body);
  }
  return rows.map((row) => ({ ...row, ...bodies.get(String(row.id)) }));
}
