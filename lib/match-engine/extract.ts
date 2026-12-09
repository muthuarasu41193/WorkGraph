import { truncateJobText } from "../tailoring/source";
import { completeJson, type Complete } from "./complete";
import { EXTRACT_SYSTEM, buildExtractUser } from "./prompts";
import { extractResponseSchema } from "./schemas";
import type { ExtractedItem } from "./types";
import { verifyItems } from "./verify";

export type ExtractResult = { kind: "ok"; items: ExtractedItem[] } | { kind: "not_a_posting" };

/** Not a posting if the model says so or if nothing usable comes back. */
export async function extractItems(posting: string, complete: Complete): Promise<ExtractResult> {
  const response = await completeJson(
    complete,
    { system: EXTRACT_SYSTEM, user: buildExtractUser(truncateJobText(posting)) },
    extractResponseSchema,
  );
  if (!response.isJobPosting) return { kind: "not_a_posting" };
  const items = verifyItems(response.items);
  return items.length === 0 ? { kind: "not_a_posting" } : { kind: "ok", items };
}
