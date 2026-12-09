/**
 * Strict shapes for model output. Unknown keys, including any `score`, fail the parse.
 * Lengths are bounded loosely here and cut to the real caps in verify.ts: a model that writes
 * 41 items or a long sentence still gets a result instead of failing the same way on every retry.
 */
import { z } from "zod";

import { GROUPS, IMPORTANCES, LEVELS } from "./types";

const PARSE_MAX = {
  items: 200,
  itemText: 2000,
  keywords: 50,
  keyword: 200,
  id: 200,
  ratings: 200,
  evidenceIds: 50,
} as const;

const itemSchema = z
  .object({
    id: z.string().trim().min(1).max(32),
    group: z.enum(GROUPS),
    importance: z.enum(IMPORTANCES),
    text: z.string().trim().min(1).max(PARSE_MAX.itemText),
    keywords: z.array(z.string().trim().min(1).max(PARSE_MAX.keyword)).max(PARSE_MAX.keywords),
  })
  .strict();

export const extractResponseSchema = z
  .object({
    isJobPosting: z.boolean(),
    items: z.array(itemSchema).max(PARSE_MAX.items),
  })
  .strict();

const ratingSchema = z
  .object({
    itemId: z.string().trim().min(1).max(PARSE_MAX.id),
    level: z.enum(LEVELS),
    evidence: z.array(z.string().trim().min(1).max(PARSE_MAX.id)).max(PARSE_MAX.evidenceIds),
  })
  .strict();

export const rateResponseSchema = z
  .object({
    ratings: z.array(ratingSchema).max(PARSE_MAX.ratings),
  })
  .strict();

export type ExtractResponse = z.infer<typeof extractResponseSchema>;
export type RateResponse = z.infer<typeof rateResponseSchema>;
