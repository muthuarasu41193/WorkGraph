import { handleImportSaved } from "@/lib/saved-jobs/handlers";
import { runWithBody } from "@/lib/saved-jobs/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  return runWithBody(request, handleImportSaved);
}
