import { handleSighting } from "@/lib/questions/contribute-handle";

export const dynamic = "force-dynamic";

/** "I got this too". Waits for staff approval. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handleSighting(request, (await params).id);
}
