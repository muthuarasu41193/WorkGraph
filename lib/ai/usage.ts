import { estimateTokens, type TokenUsage } from "./pricing";

export type MeasuredUsage = TokenUsage & { isEstimate: boolean };

function count(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
}

/** Tokens the provider reported (`usage.prompt_tokens`, `usage.completion_tokens`), or null. */
export function reportedUsage(response: unknown): TokenUsage | null {
  const usage = (response as { usage?: { prompt_tokens?: unknown; completion_tokens?: unknown } } | null)?.usage;
  const inputTokens = count(usage?.prompt_tokens);
  const outputTokens = count(usage?.completion_tokens);
  if (inputTokens === null || outputTokens === null) return null;
  return { inputTokens, outputTokens };
}

type Message = { content?: unknown };

function textLength(content: unknown): number {
  return typeof content === "string" ? content.length : 0;
}

/** Provider numbers when present, otherwise a flagged estimate from text lengths. Text is never kept. */
export function measureUsage(response: unknown, messages: readonly Message[]): MeasuredUsage {
  const reported = reportedUsage(response);
  if (reported) return { ...reported, isEstimate: false };

  const promptChars = messages.reduce((sum, message) => sum + textLength(message.content), 0);
  const choices = (response as { choices?: { message?: Message }[] } | null)?.choices;
  const completionChars = textLength(choices?.[0]?.message?.content);
  return {
    inputTokens: estimateTokens("x".repeat(promptChars)),
    outputTokens: estimateTokens("x".repeat(completionChars)),
    isEstimate: true,
  };
}
