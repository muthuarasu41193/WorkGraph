/** Strict shapes for model output. Unknown keys, including any `score`, fail the parse. */
import { z } from "zod";

import { GROUPS, IMPORTANCES, LEVELS, MAX_ITEMS, MAX_ITEM_TEXT, MAX_KEYWORDS } from "./types";

const itemSchema = z
  .object({
    id: z.string().trim().min(1).max(32),
    group: z.enum(GROUPS),
    importance: z.enum(IMPORTANCES),
    text: z.string().trim().min(1).max(MAX_ITEM_TEXT),
    keywords: z.array(z.string().trim().min(1).max(60)).max(MAX_KEYWORDS),
  })
  .strict();

export const extractResponseSchema = z
  .object({
    isJobPosting: z.boolean(),
    items: z.array(itemSchema).max(MAX_ITEMS),
  })
  .strict();

const ratingSchema = z
  .object({
    itemId: z.string().trim().min(1).max(32),
    level: z.enum(LEVELS),
    evidence: z.array(z.string().trim().min(1).max(80)).max(5),
  })
  .strict();

export const rateResponseSchema = z
  .object({
    ratings: z.array(ratingSchema).max(MAX_ITEMS),
  })
  .strict();

export type ExtractResponse = z.infer<typeof extractResponseSchema>;
export type RateResponse = z.infer<typeof rateResponseSchema>;
