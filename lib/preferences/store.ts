import type { SupabaseClient } from "@supabase/supabase-js";

import { logRouteError } from "../security/log";
import { supabaseConfigured } from "../supabase-enabled";
import { careerPreferencesSchema } from "../validation/career-preferences";
import { toStoredPreferences, type StoredPreferences } from "./normalize";

export type PreferenceStore = {
  read(userId: string): Promise<StoredPreferences | null>;
  write(userId: string, prefs: StoredPreferences): Promise<void>;
};

const TABLE = "job_preferences";

/** The migration may not be applied yet; that reads as "nothing saved". */
function isMissingRelation(error: { code?: string }): boolean {
  return error.code === "42P01" || error.code === "PGRST205";
}

/** Every query filters on `user_id`, which callers take from the session. */
export function createSupabasePreferenceStore(client: SupabaseClient): PreferenceStore {
  return {
    async read(userId) {
      const { data, error } = await client.from(TABLE).select("preferences").eq("user_id", userId).maybeSingle();
      if (error) {
        if (isMissingRelation(error)) return null;
        throw new Error("preferences_read_failed");
      }
      const parsed = careerPreferencesSchema.safeParse((data as { preferences?: unknown } | null)?.preferences);
      return parsed.success ? toStoredPreferences(parsed.data) : null;
    },

    async write(userId, prefs) {
      const { error } = await client
        .from(TABLE)
        .upsert(
          { user_id: userId, preferences: prefs, updated_at: new Date().toISOString() },
          { onConflict: "user_id" },
        );
      if (error) throw new Error("preferences_write_failed");
    },
  };
}

/** For server components. Any failure reads as null so pages behave as they did before. */
export async function loadJobPreferences(userId: string): Promise<StoredPreferences | null> {
  if (!supabaseConfigured()) return null;
  try {
    const { cookies } = await import("next/headers");
    const { createServerSupabaseClient } = await import("../supabase");
    const client = createServerSupabaseClient(await cookies());
    return await createSupabasePreferenceStore(client).read(userId);
  } catch (error) {
    logRouteError("preferences", error);
    return null;
  }
}
