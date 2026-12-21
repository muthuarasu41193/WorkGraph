import { handlePracticeFeedback } from "@/lib/questions/practice-handle";

export const dynamic = "force-dynamic";

/** Feedback on a typed answer. Capped per month; the cost is recorded per user. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return handlePracticeFeedback(request, (await params).id);
}
