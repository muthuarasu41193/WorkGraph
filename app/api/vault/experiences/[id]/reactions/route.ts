import { NextResponse } from "next/server";

import { getSessionUser } from "@/lib/auth/session-server";
import { handleReaction } from "@/lib/vault/reactions";
import { reactionStore } from "@/lib/vault/reactions-store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type RouteContext = { params: Promise<{ id: string }> };

async function react(request: Request, context: RouteContext, on: boolean) {
  const [{ id }, user, body] = await Promise.all([
    context.params,
    getSessionUser(),
    request.json().catch(() => null),
  ]);
  const result = await handleReaction({
    userId: user?.id ?? null,
    store: user ? await reactionStore() : null,
    experienceId: id,
    on,
    body,
  });
  return NextResponse.json(result.body, { status: result.status });
}

export function PUT(request: Request, context: RouteContext) {
  return react(request, context, true);
}

export function DELETE(request: Request, context: RouteContext) {
  return react(request, context, false);
}
