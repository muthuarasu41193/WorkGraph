import { getSessionUser } from "@/lib/auth/session-server";
import { handleEnsureBase } from "@/lib/resume-studio/handlers";
import { respond, resumeStudioServer } from "@/lib/resume-studio/server";
import { resolveAuthenticatedUserId } from "@/lib/security/session-identity";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Creates the base resume from the profile once; calling it again returns the same document. No body is read. */
export async function POST(request: Request) {
  const userId = resolveAuthenticatedUserId(await getSessionUser(request));
  const { store, loadSeedSources } = await resumeStudioServer();
  return respond(await handleEnsureBase({ userId, store, loadSeedSources }));
}
