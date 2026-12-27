import { GuideResources } from "@/components/vault/GuideResources";
import { GuideRound, roundAnchor, roundTitle, type GuideAi, type GuidePrep } from "@/components/vault/guide/GuideRound";
import { GuideRoundNav, type GuideSection } from "@/components/vault/guide/GuideRoundNav";
import { GuideHtml } from "@/components/vault/guide/GuideText";
import { FOCUS_RING } from "@/lib/focus-ring";
import { cn } from "@/lib/utils";
import type { GuideContent } from "@/lib/vault/guide-content";
import type { ResourceLink } from "@/lib/vault/resources";

function HtmlSection({ id, title, html }: { id: string; title: string; html: string }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24 space-y-3 border-t border-hairline pt-6">
      <h2 id={`${id}-title`} className="text-role-subheading text-ink">
        {title}
      </h2>
      <GuideHtml html={html} />
    </section>
  );
}

/** A link to the question the reader opened last. */
function ResumeLink({ content, prep }: { content: GuideContent; prep: GuidePrep }) {
  const last = content.rounds
    .flatMap((round) => round.questions ?? [])
    .filter((question) => prep.states[question.id]?.lastSeenAt)
    .sort((a, b) => Date.parse(prep.states[b.id].lastSeenAt ?? "") - Date.parse(prep.states[a.id].lastSeenAt ?? ""))[0];
  if (!last) return null;
  return (
    <a href={`#${last.id}`} className={cn("flex min-h-11 flex-col justify-center rounded-card border border-hairline bg-surface-raised px-4 py-3", FOCUS_RING)}>
      <span className="text-role-caption font-semibold text-accent">Continue where you left off</span>
      <span className="text-role-body text-ink [overflow-wrap:anywhere]">{last.question}</span>
    </a>
  );
}

/** The open guide. */
export function GuideBody({
  content,
  resources,
  prep,
  ai,
}: {
  content: GuideContent;
  resources: ResourceLink[];
  prep?: GuidePrep;
  ai?: GuideAi;
}) {
  const html = [
    { id: "questions-asked", label: "Questions asked", html: content.questionsHtml },
    { id: "preparation", label: "Tips and preparation", html: content.tipsHtml },
  ].filter((part) => part.html.replace(/<[^>]*>/g, "").trim());
  const sections: GuideSection[] = [
    ...content.rounds.map((round, index) => ({ id: roundAnchor(index), label: roundTitle(round.name, index) })),
    ...html.map(({ id, label }) => ({ id, label })),
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-10">
      {sections.length > 1 ? <GuideRoundNav sections={sections} /> : <div />}
      <div className="min-w-0 space-y-8">
        {prep ? <ResumeLink content={content} prep={prep} /> : null}
        {ai && content.rounds.some((round) => round.questions?.length) ? (
          <a
            href={`/interview-vault/mock?guide=${ai.experienceId}`}
            className={cn("inline-flex min-h-11 items-center text-role-caption font-semibold text-accent underline", FOCUS_RING)}
          >
            Start a mock interview from this guide
          </a>
        ) : null}
        <p className="text-role-caption font-medium text-accent">Reported by the contributor</p>
        {content.rounds.map((round, index) => (
          <GuideRound key={roundAnchor(index)} round={round} index={index} prep={prep} ai={ai} />
        ))}
        {html.map((part) => (
          <HtmlSection key={part.id} id={part.id} title={part.label} html={part.html} />
        ))}
        <GuideResources links={resources} />
      </div>
    </div>
  );
}
