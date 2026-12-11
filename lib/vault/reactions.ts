import { z } from "zod";

import { logRouteError } from "../security/log";

export type ReactionKind = "bookmark" | "helpful";

export type ReactionStore = {
  add(kind: ReactionKind, userId: string, experienceId: string): Promise<void>;
  remove(kind: ReactionKind, userId: string, experienceId: string): Promise<void>;
  /** Which of these guides the user has marked. */
  mine(kind: ReactionKind, userId: string, experienceIds: string[]): Promise<string[]>;
  helpfulCounts(experienceIds: string[]): Promise<{ experienceId: string; count: number }[]>;
};

export type ReactionState = Record<string, { bookmarked: boolean; helpful: boolean; helpfulCount: number }>;

const idField = z.string().uuid();
const bodyShape = z.object({ kind: z.enum(["bookmark", "helpful"]) }).strict();

const reply = (status: number, body: Record<string, unknown>) => ({ status, body });

export async function handleReaction(input: {
  userId: string | null;
  store: ReactionStore | null;
  experienceId: string;
  on: boolean;
  body: unknown;
}): Promise<{ status: number; body: Record<string, unknown> }> {
  if (!input.userId) return reply(401, { ok: false, error: "Sign in to save guides." });
  if (!input.store) return reply(503, { ok: false, error: "This is not available right now." });
  const id = idField.safeParse(input.experienceId);
  const body = bodyShape.safeParse(input.body);
  if (!id.success || !body.success) return reply(400, { ok: false, error: "That request is not valid." });
  try {
    if (input.on) await input.store.add(body.data.kind, input.userId, id.data);
    else await input.store.remove(body.data.kind, input.userId, id.data);
    return reply(200, { ok: true });
  } catch (error) {
    logRouteError("api/vault/reactions", error);
    return reply(500, { ok: false, error: "Could not save that. Please try again." });
  }
}

/** Never throws: a page must still render if reactions cannot be read. */
export async function loadReactionState(
  store: ReactionStore,
  userId: string | null,
  experienceIds: string[],
): Promise<ReactionState> {
  if (experienceIds.length === 0) return {};
  try {
    const [saved, helped, counts] = await Promise.all([
      userId ? store.mine("bookmark", userId, experienceIds) : ([] as string[]),
      userId ? store.mine("helpful", userId, experienceIds) : ([] as string[]),
      store.helpfulCounts(experienceIds),
    ]);
    const countById = new Map(counts.map((row) => [row.experienceId, row.count]));
    return Object.fromEntries(
      experienceIds.map((id) => [
        id,
        { bookmarked: saved.includes(id), helpful: helped.includes(id), helpfulCount: countById.get(id) ?? 0 },
      ]),
    );
  } catch (error) {
    logRouteError("vault/reactions", error);
    return {};
  }
}
