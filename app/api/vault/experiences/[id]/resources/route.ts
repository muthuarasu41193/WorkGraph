import { NextResponse } from "next/server";

import { getSessionUser } from "@/lib/auth/session-server";
import { handleSaveResources } from "@/lib/vault/resources";
import { resourceStore } from "@/lib/vault/resources-store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const [{ id }, user, body] = await Promise.all([
    context.params,
    getSessionUser(),
    request.json().catch(() => null),
  ]);
  const result = await handleSaveResources({
    userId: user?.id ?? null,
    store: user ? await resourceStore() : null,
    experienceId: id,
    body,
  });
  return NextResponse.json(result.body, { status: result.status });
}
