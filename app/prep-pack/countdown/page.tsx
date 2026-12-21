import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { after } from "next/server";

import { InterviewDateForm } from "@/components/prep-pack/InterviewDateForm";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageContainer } from "@/components/ui/page-container";
import { addDaysDateOnly, DEFAULT_FOLLOWUP_NEXT_STEP } from "@/lib/applications-followup";
import { getSessionUser } from "@/lib/auth/session-server";
import { checkRateLimit, clientIp } from "@/lib/hidden-opportunities/rate-limit";
import { loadUserProfile } from "@/lib/load-profile";
import {
  indiaToday,
  MAX_DAYS_AHEAD,
  resolveInterviewDate,
  type CountdownDay,
  type DateSource,
} from "@/lib/prep-pack/countdown";
import { buildSubjectPack, loadApplicationSubject, loadJobSubject } from "@/lib/prep-pack/countdown-server";
import { buildCountdownView, type CountdownView } from "@/lib/prep-pack/countdown-view";
import { loadQuestionBank } from "@/lib/questions/server";

export const dynamic = "force-dynamic";

/** The same allowance as building a prep pack: each view does the same reads. */
const VIEWS_PER_MINUTE = 30;

export const metadata: Metadata = {
  title: "Interview countdown | WorkGraph",
  description: "A day-by-day interview plan for one job.",
  // Each plan is about one person's application.
  robots: { index: false, follow: false },
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

function first(value: string | string[] | undefined): string | null {
  return (Array.isArray(value) ? value[0] : value) ?? null;
}

const dayName = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const showDate = (date: string) => dayName.format(new Date(`${date}T00:00:00Z`));

const SOURCE_NOTES: Record<DateSource, string> = {
  chosen: "Planned for the date you chose.",
  tracker: "Planned for the next step date on your tracker. Change it if your interview is on another day.",
  follow_up: "This is the follow-up date on your tracker, not one you set for an interview. Choose your interview date.",
  assumed: "We do not have your interview date, so this assumes one week. Choose the date to replan.",
};

function headline(daysLeft: number): string {
  if (daysLeft === 0) return "Your interview is today";
  if (daysLeft === 1) return "1 day to your interview";
  return `${daysLeft} days to your interview`;
}

function Message({ title, body }: { title: string; body: string }) {
  return (
    <PageContainer className="py-8">
      <div className="max-w-3xl">
        <h1 className="text-2xl font-semibold text-fg-primary">{title}</h1>
        <p className="mt-2 text-role-body text-fg-secondary">{body}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button asChild className="min-h-11">
            <Link href="/tracker">Open your tracker</Link>
          </Button>
          <Button asChild variant="outline" className="min-h-11">
            <Link href="/jobs">Find a job</Link>
          </Button>
        </div>
      </div>
    </PageContainer>
  );
}

function DayCard({ day, today }: { day: CountdownDay; today: string }) {
  return (
    <li className="rounded-lg border border-border-default bg-surface p-4">
      <h3 className="font-semibold text-fg-primary">
        {day.date === today ? "Today" : showDate(day.date)}
        <span className="ml-2 text-role-caption font-normal text-fg-tertiary">
          {day.daysToGo === 0 ? "interview day" : `${day.daysToGo} ${day.daysToGo === 1 ? "day" : "days"} to go`}
        </span>
      </h3>
      <ul className="mt-2 list-disc space-y-2 pl-5 text-role-body text-fg-primary">
        {day.tasks.map((task) => (
          <li key={task.id}>
            {task.href ? (
              <Link href={task.href} className="text-accent underline-offset-2 hover:underline">
                {task.text}
              </Link>
            ) : (
              task.text
            )}
            {task.tag ? (
              <Badge variant="secondary" className="ml-2">
                {task.tag}
              </Badge>
            ) : null}
          </li>
        ))}
      </ul>
    </li>
  );
}

function Gaps({ view, signedIn, loginHref }: { view: CountdownView; signedIn: boolean; loginHref: string }) {
  return (
    <section aria-labelledby="countdown-gaps" className="max-w-3xl">
      <h2 id="countdown-gaps" className="text-lg font-semibold text-fg-primary">
        Resume gaps
      </h2>
      {!view.resumeKnown ? (
        <p className="mt-2 text-role-body text-fg-secondary">
          {signedIn ? "Add your resume to see which skills it does not show. " : "Sign in with a resume to see which skills it does not show. "}
          <Link href={signedIn ? "/profile" : loginHref} className="text-accent">
            {signedIn ? "Open your profile" : "Sign in"}
          </Link>
        </p>
      ) : view.gaps.length === 0 ? (
        <p className="mt-2 text-role-body text-fg-secondary">
          We found no skill for this job that your resume leaves out.
        </p>
      ) : (
        <ul className="mt-2 flex flex-wrap gap-2">
          {view.gaps.map((skill) => (
            <li key={skill}>
              <Badge variant="secondary">{skill}</Badge>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-role-caption text-fg-tertiary">
        An estimate from matching words in the job and your resume. It is not a judgment of you or your chances.
      </p>
    </section>
  );
}

export default async function CountdownPage({ searchParams }: Props) {
  const params = await searchParams;
  const applicationId = first(params.application);
  const jobId = first(params.job);
  const user = await getSessionUser();

  if (applicationId && !user) {
    const next = `/prep-pack/countdown?application=${encodeURIComponent(applicationId)}`;
    redirect(`/login?next=${encodeURIComponent(next)}`);
  }

  const ip = clientIp(new Request("http://countdown.local", { headers: await headers() }));
  if (!checkRateLimit(`countdown:${ip}`, { limit: VIEWS_PER_MINUTE, windowMs: 60_000 }).allowed) {
    return <Message title="Too many plans at once" body="Wait a minute, then open the plan again." />;
  }

  const subject =
    applicationId && user
      ? await loadApplicationSubject(user.id, applicationId)
      : jobId
        ? await loadJobSubject(jobId)
        : null;

  if (!subject) {
    return (
      <Message
        title={applicationId || jobId ? "We could not find that job" : "Pick a job to prepare for"}
        body="Use “Prep for this” on a job or on a card in your tracker."
      />
    );
  }

  const { target, application } = subject;
  const today = indiaToday();
  const { date, source } = resolveInterviewDate({ today, requested: first(params.date), row: application });
  const [pack, profile, bank] = await Promise.all([
    buildSubjectPack(target),
    user ? loadUserProfile(user.id) : null,
    loadQuestionBank(),
  ]);
  const view = buildCountdownView({
    today,
    interviewDate: date,
    target,
    pack,
    resume: { skills: profile?.skills ?? [], text: profile?.resume_raw_text ?? null },
    bank,
  });

  // Counted on opening, not on every change of date.
  if (user && !first(params.date)) {
    const { recordEvent } = await import("@/lib/metrics/record");
    after(() => recordEvent("prep_pack_completed", user.id, { countdown: true }));
  }

  const renameStep = !application?.next_step || application.next_step === DEFAULT_FOLLOWUP_NEXT_STEP;

  return (
    <PageContainer className="py-8">
      <div className="max-w-3xl">
        <p className="text-role-body text-fg-secondary">
          {target.title} · {target.company}
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-fg-primary sm:text-3xl">
          {headline(view.plan.daysLeft)}
        </h1>
        <p className="mt-1 text-role-body text-fg-secondary">{showDate(date)}</p>
        <p className="mt-2 text-role-body-small text-fg-secondary">{SOURCE_NOTES[source]}</p>
        <div className="mt-4">
          <InterviewDateForm
            key={date}
            applicationId={application?.id ?? null}
            jobId={application ? null : jobId}
            date={date}
            min={today}
            max={addDaysDateOnly(today, MAX_DAYS_AHEAD)}
            renameStep={renameStep}
          />
        </div>
      </div>

      <Gaps
        view={view}
        signedIn={Boolean(user)}
        loginHref={`/login?next=${encodeURIComponent(`/prep-pack/countdown?job=${encodeURIComponent(jobId ?? "")}`)}`}
      />

      <section aria-labelledby="countdown-plan" className="max-w-3xl">
        <h2 id="countdown-plan" className="text-lg font-semibold text-fg-primary">
          Your daily plan
        </h2>
        <p className="mt-1 text-role-body-small text-fg-secondary">
          {view.questionCount > 0 && view.questionCompany ? (
            <>
              Includes {view.questionCount} {view.questionCount === 1 ? "question" : "questions"} from our{" "}
              <Link href={`/interview-vault/companies/${view.questionCompany.slug}`} className="text-accent">
                {view.questionCompany.name} page
              </Link>
              . Practice questions are written by WorkGraph and were not asked by the company. Reported ones come from
              candidates.
            </>
          ) : (
            "We have no questions for this company yet, so the plan comes from the job and the role."
          )}
        </p>
        <ol className="mt-3 space-y-3">
          {view.plan.days.map((day) => (
            <DayCard key={day.date} day={day} today={today} />
          ))}
        </ol>
      </section>

      {view.guides.length > 0 ? (
        <section aria-labelledby="countdown-guides" className="max-w-3xl">
          <h2 id="countdown-guides" className="text-lg font-semibold text-fg-primary">
            Interview Vault guides
          </h2>
          <ul className="mt-2 space-y-1">
            {view.guides.map((guide) => (
              <li key={guide.id}>
                <Link href={guide.href} className="inline-flex min-h-11 items-center text-role-body text-accent">
                  {guide.company} · {guide.role}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <p className="max-w-3xl text-role-caption text-fg-tertiary">
        WorkGraph is not affiliated with or endorsed by {target.company || "this employer"}. A plan does not guarantee
        any question or result.
      </p>
    </PageContainer>
  );
}
