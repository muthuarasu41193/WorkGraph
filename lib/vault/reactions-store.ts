import { cookies } from "next/headers";

import { logRouteError } from "@/lib/security/log";
import { createServerSupabaseClient } from "@/lib/supabase";
import { supabaseConfigured } from "@/lib/supabase-enabled";
import type { ReactionKind, ReactionStore } from "./reactions";

const TABLE: Record<ReactionKind, string> = {
  bookmark: "vault_guide_bookmarks",
  helpful: "vault_guide_helpful",
};

/** The signed-in user's saved guides, newest first. Row-level security limits the rows. */
export async function listBookmarkedGuideIds(userId: string): Promise<string[]> {
  if (!supabaseConfigured()) return [];
  const supabase = createServerSupabaseClient(await cookies());
  const { data, error } = await supabase
    .from(TABLE.bookmark)
    .select("experience_id")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) {
    logRouteError("vault/bookmarks", error);
    return [];
  }
  return (data ?? []).map((row) => String(row.experience_id));
}

/** Row-level security limits every read and write to the signed-in user. */
export async function reactionStore(): Promise<ReactionStore | null> {
  if (!supabaseConfigured()) return null;
  const supabase = createServerSupabaseClient(await cookies());
  return {
    async add(kind, userId, experienceId) {
      const { error } = await supabase
        .from(TABLE[kind])
        .upsert({ user_id: userId, experience_id: experienceId }, { onConflict: "user_id,experience_id", ignoreDuplicates: true });
      if (error) throw new Error(error.message);
    },
    async remove(kind, userId, experienceId) {
      const { error } = await supabase.from(TABLE[kind]).delete().eq("user_id", userId).eq("experience_id", experienceId);
      if (error) throw new Error(error.message);
    },
    async mine(kind, userId, experienceIds) {
      const { data, error } = await supabase
        .from(TABLE[kind])
        .select("experience_id")
        .eq("user_id", userId)
        .in("experience_id", experienceIds);
      if (error) throw new Error(error.message);
      return (data ?? []).map((row) => String(row.experience_id));
    },
    async helpfulCounts(experienceIds) {
      const { data, error } = await supabase.rpc("vault_helpful_counts", { ids: experienceIds });
      if (error) throw new Error(error.message);
      return ((data ?? []) as { experience_id: string; helpful_count: number }[]).map((row) => ({
        experienceId: row.experience_id,
        count: Number(row.helpful_count),
      }));
    },
  };
}
