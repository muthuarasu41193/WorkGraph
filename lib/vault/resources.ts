/**
 * Links a seller attaches to a guide (videos, documents). Only the seller and
 * verified buyers can read them: row-level security on vault_guide_resources.
 */
import { z } from "zod";

import { logRouteError } from "../security/log";
import { isOffPlatformLink } from "./off-platform";

export const MAX_RESOURCES = 10;

export type ResourceLink = { title: string; url: string };

export type ResourceStore = {
  sellerOf(experienceId: string): Promise<string | null>;
  save(experienceId: string, sellerId: string, links: ResourceLink[]): Promise<void>;
};

/** https only: no script or data addresses, and no login hidden in the address. */
function isSafeLink(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

const linkShape = z
  .object({
    title: z.string().trim().min(1).max(120),
    url: z
      .string()
      .trim()
      .max(2000)
      .refine((url) => isSafeLink(url) && !isOffPlatformLink(url)),
  })
  .strict();
const listShape = z.array(linkShape).max(MAX_RESOURCES);
const idShape = z.string().uuid();

export function parseResourceLinks(value: unknown): ResourceLink[] | null {
  const parsed = listShape.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** Stored links a reader may see. A seller can write rows directly, so reading checks again. */
export function visibleResourceLinks(value: unknown): ResourceLink[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, MAX_RESOURCES).flatMap((item) => {
    const parsed = linkShape.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}

function hasOffPlatformLink(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.some((item: { url?: unknown } | null) => isOffPlatformLink(String(item?.url ?? "").trim()))
  );
}

const reply = (status: number, body: Record<string, unknown>) => ({ status, body });

export async function handleSaveResources(input: {
  userId: string | null;
  store: ResourceStore | null;
  experienceId: string;
  body: unknown;
}): Promise<{ status: number; body: Record<string, unknown> }> {
  if (!input.userId) return reply(401, { ok: false, error: "Sign in to edit your guide." });
  if (!input.store) return reply(503, { ok: false, error: "This is not available right now." });
  const id = idShape.safeParse(input.experienceId);
  const submitted = (input.body as { links?: unknown } | null)?.links;
  if (hasOffPlatformLink(submitted)) {
    return reply(400, {
      ok: false,
      error: "Links to contact, booking or payment sites are not allowed. Link only your videos and files.",
    });
  }
  const links = parseResourceLinks(submitted);
  if (!id.success || !links) {
    return reply(400, {
      ok: false,
      error: `Each link needs a title and an https:// address. Up to ${MAX_RESOURCES} links.`,
    });
  }
  try {
    if ((await input.store.sellerOf(id.data)) !== input.userId) {
      return reply(404, { ok: false, error: "Guide not found." });
    }
    await input.store.save(id.data, input.userId, links);
    return reply(200, { ok: true, links });
  } catch (error) {
    logRouteError("api/vault/resources", error);
    return reply(500, { ok: false, error: "Could not save your links. Please try again." });
  }
}
