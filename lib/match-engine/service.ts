/**
 * The whole match, in one order that decides cost: cached report first, then the limit check,
 * then the model, then code verifies and scores, then the report is stored and one use is counted.
 */
import { logRouteError } from "../security/log";
import type { Entitlement } from "../subscription/entitlements";
import { MODEL_NAME, type Complete } from "./complete";
import { buildEvidence } from "./evidence";
import { extractItems } from "./extract";
import { normalisePosting, requirementHash, resumeHash } from "./hash";
import { rateItems } from "./rate";
import { scoreMatch } from "./score";
import type { MatchStore } from "./store";
import { EXTRACT_PROMPT_VERSION, type ExtractedItem, type MatchBreakdown } from "./types";
import { verifyRatings } from "./verify";

/** Shorter than this is not worth a model call: it cannot be a posting. */
const MIN_POSTING_CHARS = 40;

export type MatchInput = {
  userId: string;
  documentId: string;
  job: { kind: "catalog"; jobId: string; text: string } | { kind: "pasted"; text: string };
};

export type MatchDeps = {
  store: MatchStore;
  complete: Complete;
  canUse: () => Promise<Entitlement>;
  record: () => Promise<void>;
};

export type MatchOutcome =
  | { kind: "ok"; report: MatchBreakdown; cached: boolean }
  | { kind: "not_a_posting" }
  | { kind: "empty_resume" }
  | { kind: "limit"; entitlement: Entitlement }
  | { kind: "not_found" };

/** Catalog postings share one extraction. A pasted posting is the user's own and is extracted every time, never stored shared. */
async function requirementItems(
  input: MatchInput,
  hash: string,
  deps: MatchDeps,
): Promise<ExtractedItem[] | null> {
  const shared = input.job.kind === "catalog";
  if (shared) {
    const stored = await deps.store.getRequirementSet(hash, EXTRACT_PROMPT_VERSION);
    if (stored) return stored;
  }
  const extracted = await extractItems(input.job.text, deps.complete);
  if (extracted.kind === "not_a_posting") return null;
  if (shared) {
    try {
      await deps.store.putRequirementSet(hash, extracted.items, MODEL_NAME, EXTRACT_PROMPT_VERSION);
    } catch (error) {
      // The extraction is still good for this request; the next one just pays for it again.
      logRouteError("match-engine/requirement-cache", error);
    }
  }
  return extracted.items;
}

async function countUse(deps: MatchDeps): Promise<void> {
  try {
    await deps.record();
  } catch (error) {
    logRouteError("match-engine/usage", error);
  }
}

export async function runMatch(input: MatchInput, deps: MatchDeps): Promise<MatchOutcome> {
  const loaded = await deps.store.loadResume(input.userId, input.documentId);
  if (!loaded) return { kind: "not_found" };

  const evidence = buildEvidence(loaded.doc);
  if (evidence.length === 0) return { kind: "empty_resume" };

  if (normalisePosting(input.job.text).length < MIN_POSTING_CHARS) return { kind: "not_a_posting" };

  const postingHash = requirementHash(input.job.text);
  const resumeKey = resumeHash(loaded.doc);

  const cached = await deps.store.getReport(input.userId, resumeKey, postingHash);
  if (cached) return { kind: "ok", report: cached.breakdown, cached: true };

  const entitlement = await deps.canUse();
  if (!entitlement.allowed) return { kind: "limit", entitlement };

  const items = await requirementItems(input, postingHash, deps);
  if (!items) return { kind: "not_a_posting" };

  const raw = await rateItems(items, evidence, deps.complete);
  const verified = verifyRatings(raw, items, evidence);
  const report = scoreMatch(items, verified.ratings);
  if (!report) return { kind: "not_a_posting" };

  const saved = await deps.store.putReport(input.userId, {
    resumeDocumentId: input.documentId,
    jobId: input.job.kind === "catalog" ? input.job.jobId : null,
    requirementHash: postingHash,
    resumeHash: resumeKey,
    breakdown: report,
  });
  if (saved === "exists") {
    // Another request stored the same report first. Return that one and count no use.
    const winner = await deps.store.getReport(input.userId, resumeKey, postingHash);
    return { kind: "ok", report: winner?.breakdown ?? report, cached: true };
  }

  await countUse(deps);
  return { kind: "ok", report, cached: false };
}
