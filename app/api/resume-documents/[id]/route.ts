import { getSessionUser } from "@/lib/auth/session-server";
import { readLimitedJson } from "@/lib/preferences/body";
import { handleGetDocument, handlePutDocument } from "@/lib/resume-studio/handlers";
import { RESUME_BODY_LIMIT_BYTES, respond, resumeStudioServer } from "@/lib/resume-studio/server";
import { resolveAuthenticatedUserId } from "@/lib/security/session-identity";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  const userId = resolveAuthenticatedUserId(await getSessionUser(request));
  const { id } = await params;
  const { store } = await resumeStudioServer();
  return respond(await handleGetDocument({ userId, store, id }));
}

export async function PUT(request: Request, { params }: Context) {
  const userId = resolveAuthenticatedUserId(await getSessionUser(request));
  const { id } = await params;
  // Sign-in is checked first so an anonymous caller never has a body read.
  if (!userId) return respond(await handlePutDocument({ userId, store: null, id, body: null }));
  const read = await readLimitedJson(request, RESUME_BODY_LIMIT_BYTES);
  if (!read.ok) {
    return respond({
      status: read.status,
      body: { ok: false, error: "Send a JSON body with your resume changes." },
    });
  }
  const { store } = await resumeStudioServer();
  return respond(await handlePutDocument({ userId, store, id, body: read.body }));
}
