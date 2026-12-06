import { getSessionUser } from "@/lib/auth/session-server";
import { handleListDocuments } from "@/lib/resume-studio/handlers";
import { respond, resumeStudioServer } from "@/lib/resume-studio/server";
import { resolveAuthenticatedUserId } from "@/lib/security/session-identity";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const userId = resolveAuthenticatedUserId(await getSessionUser(request));
  const { store } = await resumeStudioServer();
  return respond(await handleListDocuments({ userId, store }));
}
