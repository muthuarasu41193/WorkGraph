import { handleListSaved, handleSaveJob, handleUnsaveJob } from "@/lib/saved-jobs/handlers";
import { respond, runWithBody, savedJobsStore, sessionUserId } from "@/lib/saved-jobs/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const userId = await sessionUserId(request);
  return respond(await handleListSaved({ userId, store: userId ? await savedJobsStore() : null }));
}

export async function PUT(request: Request) {
  return runWithBody(request, handleSaveJob);
}

export async function DELETE(request: Request) {
  return runWithBody(request, handleUnsaveJob);
}
