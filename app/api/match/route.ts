import { handleMatchRequest } from "@/lib/match-engine/handle";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** Two Groq calls at most (extract and rate), each with one retry. */
export const maxDuration = 60;

export async function POST(request: Request) {
  return handleMatchRequest(request);
}
