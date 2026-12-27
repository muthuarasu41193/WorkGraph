import Link from "next/link";
import type { ReactNode } from "react";

import { EmptyState } from "@/components/states/EmptyState";
import { PageHeader } from "@/components/ui/page-header";
import { GuideList, PrepList } from "@/components/vault/prep/PrepList";
import { FOCUS_RING } from "@/lib/focus-ring";
import { cn } from "@/lib/utils";
import type { TopicStrength } from "@/lib/vault/ai-topics";
import type { Preparation } from "@/lib/vault/prep";
import type { PurchasedGuide } from "@/lib/vault/prep-server";

const TABS = [
  { key: "revise", label: "To revise" },
  { key: "saved", label: "Saved questions" },
  { key: "completed", label: "Completed" },
  { key: "purchased", label: "Purchased guides" },
  { key: "guides", label: "Saved guides" },
] as const;

export type TabKey = (typeof TABS)[number]["key"];
export const preparationTab = (wanted: unknown): TabKey => TABS.find(({ key }) => key === wanted)?.key ?? "revise";

/** Each list is null when it could not be read. */
type Props = {
  tab: TabKey;
  prep: Preparation | null;
  purchased: PurchasedGuide[] | null;
  saved: { total: number; guides: PurchasedGuide[] } | null;
  /** Null while AI practice is off; the revise tab then lists marked topics only. */
  topicStrengths: TopicStrength[] | null;
  /** Today's preparation, above the lists. */
  today?: ReactNode;
  /** Suggestions from the tracker and resume, below them. */
  suggestions?: ReactNode;
};

