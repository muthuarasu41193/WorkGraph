import { getSessionUser } from "@/lib/auth/session-server";
import { readLimitedJson } from "@/lib/preferences/body";
import { handleCreateCopy } from "@/lib/resume-studio/copy-handler";
import { respond, resumeStudioServer } from "@/lib/resume-studio/server";
import { resolveAuthenticatedUserId } from "@/lib/security/session-identity";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** The body is one job id. */
const BODY_LIMIT_BYTES = 4 * 1024;

export async function POST(request: Request) {
  const userId = resolveAuthenticatedUserId(await getSessionUser(request));
  const server = await resumeStudioServer();
  // Sign-in is checked first so an anonymous caller never has a body read.
  if (!userId) return respond(await handleCreateCopy({ ...server, userId, body: null }));
  const read = await readLimitedJson(request, BODY_LIMIT_BYTES);
  if (!read.ok) {
    return respond({ status: read.status, body: { ok: false, error: "Send a JSON body with the job id." } });
  }
  return respond(await handleCreateCopy({ ...server, userId, body: read.body }));
}
