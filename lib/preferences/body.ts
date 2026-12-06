export const MAX_PREFERENCE_BODY_BYTES = 32 * 1024;

export type LimitedJson = { ok: true; body: unknown } | { ok: false; status: 400 | 413 | 415 };

/** Reads a small JSON body. Refuses a large one before and while reading it. */
export async function readLimitedJson(request: Request, maxBytes = MAX_PREFERENCE_BODY_BYTES): Promise<LimitedJson> {
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) {
    return { ok: false, status: 415 };
  }
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(declared) && declared > maxBytes) return { ok: false, status: 413 };

  const reader = request.body?.getReader();
  if (!reader) return { ok: false, status: 400 };
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return { ok: false, status: 413 };
    }
    chunks.push(value);
  }
  try {
    return { ok: true, body: JSON.parse(Buffer.concat(chunks).toString("utf8")) };
  } catch {
    return { ok: false, status: 400 };
  }
}
