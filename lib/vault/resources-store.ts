import { cookies } from "next/headers";

import { createServerSupabaseClient } from "@/lib/supabase";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { supabaseConfigured } from "@/lib/supabase-enabled";
import { logRouteError } from "../security/log";
import { visibleResourceLinks, type ResourceLink, type ResourceStore } from "./resources";

/**
 * The viewer's own client, so row-level security decides what is written. Only
 * the ownership lookup uses the server's rights: viewers cannot read seller_id.
 */
export async function resourceStore(): Promise<ResourceStore | null> {
  if (!supabaseConfigured()) return null;
  const supabase = createServerSupabaseClient(await cookies());
  return {
    async sellerOf(experienceId) {
      const { data, error } = await (createSupabaseAdminClient() ?? supabase)
        .from("vault_experiences")
        .select("seller_id")
        .eq("id", experienceId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data ? String(data.seller_id) : null;
    },
    async save(experienceId, sellerId, links) {
      // Not an upsert: that reads seller_id back.
      const changes = { links, updated_at: new Date().toISOString() };
      const update = async () => {
        const { data, error } = await supabase
          .from("vault_guide_resources")
          .update(changes)
          .eq("experience_id", experienceId)
          .select("experience_id");
        if (error) throw new Error(error.message);
        return data.length > 0;
      };
      if (await update()) return;
      const { error } = await supabase
        .from("vault_guide_resources")
        .insert({ experience_id: experienceId, seller_id: sellerId, ...changes });
      // 23505: another save added the row in between.
      if (error?.code === "23505") await update();
      else if (error) throw new Error(error.message);
    },
  };
}

/** Links the viewer is allowed to see. Empty, not an error, if there are none or the table is missing. */
export async function loadResourceLinks(experienceId: string): Promise<ResourceLink[]> {
  if (!supabaseConfigured()) return [];
  const supabase = createServerSupabaseClient(await cookies());
  const { data, error } = await supabase
    .from("vault_guide_resources")
    .select("links")
    .eq("experience_id", experienceId)
    .maybeSingle();
  if (error) {
    logRouteError("vault/resources", error);
    return [];
  }
  return visibleResourceLinks(data?.links);
}

export async function countResourceLinks(experienceId: string): Promise<number> {
  if (!supabaseConfigured()) return 0;
  const supabase = createServerSupabaseClient(await cookies());
  const { data, error } = await supabase.rpc("vault_resource_count", { guide: experienceId });
  if (error) {
    logRouteError("vault/resources", error);
    return 0;
  }
  return Number(data ?? 0);
}
