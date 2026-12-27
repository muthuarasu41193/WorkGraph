import { handleMockAnswer } from "@/lib/vault/ai-handle";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handleMockAnswer(request, (await params).id);
}
