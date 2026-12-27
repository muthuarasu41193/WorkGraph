import { handleVaultLink } from "@/lib/vault/link-events";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function POST(request: Request) {
  return handleVaultLink(request);
}
