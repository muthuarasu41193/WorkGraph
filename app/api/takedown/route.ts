import { handleTakedown } from "@/lib/questions/contribute-handle";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return handleTakedown(request);
}