function Topics({ topics }: { topics: TopicStrength[] }) {
  return (
    <section aria-labelledby="strength-heading" className="space-y-2">
      <h2 id="strength-heading" className="text-role-subheading text-ink">
        How you are doing by topic
      </h2>
      {topics.length ? (
        <ul>
          {topics.map(({ topic, rating, answers, covered, points, toRevise }) => (
            <li key={topic} className="flex flex-wrap items-center justify-between gap-x-4 border-b border-hairline py-2">
              <span className="min-w-0">
                <span className="block text-role-body text-ink [overflow-wrap:anywhere]">{topic}</span>
                <span className="block text-role-caption text-ink-muted">
                  {[
                    rating,
                    points ? `${covered} of ${points} points in your last ${Math.min(answers, 3)} answers` : "",
                    toRevise ? `${toRevise} marked to revise` : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <Link
                href={`/interview-vault/mock?topic=${encodeURIComponent(topic)}`}
                className={cn("inline-flex min-h-11 items-center text-role-caption underline", FOCUS_RING)}
              >
                Practise<span className="sr-only"> {topic}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-role-body text-ink-muted">Not enough practice yet.</p>
      )}
      <p className="text-role-caption text-ink-muted">
        Based on your evaluated answers and the questions you marked to revise. A topic is rated after three answers.
      </p>
    </section>
  );
}

export function PreparationView({ tab, prep, purchased, saved, topicStrengths, today, suggestions }: Props) {
  // A count is shown only when it was read.
  const counts: Record<TabKey, number | undefined> = {
    revise: prep?.revise.length,
    saved: prep?.saved.length,
    completed: prep?.completed.length,
    purchased: purchased?.length,
    guides: saved?.total,
  };
  const next = prep?.continueItem;
  const failed = (
    <p role="alert" className="text-role-body text-ink-muted">
      Could not load this list. Try again shortly.
    </p>
  );

  return (
    <div className="space-y-8">
        <PageHeader title="My preparation" description="Only you can see this page and your notes." />

        {topicStrengths ? (
          <p>
            <Link href="/interview-vault/mock" className={cn("inline-flex min-h-11 items-center font-semibold text-accent underline", FOCUS_RING)}>
              Start a mock interview
            </Link>
          </p>
        ) : null}

        {today}

        {next?.entry ? (
          <Link
            href={next.entry.href}
            className={cn("block rounded-card border border-hairline bg-surface-raised p-5", FOCUS_RING)}
          >
            <span className="block text-role-caption font-semibold text-accent">Continue where you left off</span>
            <span className="block text-role-subheading text-ink [overflow-wrap:anywhere]">{next.entry.title}</span>
            <span className="block text-role-caption text-ink-muted">{next.entry.context}</span>
          </Link>
        ) : null}

        <nav aria-label="My preparation lists" className="flex flex-wrap gap-x-1 border-b border-hairline">
          {TABS.map(({ key, label }) => (
            <Link
              key={key}
              href={`/interview-vault/preparation?tab=${key}`}
              aria-current={key === tab ? "page" : undefined}
              className={cn(
                "-mb-px flex min-h-11 items-center gap-1.5 border-b-2 px-3 text-role-caption",
                key === tab ? "border-accent font-semibold text-ink" : "border-transparent text-ink-muted hover:text-ink",
                FOCUS_RING,
              )}
            >
              {label}
              {counts[key] === undefined ? null : <span className="tabular-nums">{counts[key]}</span>}
            </Link>
          ))}
        </nav>

        {tab === "revise" ? (
          !prep ? (
            failed
          ) : prep.revise.length ? (
            <div className="space-y-6">
              <PrepList rows={prep.revise} />
              {!topicStrengths && prep.topics.length ? (
                <section aria-labelledby="topics-heading" className="space-y-2">
                  <h2 id="topics-heading" className="text-role-subheading text-ink">
                    Topics you marked to revise
                  </h2>
                  <ul className="text-role-body text-ink">
                    {prep.topics.map(({ topic, toRevise }) => (
                      <li key={topic} className="flex justify-between gap-4 border-b border-hairline py-2">
                        <span className="min-w-0 [overflow-wrap:anywhere]">{topic}</span>
                        <span className="shrink-0 text-ink-muted">
                          {toRevise === 1 ? "1 question" : `${toRevise} questions`}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p className="text-role-caption text-ink-muted">
                    Not enough practice yet to say how strong you are in a topic.
                  </p>
                </section>
              ) : null}
            </div>
          ) : (
            <EmptyState
              title="Nothing to revise"
              reason="Press Revise on a question and it waits for you here."
              actionLabel="Browse guides"
              actionHref="/interview-vault"
            />
          )
        ) : null}

        {tab === "saved" || tab === "completed" ? (
          !prep ? (
            failed
          ) : prep[tab].length ? (
            <PrepList rows={prep[tab]} />
          ) : (
            <EmptyState
              title={tab === "saved" ? "No saved questions" : "Nothing completed yet"}
              reason={
                tab === "saved"
                  ? "Bookmark a question or add a note to keep it here."
                  : "Press Done on a question once you can answer it."
              }
              actionLabel="Browse guides"
              actionHref="/interview-vault"
            />
          )
        ) : null}

        {tab === "purchased" ? (
          !purchased ? (
            failed
          ) : purchased.length ? (
            <GuideList guides={purchased} />
          ) : (
            <EmptyState
              title="No purchased guides"
              reason="Guides you buy appear here."
              actionLabel="Browse guides"
              actionHref="/interview-vault"
            />
          )
        ) : null}

        {tab === "guides" ? (
          !saved ? (
            failed
          ) : saved.guides.length ? (
            <div className="space-y-3">
              <GuideList guides={saved.guides} />
              {saved.total > saved.guides.length ? (
                <p>
                  <Link href="/interview-vault/saved" className="inline-flex min-h-11 items-center underline">
                    See all saved guides
                  </Link>
                </p>
              ) : null}
            </div>
          ) : (
            <EmptyState
              title="No saved guides"
              reason="Use the bookmark on any guide to keep it here."
              actionLabel="Browse guides"
              actionHref="/interview-vault"
            />
          )
        ) : null}

        {topicStrengths ? <Topics topics={topicStrengths} /> : null}

        {suggestions}
    </div>
  );
}
