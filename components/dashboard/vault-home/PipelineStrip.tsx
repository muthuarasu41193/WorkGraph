import Link from "next/link";

import type { PipelineStage } from "@/lib/home-workspace";

export type PipelineSummary = { stages: PipelineStage[]; followUps: number };

export function PipelineStrip({ pipeline }: { pipeline: PipelineSummary | null }) {
  return (
    <section aria-labelledby="pipeline-heading">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 id="pipeline-heading" className="text-role-subheading">Job applications</h2>
        <Link href="/tracker" className="inline-flex min-h-11 items-center text-role-body font-medium text-accent">Open tracker</Link>
      </div>
      {pipeline ? (
        <>
          <ul className="grid grid-cols-5 overflow-hidden rounded-card border border-hairline bg-surface-raised">
            {pipeline.stages.map((stage) => (
              <li key={stage.status} className="border-r border-hairline px-1 py-3 text-center last:border-r-0">
                <span className="block text-role-title text-ink">{stage.count}</span>
                <span className="block text-role-caption text-ink-muted">{stage.label}</span>
              </li>
            ))}
          </ul>
          {pipeline.followUps > 0 ? (
            <p className="mt-2 text-role-body-small text-ink">
              {pipeline.followUps === 1 ? "1 application needs" : `${pipeline.followUps} applications need`} a follow-up.
            </p>
          ) : null}
        </>
      ) : (
        <p className="rounded-card border border-hairline bg-surface-raised px-4 py-4 text-role-body text-ink-muted">Your applications could not be loaded.</p>
      )}
    </section>
  );
}
