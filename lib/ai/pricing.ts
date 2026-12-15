/** Cost maths. Pure. Prices are per million tokens, in US dollars. */

export type ModelPricing = { inputUsdPerMtok: number; outputUsdPerMtok: number };
export type TokenUsage = { inputTokens: number; outputTokens: number };

export const GROQ_PROVIDER = "groq";

/**
 * Used when the ai_pricing table is missing or has no row for the model.
 * A starting estimate: the owner must confirm current prices at groq.com.
 */
export const FALLBACK_PRICING: Readonly<Record<string, ModelPricing>> = {
  "openai/gpt-oss-120b": { inputUsdPerMtok: 0.15, outputUsdPerMtok: 0.6 },
};

/** Used for a model with no known price: the most expensive known price, so cost is never understated. */
export const UNKNOWN_MODEL_PRICING: ModelPricing = { inputUsdPerMtok: 0.35, outputUsdPerMtok: 0.75 };

const COST_DECIMALS = 8;

export function computeCostUsd(usage: TokenUsage, pricing: ModelPricing): number {
  const raw =
    (usage.inputTokens * pricing.inputUsdPerMtok + usage.outputTokens * pricing.outputUsdPerMtok) / 1_000_000;
  if (!Number.isFinite(raw) || raw < 0) return 0;
  const factor = 10 ** COST_DECIMALS;
  return Math.round(raw * factor) / factor;
}

/** Rough token count (about four characters a token). Only used when the provider reports none. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export function pricingFor(model: string, table?: Readonly<Record<string, ModelPricing>>): ModelPricing {
  return table?.[model] ?? FALLBACK_PRICING[model] ?? UNKNOWN_MODEL_PRICING;
}
