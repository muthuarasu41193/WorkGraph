import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { BackLink } from "@/components/vault/BackLink";
import { GuideRound, roundAnchor, roundTitle } from "@/components/vault/guide/GuideRound";
import { GuideRoundNav } from "@/components/vault/guide/GuideRoundNav";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { REFERENCE_NOTICE, getReferenceGuide } from "@/lib/vault/reference-guides";

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const guide = getReferenceGuide((await params).slug);
  return {
    title: guide ? `${guide.role} (reference guide) | WorkGraph` : "Not found | WorkGraph",
    robots: { index: false, follow: true },
  };
}

export default async function ReferenceGuidePage({ params }: PageProps) {
  const guide = getReferenceGuide((await params).slug);
  if (!guide) notFound();

  return (
    <PageContainer width="reading">
    <article>
      <BackLink href="/interview-vault/reference">All reference guides</BackLink>
      <p role="note" className="mt-4 rounded-card border border-accent bg-accent-wash p-4 text-role-body text-ink">
        {REFERENCE_NOTICE}
      </p>

      <PageHeader
        className="mt-6"
        title={guide.role}
        description={`${guide.employer} · ${guide.level} · ${guide.skills.join(", ")}`}
      />
      <p className="mt-4 text-role-body-lg text-ink">{guide.summary}</p>

      <div className="mt-6 space-y-6">
        <GuideRoundNav
          sections={guide.rounds.map((round, index) => ({ id: roundAnchor(index), label: roundTitle(round.name, index) }))}
        />
        <p className="text-role-caption font-medium text-accent">Practice (WorkGraph)</p>
        {guide.rounds.map((round, index) => (
          <GuideRound key={round.name} round={round} index={index} />
        ))}
      </div>

      <section className="mt-6">
        <h2 className="text-role-subheading">How to prepare</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-role-body text-ink">
          {guide.prepare.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ul>
        <p className="mt-4 text-role-body text-ink">
          <strong>Tip:</strong> {guide.tip}
        </p>
      </section>

      <p className="mt-8 rounded-card border border-hairline bg-surface-raised p-4 text-role-body text-ink">
        For detailed interview guides from real candidates, including any videos and files they add,{" "}
        <Link href="/interview-vault" className="text-accent underline">
          browse the Interview Vault
        </Link>{" "}
        and purchase a guide.
      </p>

      <p className="mt-8 border-t border-hairline pt-4 text-role-body text-ink-muted">
        Had a real interview like this?{" "}
        <Link href="/interview-vault/sell" className="text-accent underline">
          Share your experience
        </Link>
        .
      </p>
    </article>
    </PageContainer>
  );
}
