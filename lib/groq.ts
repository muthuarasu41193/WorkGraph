import Groq from "groq-sdk";

/** Groq retired the previous Llama model for free and developer accounts on 16 August 2026. */
export const GROQ_MODEL = "openai/gpt-oss-120b";

/**
 * Shared request settings. This model reasons before it answers, and the output
 * budget has to cover both, so every call states one. Reasoning text is not returned.
 */
export function groqCompletionSettings(maxCompletionTokens: number) {
  return {
    model: GROQ_MODEL,
    reasoning_effort: "low" as const,
    include_reasoning: false,
    max_completion_tokens: maxCompletionTokens,
  };
}

export function getGroqClient() {
  const groqApiKey = process.env.GROQ_API_KEY;
  if (!groqApiKey) {
    throw new Error("Missing required environment variable: GROQ_API_KEY");
  }

  return new Groq({
    apiKey: groqApiKey,
  });
}

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY ?? "missing-groq-api-key",
});

export default groq;
