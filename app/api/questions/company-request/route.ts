import { handleCompanyRequest } from "@/lib/questions/contribute-handle";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return handleCompanyRequest(request);
}
