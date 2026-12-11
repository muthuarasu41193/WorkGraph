import { cookies } from "next/headers";

import { createServerSupabaseClient } from "@/lib/supabase";
import { supabaseConfigured } from "@/lib/supabase-enabled";
import { logRouteError } from "../security/log";
import { parseResourceLinks, type ResourceLink, type ResourceStore } from "./resources";

/** The viewer's own client, so row-level security decides what comes back. */
export async function resourceStore(): Promise<ResourceStore | null> {
  if (!supabaseConfigured()) return null;
  const supabase = createServerSupabaseClient(await cookies());
  return {
    async sellerOf(experienceId) {
      const { data, error } = await supabase
        .from("vault_experiences")
        .select("seller_id")
        .eq("id", experienceId)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data ? String(data.seller_id) : null;
    },
    async save(experienceId, sellerId, links) {
      const { error } = await supabase
        .from("vault_guide_resources")
        .upsert({ experience_id: experienceId, seller_id: sellerId, links, updated_at: new Date().toISOString() });
      if (error) throw new Error(error.message);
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
  return parseResourceLinks(data?.links) ?? [];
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
