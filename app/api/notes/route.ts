import { noteCreateSchema } from "@/lib/notes/schema";
import { withNotes } from "@/lib/notes/server";
import { parseJsonBody } from "@/lib/validation";

export const dynamic = "force-dynamic";

export function GET() {
  return withNotes((store) => store.list());
}

export function POST(request: Request) {
  return withNotes(async (store) => store.create(noteCreateSchema.parse(await parseJsonBody(request, noteCreateSchema))), 201);
}
