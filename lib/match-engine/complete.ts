import type { ZodType } from "zod";

import { GROQ_MODEL } from "../groq";
import { trackedChatCompletion } from "../ai/track";
import { parseAssistantJsonObject } from "../parseAssistantJson";

/** One model call. Injectable so tests never touch the network. */
export type Complete = (args: { system: string; user: string }) => Promise<string>;

/** The model failed, or twice returned something that does not match the schema. Never carries resume or posting text. */
export class ModelOutputError extends Error {
  constructor() {
    super("model_output_invalid");
    this.name = "ModelOutputError";
  }
}

export const MODEL_NAME = GROQ_MODEL;

export const groqComplete: Complete = async ({ system, user }) => {
  const response = await trackedChatCompletion({
    model: GROQ_MODEL,
    temperature: 0,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  });
  return response.choices[0]?.message?.content ?? "{}";
};

const ATTEMPTS = 2;

/** Call, parse and validate. One retry, then ModelOutputError. */
export async function completeJson<T>(
  complete: Complete,
  args: { system: string; user: string },
  schema: ZodType<T>,
): Promise<T> {
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    try {
      const parsed = schema.safeParse(parseAssistantJsonObject(await complete(args)));
      if (parsed.success) return parsed.data;
    } catch {
      // Network error or unparseable JSON: fall through to the retry.
    }
  }
  throw new ModelOutputError();
}
