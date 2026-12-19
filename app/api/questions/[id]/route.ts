import { handleQuestionUnlock, handleQuestionView } from "@/lib/questions/handle";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Context) {
  return handleQuestionView((await params).id);
}

/** Opens a question, using one of the month's free unlocks when the person has no Pass. */
export async function POST(request: Request, { params }: Context) {
  return handleQuestionUnlock(request, (await params).id);
}
