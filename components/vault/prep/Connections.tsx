/** The parts of My preparation that come from a person's tracker, resume and activity. */
import { PrepForThisLink } from "@/components/prep-pack/PrepForThisLink";
import { SuggestionLink } from "@/components/vault/prep/SuggestionLink";
import { FOCUS_RING } from "@/lib/focus-ring";
import { cn } from "@/lib/utils";
import type { VaultLink } from "@/lib/vault/link-events";
import type { JobPrepView, ResumeTopic, SkillCheck, TodayBlock } from "@/lib/vault/connect";

const SUGGESTION = cn("block min-h-11 border-b border-hairline py-2", FOCUS_RING);

function Suggestion({ href, link, text, why }: { href: string; link: VaultLink; text: string; why: string }) {
  return (
    <li>
      <SuggestionLink href={href} link={link} className={SUGGESTION}>
        <span className="block text-role-body text-accent [overflow-wrap:anywhere]">{text}</span>
        <span className="block text-role-caption text-ink-muted [overflow-wrap:anywhere]">{why}</span>
      </SuggestionLink>
    </li>
  );
}

const count = (n: number, one: string, many: string) => (n ? `${n} ${n === 1 ? one : many}` : "");

export function TodayPreparation({ block }: { block: TodayBlock }) {
  const done = [
    count(block.marked, "question marked", "questions marked"),
    count(block.answered, "answer checked", "answers checked"),
  ]
    .filter(Boolean)
    .join(" · ");
  if (block.tasks.length === 0 && !done) return null;
  return (
    <section aria-labelledby="today-heading" className="rounded-card border border-hairline bg-surface-raised p-5">
      <h2 id="today-heading" className="text-role-subheading text-ink">
        Today&apos;s preparation
      </h2>
      {done ? <p className="text-role-caption text-ink-muted">So far today: {done}</p> : null}
      <ul className="[&>li:last-child>a]:border-b-0">
        {block.tasks.map((task) => (
          <Suggestion key={task.key} link="today" href={task.href} text={task.text} why={task.why} />
        ))}
      </ul>
    </section>
  );
}

function skillState(onResume: SkillCheck["onResume"]): string {
  if (onResume === null) return "";
  return onResume ? "On your resume. " : "Not on your resume. ";
}

function Checklist({ items }: { items: SkillCheck[] }) {
  const missing = items.filter((item) => item.onResume === false).length;
  return (
    <details>
      <summary className={cn("min-h-11 cursor-pointer py-3 text-role-body text-ink", FOCUS_RING)}>
        Skills to check{missing ? ` (${missing} not on your resume)` : ""}
      </summary>
      <ul>
        {items.map((item) => (
          <li key={item.skill} className="border-b border-hairline py-2">
            <span className="block text-role-body text-ink [overflow-wrap:anywhere]">{item.skill}</span>
            <span className="block text-role-caption text-ink-muted">
              {skillState(item.onResume)}
              {item.why}.
            </span>
          </li>
        ))}
      </ul>
      <p className="pt-2 text-role-caption text-ink-muted">
        An estimate from matching words. It is not a judgment of you or your chances.
      </p>
    </details>
  );
}

export function JobPreparation({ jobs }: { jobs: JobPrepView[] }) {
  if (jobs.length === 0) return null;
  return (
    <section aria-labelledby="jobs-heading" className="space-y-6">
      <h2 id="jobs-heading" className="text-role-subheading text-ink">
        For your jobs
      </h2>
      {jobs.map((job) => (
        <article key={job.applicationId} className="space-y-1">
          <h3 className="text-role-body font-semibold text-ink [overflow-wrap:anywhere]">
            {job.title} · {job.company}
          </h3>
          <p className="text-role-caption text-ink-muted">{job.why}</p>
          <PrepForThisLink applicationId={job.applicationId} label="Day-by-day plan" />
          {job.guides.length || job.questions.length ? (
            <ul>
              {job.guides.map((guide) => (
                <Suggestion
                  key={guide.id}
                  link="job"
                  href={guide.href}
                  text={`Guide: ${guide.company} · ${guide.role}`}
                  why={guide.why}
                />
              ))}
              {job.questions.map((question) => (
                <Suggestion key={question.id} link="job" href={question.href} text={question.title} why={question.why} />
              ))}
            </ul>
          ) : (
            <p className="text-role-caption text-ink-muted">No matching guide or question yet.</p>
          )}
          {job.checklist.length ? <Checklist items={job.checklist} /> : null}
        </article>
      ))}
    </section>
  );
}

export function ResumeTopics({ topics }: { topics: ResumeTopic[] }) {
  if (topics.length === 0) return null;
  return (
    <section aria-labelledby="resume-topics-heading" className="space-y-1">
      <h2 id="resume-topics-heading" className="text-role-subheading text-ink">
        Topics from your resume
      </h2>
      <ul>
        {topics.map((topic) => (
          <Suggestion key={topic.topic} link="resume_topic" href={topic.href} text={topic.topic} why={topic.why} />
        ))}
      </ul>
    </section>
  );
}
