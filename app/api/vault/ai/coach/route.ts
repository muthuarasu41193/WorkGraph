import { handleAiCoach } from "@/lib/vault/ai-handle";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export function POST(request: Request) {
  return handleAiCoach(request);
}
