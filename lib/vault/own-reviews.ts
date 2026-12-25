import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Which of a guide's reviews the viewer wrote. Viewers cannot read user_id, so
 * pass the service-role client. Only the signed-in viewer's own id may be given.
 */
export async function ownReviewIds(
  reader: SupabaseClient,
  experienceId: string,
  viewerId: string | null | undefined,
): Promise<Set<string>> {
  if (!viewerId) return new Set();
  const { data, error } = await reader
    .from("vault_reviews")
    .select("id")
    .eq("experience_id", experienceId)
    .eq("user_id", viewerId);
  if (error || !data) return new Set();
  return new Set((data as { id: string }[]).map((row) => String(row.id)));
}
