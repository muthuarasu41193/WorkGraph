import { handleProofread } from "@/lib/vault/proofread-handle";

export const dynamic = "force-dynamic";

/** Closed unless GUIDE_PROOFREAD_ENABLED=true. */
export async function POST(request: Request) {
  return handleProofread(request);
}
