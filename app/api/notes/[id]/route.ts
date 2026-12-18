import { noteIdSchema, noteUpdateSchema } from "@/lib/notes/schema";
import { withNotes } from "@/lib/notes/server";
import { parseJsonBody, parseWithSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

export function PATCH(request: Request, context: RouteContext) {
  return withNotes(async (store) => {
    const id = parseWithSchema(noteIdSchema, (await context.params).id);
    return store.update(id, await parseJsonBody(request, noteUpdateSchema));
  });
}

export function DELETE(_request: Request, context: RouteContext) {
  return withNotes(async (store) => store.remove(parseWithSchema(noteIdSchema, (await context.params).id)));
}
