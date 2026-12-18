import type { Application } from "./applications";

export const PIPELINE_STAGES = [
  { status: "saved", label: "Saved" },
  { status: "applied", label: "Applied" },
  { status: "screening", label: "Screening" },
  { status: "interview", label: "Interview" },
  { status: "offer", label: "Offer" },
] as const;

export type PipelineStage = { status: string; label: string; count: number };

export function pipelineStages(applications: ReadonlyArray<Pick<Application, "status">>): PipelineStage[] {
  return PIPELINE_STAGES.map(({ status, label }) => ({
    status,
    label,
    count: applications.filter((row) => row.status === status).length,
  }));
}
