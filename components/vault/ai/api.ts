/** Calls to /api/vault/ai from the browser. */
export type AiResponse<T> = ({ ok: true } & T) | { ok: false; error: string; upgrade?: boolean; status: number };

export async function postAi<T>(path: string, body: unknown): Promise<AiResponse<T>> {
  try {
    const response = await fetch(`/api/vault/ai/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = (await response.json().catch(() => null)) as
      | (Record<string, unknown> & { error?: string; message?: string; upgrade?: boolean })
      | null;
    if (response.ok && json) return { ...(json as T), ok: true };
    return {
      ok: false,
      status: response.status,
      error: json?.error ?? "Could not do that. Try again shortly.",
      upgrade: json?.upgrade,
    };
  } catch {
    return { ok: false, status: 0, error: "Network problem. Try again." };
  }
}
