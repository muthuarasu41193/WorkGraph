/** Says which user and feature an AI call is for, without passing them through every function. */
import { AsyncLocalStorage } from "node:async_hooks";

export type AiContext = { userId: string | null; feature: string };

const storage = new AsyncLocalStorage<AiContext>();

export function runWithAiContext<T>(context: AiContext, run: () => Promise<T>): Promise<T> {
  return storage.run(context, run);
}

export function currentAiContext(): AiContext {
  return storage.getStore() ?? { userId: null, feature: "unattributed" };
}
