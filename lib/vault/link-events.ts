/** POST /api/vault/events: which preparation suggestion was followed. The link's kind only. */
import { NextResponse } from "next/server";
import { z } from "zod";

import { isSameOrigin } from "@/lib/admin/route-helpers";
import { getSessionUser, type SessionUser } from "@/lib/auth/session-server";
import { checkRateLimit } from "@/lib/hidden-opportunities/rate-limit";
import { recordEvent } from "@/lib/metrics/record";
import { logRouteError } from "@/lib/security/log";

export const VAULT_LINKS = ["today", "job", "resume_topic", "tracker_interview"] as const;
export type VaultLink = (typeof VAULT_LINKS)[number];

const schema = z.object({ link: z.enum(VAULT_LINKS) }).strict();
const BURST = { limit: 30, windowMs: 60_000 };
const MAX_BODY_BYTES = 200;

export type LinkEventDeps = {
  getUser?: () => Promise<Pick<SessionUser, "id"> | null>;
  track?: typeof recordEvent;
};

const done = (status: number) => new NextResponse(null, { status });

export async function handleVaultLink(request: Request, deps: LinkEventDeps = {}): Promise<NextResponse> {
  if (!isSameOrigin(request)) return done(403);
  try {
    const user = await (deps.getUser ?? getSessionUser)();
    if (!user) return done(401);
    if (!checkRateLimit(`vault-link:${user.id}`, BURST).allowed) return done(429);
    if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return done(413);
    const body = schema.safeParse(await request.json().catch(() => null));
    if (!body.success) return done(400);
    await (deps.track ?? recordEvent)("vault_link_clicked", user.id, { link: body.data.link });
    return done(204);
  } catch (error) {
    logRouteError("vault/link-event", error);
    return done(500);
  }
}
