/**
 * The server's price band and template checks for a guide update. A price is
 * checked when it or the guide type changes, and at every publish, so guides
 * published before the bands keep their price.
 */
import type { VaultExperienceInsert } from "@/lib/vault";

import { checkGuidePrice, isGuideType, PRICE_BANDS } from "./price-bands";
import { normalizeRounds, questionsProblem, roundsProblem, summaryProblem, templateProblem } from "./studio";
import { DEFAULT_STUDIO_FIELDS, type StudioFields } from "./studio-store";

export type StoredGuide = { price_inr: number; company: string; role: string; status: string };

export type StudioRuleReads = {
  /** `ready` is false while the studio columns are missing. */
  studio: () => Promise<{ ready: boolean; fields?: StudioFields }>;
  proven: () => Promise<boolean>;
  storedRounds: () => Promise<unknown>;
};

export type StudioRuleResult =
  | { ok: true; columns: Record<string, unknown> }
  | { ok: false; error: string };

const refuse = (error: string): StudioRuleResult => ({ ok: false, error });

export async function checkStudioRules(
  input: VaultExperienceInsert,
  stored: StoredGuide,
  reads: StudioRuleReads,
): Promise<StudioRuleResult> {
  const publishing = input.status === "published";
  if (input.rounds_data !== undefined) {
    const problem = roundsProblem(input.rounds_data);
    if (problem) return refuse(problem);
  }
  const published = stored.status === "published";
  // Buyers read a guide on sale, so its questions stay complete.
  if (published && input.rounds_data !== undefined) {
    const problem = questionsProblem(normalizeRounds(input.rounds_data));
    if (problem) return refuse(problem);
  }
  const touched =
    publishing ||
    (published && input.rounds_data !== undefined) ||
    input.price_inr !== undefined ||
    input.guide_type !== undefined ||
    input.preview_summary !== undefined;
  if (!touched) return { ok: true, columns: {} };

  if (input.guide_type !== undefined && !isGuideType(input.guide_type)) return refuse("Choose a guide type.");
  if (input.preview_summary !== undefined) {
    if (typeof input.preview_summary !== "string") return refuse("The free summary must be text.");
    const problem = summaryProblem(input.preview_summary);
    if (problem) return refuse(problem);
  }

  const studio = await reads.studio();
  const current = studio.fields ?? DEFAULT_STUDIO_FIELDS;
  // Until the columns exist every guide is held to the full guide band.
  const guideType = studio.ready ? (input.guide_type ?? current.guideType) : "full_guide";
  const price = input.price_inr !== undefined ? input.price_inr : Number(stored.price_inr);

  if (publishing || price !== Number(stored.price_inr) || guideType !== current.guideType) {
    const proven = price > PRICE_BANDS[guideType].max && (await reads.proven());
    const problem = checkGuidePrice(price, guideType, proven);
    if (problem) return refuse(problem);
  }

  if (!studio.ready) return { ok: true, columns: {} };

  if (published && guideType !== current.guideType) {
    return refuse("The type of a published guide cannot change. Archive it first.");
  }

  // A studio guide stays inside its template after publishing too.
  const editsStudioGuide =
    published &&
    Boolean(current.summary) &&
    (input.rounds_data !== undefined || input.preview_summary !== undefined);
  if (publishing || editsStudioGuide) {
    const problem = templateProblem({
      guideType,
      company: input.company ?? stored.company ?? "",
      role: input.role ?? stored.role ?? "",
      summary: input.preview_summary ?? current.summary,
      rounds: normalizeRounds(input.rounds_data ?? (await reads.storedRounds())),
    });
    if (problem) return refuse(problem);
  }

  const columns: Record<string, unknown> = {};
  if (input.guide_type !== undefined) columns.guide_type = input.guide_type;
  if (input.preview_summary !== undefined) columns.preview_summary = input.preview_summary.trim();
  return { ok: true, columns };
}
