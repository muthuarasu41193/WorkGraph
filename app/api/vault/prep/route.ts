import { handlePrep } from "@/lib/vault/prep-handle";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function PUT(request: Request) {
  return handlePrep(request);
}
