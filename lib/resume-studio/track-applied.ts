/**
 * "I applied": puts the job in the tracker as applied, with the resume copy that was sent.
 * It reuses the row left by "Save" when there is one, so a job is never in the tracker twice.
 */
export type TrackInput = {
  jobId: string;
  company: string;
  role: string;
  jobUrl: string | null;
  documentId: string | null;
};

export type TrackOutcome = "created" | "moved" | "linked" | "failed";

type TrackedRow = { id: string; job_id: string | null; status: string; resume_document_id: string | null };

const JSON_HEADERS = { "Content-Type": "application/json" };

async function findRow(fetchFn: typeof fetch, jobId: string): Promise<TrackedRow | null | "failed"> {
  const res = await fetchFn("/api/applications", { credentials: "include", cache: "no-store" });
  if (!res.ok) return "failed";
  const data = (await res.json()) as { applications?: TrackedRow[] };
  return (data.applications ?? []).find((row) => row.job_id === jobId) ?? null;
}

export async function trackApplied(fetchFn: typeof fetch, input: TrackInput): Promise<TrackOutcome> {
  try {
    const row = await findRow(fetchFn, input.jobId);
    if (row === "failed") return "failed";

    if (!row) {
      const res = await fetchFn("/api/applications", {
        method: "POST",
        credentials: "include",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          company: input.company,
          role: input.role,
          status: "applied",
          job_url: input.jobUrl,
          job_id: input.jobId,
          resume_document_id: input.documentId,
        }),
      });
      return res.ok ? "created" : "failed";
    }

    // Only a saved job moves to applied. A job already further along keeps its stage.
    const patch: Record<string, unknown> = {};
    if (row.status === "saved") patch.status = "applied";
    if (input.documentId && row.resume_document_id !== input.documentId) patch.resume_document_id = input.documentId;
    if (Object.keys(patch).length === 0) return "linked";
    const res = await fetchFn(`/api/applications/${encodeURIComponent(row.id)}`, {
      method: "PATCH",
      credentials: "include",
      headers: JSON_HEADERS,
      body: JSON.stringify(patch),
    });
    if (!res.ok) return "failed";
    return row.status === "saved" ? "moved" : "linked";
  } catch {
    return "failed";
  }
}
