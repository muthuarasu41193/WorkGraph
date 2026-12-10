import { completeJson, type Complete } from "./complete";
import { formatEvidenceForPrompt } from "./evidence";
import { RATE_SYSTEM, buildRateUser } from "./prompts";
import { rateResponseSchema, type RateResponse } from "./schemas";
import type { Evidence, ExtractedItem } from "./types";

/** Only the item list and the resume lines go to the model: no header, name, email or phone. */
export async function rateItems(
  items: ExtractedItem[],
  evidence: Evidence[],
  complete: Complete,
): Promise<RateResponse> {
  return completeJson(
    complete,
    { system: RATE_SYSTEM, user: buildRateUser(items, formatEvidenceForPrompt(evidence)) },
    rateResponseSchema,
  );
}
