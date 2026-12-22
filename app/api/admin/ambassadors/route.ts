import { handleAmbassadorDecision } from "@/lib/growth/ambassador-handle";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return handleAmbassadorDecision(request);
}
