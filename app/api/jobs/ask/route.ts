import { handleAskRequest } from "@/lib/job-ask/handle"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 30

export async function POST(request: Request) {
  return handleAskRequest(request)
}
