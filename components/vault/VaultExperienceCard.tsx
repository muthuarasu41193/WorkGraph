"use client";

import { CompanyLogo } from "@/components/jobs/CompanyLogo";
import { formatInr } from "@/lib/billing/inr";
import Link from "next/link";
import { Lock, Star } from "lucide-react";
import { iconClass } from "@/lib/icon-styles";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { VaultEvidenceLabelChips } from "@/components/vault/VaultEvidenceLabels";
import VaultFreshness from "@/components/vault/VaultFreshness";
import {
  VAULT_DIFFICULTY_LABELS,
  VAULT_RESULT_LABELS,
  type VaultExperienceListItem,
} from "@/lib/vault";
import { factLabels } from "@/lib/vault/required-fields";
import { formatInterviewMonthYear, vaultFreshnessDisplay } from "@/lib/vault/freshness";
import { cn } from "@/lib/utils";

type Props = {
  experience: VaultExperienceListItem;
  className?: string;
};

export default function VaultExperienceCard({ experience, className }: Props) {
  const preview = experience.preview;
  const rating = experience.avg_rating;
  const evidenceLabels = experience.evidence_labels ?? [];
  const interviewMonthYear = formatInterviewMonthYear(experience.interview_date);
  const freshness = vaultFreshnessDisplay({
    updatedAt: experience.updated_at,
    contentConfirmedAt: experience.content_confirmed_at ?? experience.published_at,
  });

  return (
    <Link href={`/interview-vault/${experience.id}`} className={cn("group block", className)}>
      <Card className="h-full transition-shadow hover:shadow-md">
        <CardContent className="flex h-full flex-col p-4">
          <div className="flex items-start justify-between gap-2">
            <CompanyLogo company={experience.company} />
            <div className="min-w-0 flex-1">
              <h2 className="truncate font-semibold group-hover:text-primary">{experience.company}</h2>
              <p className="truncate text-sm text-muted-foreground">{experience.role}</p>
              {experience.level ? (
                <p className="mt-0.5 text-xs text-muted-foreground">{experience.level}</p>
              ) : null}
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <Badge variant="secondary">{formatInr(experience.price_inr)}</Badge>
              <Lock className={iconClass("inline", "text-muted-foreground")} aria-hidden />
            </div>
          </div>

          <div className="mt-2 flex flex-wrap gap-1.5">
            {experience.interview_round ? (
              <Badge variant="outline">{experience.interview_round}</Badge>
            ) : null}
            {experience.difficulty ? (
              <Badge variant="outline">{VAULT_DIFFICULTY_LABELS[experience.difficulty]}</Badge>
            ) : null}
            {experience.rounds != null ? (
              <Badge variant="outline">{experience.rounds} rounds</Badge>
            ) : null}
            {interviewMonthYear ? <Badge variant="outline">{interviewMonthYear}</Badge> : null}
            {experience.result ? (
              <Badge variant="outline">{VAULT_RESULT_LABELS[experience.result]}</Badge>
            ) : null}
            {factLabels(experience.facts).map((label) => (
              <Badge key={label} variant="outline">
                {label}
              </Badge>
            ))}
            {experience.skills.slice(0, 3).map((skill) => (
              <Badge key={skill} variant="outline">
                {skill}
              </Badge>
            ))}
          </div>

          <VaultFreshness
            className="mt-2"
            lastConfirmedLabel={freshness.lastConfirmedLabel ?? experience.last_confirmed_label}
            stale={freshness.stale || experience.stale}
            staleLabel={freshness.staleLabel ?? experience.stale_label}
          />

          {evidenceLabels.length > 0 ? (
            <div className="mt-2">
              <VaultEvidenceLabelChips labels={evidenceLabels} showExplainer={false} />
            </div>
          ) : null}

          {preview ? (
            <p className="mt-3 line-clamp-3 flex-1 text-sm text-muted-foreground">{preview}</p>
          ) : (
            <p className="mt-3 flex-1 text-sm italic text-muted-foreground">Preview available after opening</p>
          )}

          <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              {rating != null ? (
                <>
                  <Star className={iconClass("inline", "fill-caution text-caution")} />
                  {rating.toFixed(1)}
                </>
              ) : (
                "No ratings yet"
              )}
            </span>
            <span>{experience.sales_count} sold</span>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
