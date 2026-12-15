/** Request bodies for plan and feature edits. Strict: unknown keys are rejected. */
import { z } from "zod";

import { FEATURE_KEY_PATTERN, PLAN_KEY_PATTERN } from "@/lib/plans/types";

/** A Pass price above this needs `confirmHighPrice: true`. */
export const SANE_MAX_PRICE_CENTS = 10_000;
/** Hard ceiling, also enforced by the database. */
export const MAX_PRICE_CENTS = 100_000;
/** The cheapest Pass that can be sold (Razorpay needs a real amount). */
export const MIN_PASS_PRICE_CENTS = 100;
export const MAX_LIMIT = 1_000_000;

const planKey = z.string().regex(PLAN_KEY_PATTERN, "Use lowercase letters, numbers and underscores, starting with a letter.");
const featureKey = z.string().regex(FEATURE_KEY_PATTERN, "Use lowercase letters, numbers and underscores, starting with a letter.");
const name = z.string().trim().min(1).max(80);
const description = z.string().trim().max(500);
const price = z.number().int().min(0).max(MAX_PRICE_CENTS);
const days = z.number().int().min(1).max(3650);
const sort = z.number().int().min(-1000).max(1000);
const confirmHighPrice = z.boolean().optional();

export const planActionSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("create"),
      key: planKey,
      name,
      description: description.default(""),
      priceUsdCents: price.min(MIN_PASS_PRICE_CENTS),
      durationDays: days,
      visible: z.boolean().default(true),
      sort: sort.default(0),
      confirmHighPrice,
    })
    .strict(),
  z
    .object({
      action: z.literal("update"),
      key: planKey,
      name: name.optional(),
      description: description.optional(),
      priceUsdCents: price.optional(),
      durationDays: days.optional(),
      visible: z.boolean().optional(),
      active: z.boolean().optional(),
      sort: sort.optional(),
      confirmHighPrice,
    })
    .strict(),
]);

export type PlanAction = z.infer<typeof planActionSchema>;

export const featureActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("set_enabled"), key: featureKey, enabled: z.boolean() }).strict(),
  z.object({ action: z.literal("set_credit_cost"), key: featureKey, cost: z.number().int().min(0).max(1000) }).strict(),
  z
    .object({ action: z.literal("register"), key: featureKey, name, description: description.default("") })
    .strict(),
  z
    .object({
      action: z.literal("set_limit"),
      planKey,
      featureKey,
      limit: z.number().int().min(-1).max(MAX_LIMIT),
    })
    .strict(),
]);

export type FeatureAction = z.infer<typeof featureActionSchema>;
