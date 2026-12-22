import { handleReminderConsent } from "@/lib/growth/reminder-handle";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return handleReminderConsent(request);
}
