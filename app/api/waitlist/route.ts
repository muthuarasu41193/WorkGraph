import { handleWaitlist } from "@/lib/waitlist/handle";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return handleWaitlist(request);
}
