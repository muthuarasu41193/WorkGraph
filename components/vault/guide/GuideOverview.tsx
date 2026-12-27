import { Badge } from "@/components/ui/badge";
import { GuideText } from "@/components/vault/guide/GuideText";
import type { GuideOverview as Overview } from "@/lib/vault/reading";

export type GuideFact = { label: string; value: string };

/** The facts of the interview as a short list, not a wall of badges. */
export function GuideFactList({ facts }: { facts: GuideFact[] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
      {facts.map((fact) => (
        <div key={fact.label} className="min-w-0">
          <dt className="text-role-caption text-ink-muted">{fact.label}</dt>
          <dd className="text-role-body-small font-medium text-ink [overflow-wrap:anywhere]">{fact.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Chips({ title, values }: { title: string; values: string[] }) {
  if (!values.length) return null;
  return (
    <div className="space-y-2">
      <h3 className="text-role-card-title text-ink">{title}</h3>
      <ul className="flex flex-wrap gap-2">
        {values.map((value) => (
          <li key={value}>
            <Badge variant="outline">{value}</Badge>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** What is evaluated and what to prepare, from the contributor's own rounds. */
export function GuidePreparation({ overview }: { overview: Overview }) {
  if (!overview.skills.length && !overview.topics.length && !overview.advice.length) return null;
  return (
    <section aria-labelledby="preparation-summary" className="space-y-4 border-t border-hairline pt-6">
      <div>
        <h2 id="preparation-summary" className="text-role-subheading text-ink">
          Preparation summary
        </h2>
        <p className="text-role-caption text-ink-muted">Reported by the contributor</p>
      </div>
      <Chips title="What is evaluated" values={overview.skills} />
      <Chips title="Topics" values={overview.topics} />
      {overview.advice.length ? (
        <div className="space-y-3">
          <h3 className="text-role-card-title text-ink">What to prepare</h3>
          {overview.advice.map((item, index) => (
            <div key={index} className="space-y-1">
              <p className="text-role-caption font-semibold text-ink-muted">{item.round}</p>
              <GuideText text={item.text} />
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
