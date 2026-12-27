/** PUT /api/vault/prep. */
import { NextResponse } from "next/server";

import { isSameOrigin } from "@/lib/admin/route-helpers";
import { getSessionUser, type SessionUser } from "@/lib/auth/session-server";
import { isMissingRelationError } from "@/lib/db/missing-relation";
import { checkRateLimit } from "@/lib/hidden-opportunities/rate-limit";
import { recordEvent } from "@/lib/metrics/record";
import { logRouteError } from "@/lib/security/log";

import { prepSchema, savePrep, type SavePrepDeps } from "./prep";

/** Comfortably above the longest note in any script. */
const MAX_BODY_BYTES = 20_000;
/** Far above what reading a guide sends; stops a script before it reaches the database. */
const BURST = { limit: 60, windowMs: 60_000 };

export type PrepRouteDeps = Partial<SavePrepDeps> & {
  getUser?: () => Promise<Pick<SessionUser, "id"> | null>;
  track?: typeof recordEvent;
};

function answer(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

async function productionDeps(deps: PrepRouteDeps): Promise<SavePrepDeps | null> {
  if (deps.store && deps.canOpen) return { store: deps.store, canOpen: deps.canOpen, now: deps.now };
  const server = await import("./prep-server");
  const store = server.supabasePrepStore();
  return store ? { store, canOpen: server.canOpenForUser } : null;
}

export async function handlePrep(request: Request, deps: PrepRouteDeps = {}): Promise<NextResponse> {
  if (!isSameOrigin(request)) return answer({ ok: false, error: "Not allowed." }, 403);
  try {
    const user = await (deps.getUser ?? getSessionUser)();
    if (!user) return answer({ ok: false, error: "Sign in to save your preparation." }, 401);
    if (!checkRateLimit(`vault-prep:${user.id}`, BURST).allowed) {
      return answer({ ok: false, error: "Too many changes. Please wait a moment." }, 429);
    }
    if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
      return answer({ ok: false, error: "That note is too long." }, 413);
    }
    const body = prepSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return answer({ ok: false, error: "That request is not valid." }, 400);

    const ready = await productionDeps(deps);
    if (!ready) return answer({ ok: false, error: "My preparation is not set up yet." }, 503);
    const result = await savePrep(user.id, body.data, ready);
    if (result.state === "locked") return answer({ ok: false, error: "Open this question first." }, 403);
    if (body.data.status === "done") {
      await (deps.track ?? recordEvent)("vault_question_done", user.id, { kind: body.data.kind });
    }
    return answer({ ok: true }, 200);
  } catch (error) {
    if (isMissingRelationError(error)) return answer({ ok: false, error: "My preparation is not set up yet." }, 503);
    logRouteError("vault/prep", error);
    return answer({ ok: false, error: "Could not save that. Please try again." }, 500);
  }
}
