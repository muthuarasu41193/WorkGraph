import Link from "next/link";

import { CompanyLogo } from "@/components/jobs/CompanyLogo";
import CopyShareLink from "@/components/vault/CopyShareLink";
import { GuideBody } from "@/components/vault/guide/GuideBody";
import type { GuideAi, GuidePrep } from "@/components/vault/guide/GuideRound";
import { GuideLocked } from "@/components/vault/guide/GuideLocked";
import { GuideFactList, GuidePreparation, type GuideFact } from "@/components/vault/guide/GuideOverview";
import { GuideReviews } from "@/components/vault/guide/GuideReviews";
import { VaultEvidenceLabelChips } from "@/components/vault/VaultEvidenceLabels";
import VaultExperienceCard from "@/components/vault/VaultExperienceCard";
import VaultFreshness from "@/components/vault/VaultFreshness";
import VaultRefundForm from "@/components/vault/VaultRefundForm";
import VaultReportForm from "@/components/vault/VaultReportForm";
import { Badge } from "@/components/ui/badge";
import { formatInr } from "@/lib/billing/inr";
import {
  VAULT_DIFFICULTY_LABELS,
  VAULT_RESULT_LABELS,
  type VaultExperience,
  type VaultExperienceListItem,
  type VaultReview,
} from "@/lib/vault";
import { VAULT_EVIDENCE_LABELS_DISCLAIMER, type VaultEvidenceLabelPublic } from "@/lib/vault-evidence-labels";
import { formatInterviewMonthYear, type VaultFreshnessDisplay } from "@/lib/vault/freshness";
import type { GuideContent } from "@/lib/vault/guide-content";
import { GUIDE_TYPE_LABELS, type GuideType } from "@/lib/vault/price-bands";
import { buildGuideOverview, type LockedContents } from "@/lib/vault/reading";
import { factLabels, type GuideFacts } from "@/lib/vault/required-fields";
import type { ResourceLink } from "@/lib/vault/resources";
import { guidePath } from "@/lib/vault/share-links";

type Props = {
  experience: VaultExperience;
  preview: string;
  /** The open guide. Null while locked. */
  content: GuideContent | null;
  contents: LockedContents;
  /** The first part of round one, for guides with a free summary. */
  previewOpening?: string;
  guideType?: GuideType | null;
  facts?: GuideFacts | null;
  /** Empty unless the viewer has access. */
  resources?: ResourceLink[];
  /** How many seller links a locked guide holds. */
  resourceCount?: number;
  isOwner: boolean;
  buyingOpen?: boolean;
  initialReviews: VaultReview[];
  related: VaultExperienceListItem[];
  isLoggedIn: boolean;
  evidenceLabels: VaultEvidenceLabelPublic[];
  freshness: VaultFreshnessDisplay;
  canReview: boolean;
  canRequestRefund: boolean;
  refundWindowDays: number;
  /** The reader's preparation marks, for an open guide. */
  prep?: GuidePrep;
  /** Set when the reader may use AI practice on this open guide. */
  ai?: GuideAi;
};

function headlineFacts(experience: VaultExperience, facts: GuideFacts | null, guideType: GuideType | null): GuideFact[] {
  const month = formatInterviewMonthYear(experience.interview_date);
  const list: [string, string | null | undefined][] = [
    ["Guide type", guideType ? GUIDE_TYPE_LABELS[guideType] : ""],
    ["Level", experience.level],
    ["Difficulty", experience.difficulty ? VAULT_DIFFICULTY_LABELS[experience.difficulty] : ""],
    ["Rounds", experience.rounds != null ? String(experience.rounds) : ""],
    ["Outcome", experience.result ? VAULT_RESULT_LABELS[experience.result] : ""],
    ["Interview", month],
    ["About the interview", factLabels(facts, { all: true }).join(", ")],
    ["Skills", experience.skills.join(", ")],
  ];
  return list.flatMap(([label, value]) => (value ? [{ label, value }] : []));
}

export default function VaultExperienceDetail({
  experience,
  preview,
  content,
  contents,
  previewOpening = "",
  guideType = null,
  facts = null,
  resources = [],
  resourceCount = 0,
  isOwner,
  buyingOpen = true,
  initialReviews,
  related,
  isLoggedIn,
  evidenceLabels,
  freshness,
  canReview,
  canRequestRefund,
  refundWindowDays,
  prep,
  ai,
}: Props) {
  const lastConfirmed = freshness.lastConfirmedLabel ?? "Confirmation date not available";
  const live = experience.status === "published" && !experience.removed_at;

  return (
    <article className="space-y-8">
      <header className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <CompanyLogo company={experience.company} size="lg" />
            <div className="min-w-0">
              <h1 className="text-role-title text-ink [overflow-wrap:anywhere]">{experience.company}</h1>
              <p className="text-role-body-lg text-ink-muted [overflow-wrap:anywhere]">{experience.role}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isOwner && live ? <CopyShareLink path={guidePath(experience.id)} /> : null}
            <Badge className="px-3 py-1 text-base">
              {experience.price_inr > 0 ? `${formatInr(experience.price_inr)} + GST` : "Free"}
            </Badge>
          </div>
        </div>

        <p className="text-role-body text-ink">{preview || "No preview available."}</p>
        <GuideFactList facts={headlineFacts(experience, facts, guideType)} />
        <VaultFreshness lastConfirmedLabel={lastConfirmed} stale={freshness.stale} staleLabel={freshness.staleLabel} />

        {experience.status !== "published" && experience.published_at && !experience.removed_at ? (
          <p className="text-sm text-caution" role="status">
            This guide is no longer on sale. People who bought it can still read it.
          </p>
        ) : null}
        <VaultEvidenceLabelChips labels={evidenceLabels} />
        <p className="text-role-caption text-ink-muted">{VAULT_EVIDENCE_LABELS_DISCLAIMER}</p>
        {experience.removed_at ? (
          <p className="text-sm text-caution" role="status">
            This guide was removed from the marketplace. Existing purchaser access is under review. Refund requests are
            available separately when eligible.
          </p>
        ) : null}
      </header>

      {content ? (
        <>
          <GuidePreparation overview={buildGuideOverview(content.rounds)} />
          <GuideBody content={content} resources={resources} prep={prep} ai={ai} />
        </>
      ) : (
        <GuideLocked
          experience={experience}
          contents={contents}
          lastConfirmed={lastConfirmed}
          opening={previewOpening}
          resourceCount={resourceCount}
          buyingOpen={buyingOpen}
          isLoggedIn={isLoggedIn}
        />
      )}

      <GuideReviews
        experienceId={experience.id}
        initialReviews={initialReviews}
        storedRating={experience.avg_rating}
        canReview={canReview}
        isLoggedIn={isLoggedIn}
      />

      <VaultRefundForm
        experienceId={experience.id}
        isLoggedIn={isLoggedIn}
        canRequest={canRequestRefund}
        windowDays={refundWindowDays}
      />

      {related.length > 0 ? (
        <section aria-labelledby="related-heading" className="space-y-4">
          <h2 id="related-heading" className="text-role-subheading text-ink">
            Related experiences
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2">
            {related.map((exp) => (
              <li key={exp.id}>
                <VaultExperienceCard experience={exp} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <VaultReportForm experienceId={experience.id} isLoggedIn={isLoggedIn} />

      <p className="text-center text-sm text-muted-foreground">
        <Link href="/interview-vault" className="inline-flex min-h-11 items-center text-primary underline-offset-4 hover:underline">
          ← Back to marketplace
        </Link>
      </p>
    </article>
  );
}
