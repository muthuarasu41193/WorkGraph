/**
 * The one way to call Groq chat completions. Records tokens and estimated cost
 * (never prompts or completions). A failure to record never fails the caller.
 */
import type { ChatCompletion, ChatCompletionCreateParamsNonStreaming } from "groq-sdk/resources/chat/completions";

import { getGroqClient } from "@/lib/groq";
import { logRouteError } from "@/lib/security/log";

import { checkAiBudget } from "./budget";
import { currentAiContext, type AiContext } from "./context";
import { computeCostUsd, pricingFor, type ModelPricing } from "./pricing";
import { supabaseAiStore, type AiStore } from "./store";
import { measureUsage } from "./usage";

export type TrackDeps = {
  create?: (params: ChatCompletionCreateParamsNonStreaming) => Promise<ChatCompletion>;
  store?: AiStore;
  context?: AiContext;
  now?: () => number;
};

const PRICING_TTL_MS = 5 * 60 * 1000;
const pricingCache = new WeakMap<AiStore, Map<string, { pricing: ModelPricing; at: number }>>();

async function priceFor(store: AiStore, model: string, nowMs: number): Promise<ModelPricing> {
  const perStore = pricingCache.get(store) ?? new Map();
  pricingCache.set(store, perStore);
  const hit = perStore.get(model);
  if (hit && nowMs - hit.at < PRICING_TTL_MS) return hit.pricing;
  let stored: ModelPricing | null = null;
  try {
    stored = await store.readPricing(model);
  } catch {
    stored = null;
  }
  const pricing = stored ?? pricingFor(model);
  perStore.set(model, { pricing, at: nowMs });
  return pricing;
}

function errorCodeOf(error: unknown): string {
  const status = (error as { status?: unknown } | null)?.status;
  if (status === 429) return "rate_limited";
  if (typeof status === "number" && status >= 500) return "provider_error";
  return "request_failed";
}

async function safeRecord(store: AiStore, row: Parameters<AiStore["insertUsage"]>[0]): Promise<void> {
  try {
    await store.insertUsage(row);
  } catch (error) {
    logRouteError("ai/record", error);
  }
}

export async function trackedChatCompletion(
  params: ChatCompletionCreateParamsNonStreaming,
  deps: TrackDeps = {},
): Promise<ChatCompletion> {
  const create = deps.create ?? ((p) => getGroqClient().chat.completions.create(p));
  const store = deps.store ?? supabaseAiStore;
  const context = deps.context ?? currentAiContext();
  const nowMs = (deps.now ?? Date.now)();
  const base = { userId: context.userId, feature: context.feature, model: params.model };

  let response: ChatCompletion;
  try {
    response = await create(params);
  } catch (error) {
    await safeRecord(store, {
      ...base,
      inputTokens: 0,
      outputTokens: 0,
      estimatedCostUsd: 0,
      costIsEstimate: true,
      status: "error",
      errorCode: errorCodeOf(error),
    });
    throw error;
  }

  try {
    const usage = measureUsage(response, params.messages as readonly { content?: unknown }[]);
    const pricing = await priceFor(store, params.model, nowMs);
    await safeRecord(store, {
      ...base,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      estimatedCostUsd: computeCostUsd(usage, pricing),
      costIsEstimate: usage.isEstimate,
      status: "ok",
      errorCode: null,
    });
    await checkAiBudget({ store, now: new Date(nowMs) });
  } catch (error) {
    logRouteError("ai/record", error);
  }
  return response;
}
