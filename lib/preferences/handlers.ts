import { logRouteError } from "../security/log";
import { careerPreferencesSchema } from "../validation/career-preferences";
import { validationErrorFromZod } from "../validation/errors";
import { toStoredPreferences, type StoredPreferences } from "./normalize";
import type { PreferenceStore } from "./store";

export type PreferenceResult = {
  status: number;
  body: { ok: boolean; preferences?: StoredPreferences | null; error?: string };
};

const SIGN_IN_REQUIRED = "Sign in to manage your job preferences.";
const UNAVAILABLE = "Job preferences are not available right now.";
const LOAD_FAILED = "Could not load your job preferences. Please try again.";
const SAVE_FAILED = "Could not save your job preferences. Please try again.";

function failure(status: number, error: string): PreferenceResult {
  return { status, body: { ok: false, error } };
}

export async function handleGetPreferences(input: {
  userId: string | null;
  store: PreferenceStore | null;
}): Promise<PreferenceResult> {
  if (!input.userId) return failure(401, SIGN_IN_REQUIRED);
  if (!input.store) return failure(503, UNAVAILABLE);
  try {
    const preferences = await input.store.read(input.userId);
    return { status: 200, body: { ok: true, preferences } };
  } catch (error) {
    logRouteError("api/preferences", error);
    return failure(500, LOAD_FAILED);
  }
}

export async function handlePutPreferences(input: {
  userId: string | null;
  store: PreferenceStore | null;
  body: unknown;
}): Promise<PreferenceResult> {
  if (!input.userId) return failure(401, SIGN_IN_REQUIRED);
  if (!input.store) return failure(503, UNAVAILABLE);
  const parsed = careerPreferencesSchema.safeParse(input.body);
  if (!parsed.success) return failure(400, validationErrorFromZod(parsed.error).message);
  const preferences = toStoredPreferences(parsed.data);
  try {
    await input.store.write(input.userId, preferences);
    return { status: 200, body: { ok: true, preferences } };
  } catch (error) {
    logRouteError("api/preferences", error);
    return failure(500, SAVE_FAILED);
  }
}
