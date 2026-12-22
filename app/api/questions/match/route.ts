import { handleJobMatch } from "@/lib/questions/match/handle";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Questions for a pasted job description. Signed-in only; the description is not saved. */
export async function POST(request: Request) {
  return handleJobMatch(request);
}
