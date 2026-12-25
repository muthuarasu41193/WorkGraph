import { handleContact } from "@/lib/waitlist/handle";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return handleContact(request);
}
