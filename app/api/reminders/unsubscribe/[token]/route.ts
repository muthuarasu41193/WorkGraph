import { handleUnsubscribe } from "@/lib/growth/reminder-handle";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  return handleUnsubscribe(request, (await params).token);
}
