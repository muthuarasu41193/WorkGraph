import { handleDebrief } from "@/lib/questions/contribute-handle";

export const dynamic = "force-dynamic";

/** Private until a staff member approves it. Closed unless QUESTION_CONTRIBUTIONS_ENABLED=true. */
export async function POST(request: Request) {
  return handleDebrief(request);
}
