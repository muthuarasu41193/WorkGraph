import { CompanyLogo } from "@/components/jobs/CompanyLogo";
import { PageHeader } from "@/components/ui/page-header";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { after } from "next/server";

import { SprintCheckout } from "@/components/billing/SprintCheckout";
import { DeviceReset } from "@/components/growth/DeviceReset";
import { ReminderConsent } from "@/components/growth/ReminderConsent";
import { InterviewDateForm } from "@/components/prep-pack/InterviewDateForm";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageContainer } from "@/components/ui/page-container";
import { addDaysDateOnly, DEFAULT_FOLLOWUP_NEXT_STEP } from "@/lib/applications-followup";
import { getSessionUser } from "@/lib/auth/session-server";
import { claimCountdown, listActiveSprints, paywallActive } from "@/lib/billing/sprint-store";
import { checkRateLimit, clientIp } from "@/lib/hidden-opportunities/rate-limit";
import { loadUserProfile } from "@/lib/load-profile";
import {
  indiaToday,
  MAX_DAYS_AHEAD,
  resolveInterviewDate,
  type CountdownDay,
  type DateSource,
} from "@/lib/prep-pack/countdown";
import { countdownAccess, countdownKey, FREE_OPEN_DAYS } from "@/lib/prep-pack/countdown-access";
import { buildSubjectPack, loadApplicationSubject, loadJobSubject } from "@/lib/prep-pack/countdown-server";
import { buildCountdownView, type CountdownView } from "@/lib/prep-pack/countdown-view";
import { deviceAllowed } from "@/lib/growth/devices";
import { remindersEnabled } from "@/lib/growth/flags";
import { remindersAvailable, supabaseReminderStore } from "@/lib/growth/reminder-store";
import { loadQuestionBank } from "@/lib/questions/server";
import { logRouteError } from "@/lib/security/log";
import { canUse } from "@/lib/subscription/entitlements";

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
    <PageContainer width="reading">
      <PageHeader title={title} description={body} />
      <div>
        <div className="flex flex-wrap gap-2">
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
    <section aria-labelledby="countdown-gaps">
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

const LOCKED_NOTES: Record<string, string> = {
  free: "Your free Countdown opens the first days of the plan.",
  used_up: "You have used your free Countdown for this month, so only today is open here.",
  sign_in: "Sign in to use your free Countdown, which opens the first 3 days.",
  unavailable: "We could not check your access, so only today is shown. Reload to try again.",
};

function Locked(props: {
  reason: string;
  lockedDays: number;
  questionCount: number;
  company: CountdownView["questionCompany"];
  signedIn: boolean;
  loginHref: string;
}) {
  const { reason, lockedDays, questionCount, company, signedIn, loginHref } = props;
  return (
    <div className="mt-3 space-y-3">
      <div className="rounded-lg border border-border-default bg-surface p-4">
        <h3 className="font-semibold text-fg-primary">
          {lockedDays} more {lockedDays === 1 ? "day is" : "days are"} locked
        </h3>
        <p className="mt-1 text-role-body text-fg-secondary">
          {LOCKED_NOTES[reason]}
          {company && questionCount > 0
            ? ` The full plan uses ${questionCount} ${company.name} ${questionCount === 1 ? "question" : "questions"}.`
            : ""}
        </p>
        <p className="mt-2 flex flex-wrap gap-4 text-role-body">
          {signedIn ? null : (
            <Link href={loginHref} className="text-accent">
              Sign in
            </Link>
          )}
          <Link href="/pricing" className="text-accent">
            Open every Countdown with a Pass
          </Link>
        </p>
      </div>
      {company ? (
        <SprintCheckout companySlug={company.slug} companyName={company.name} signedIn={signedIn} loginHref={loginHref} />
      ) : null}
    </div>
  );
}

/** Shown to a signed-in person with a tracker row, once the flag is on and the tables exist. */
async function reminderChoice(userId: string | null, hasApplication: boolean): Promise<boolean | null> {
  if (!userId || !hasApplication || !remindersEnabled()) return null;
  try {
    if (!(await remindersAvailable())) return null;
    return (await supabaseReminderStore.getPref(userId))?.enabled ?? false;
  } catch (error) {
    logRouteError("countdown/reminders", error);
    return null;
  }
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

  // Off unless DEVICE_LIMITS_ENABLED=true. Plans are one person's, so a shared login stops here.
  if (user && !(await deviceAllowed(user.id))) {
    return (
      <PageContainer width="reading">
        <PageHeader title="Too many browsers on this account" />
        <p role="alert" className="text-role-body text-fg-secondary">
          This account has been used on too many browsers lately, so plans are paused here. Use a browser you used
          before, or sign out the others.
        </p>
        <DeviceReset />
      </PageContainer>
    );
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

  const companySlug = view.questionCompany?.slug ?? null;
  const access = await countdownAccess(
    { userId: user?.id ?? null, key: countdownKey(target.company, target.title), companySlug, totalDays: view.plan.days.length },
    {
      paywallActive,
      entitlement: (userId) => canUse(userId, "countdown"),
      sprintSlugs: async (userId) => (await listActiveSprints(userId)).map((sprint) => sprint.companySlug),
      claim: claimCountdown,
      onError: (error) => logRouteError("countdown/access", error),
    },
  );
  // Locked days are dropped here, so their text is never sent to the browser.
  const openDays = access.openDays === null ? view.plan.days : view.plan.days.slice(0, access.openDays);
  const lockedDays = view.plan.days.length - openDays.length;
  const planPath = application
    ? `/prep-pack/countdown?application=${encodeURIComponent(application.id)}`
    : `/prep-pack/countdown?job=${encodeURIComponent(jobId ?? "")}`;

  const reminders = await reminderChoice(user?.id ?? null, Boolean(application));
  const renameStep = !application?.next_step || application.next_step === DEFAULT_FOLLOWUP_NEXT_STEP;

  return (
    <PageContainer width="reading">
      <div>
        <p className="flex items-center gap-2 text-role-body text-fg-secondary">
          {target.company ? <CompanyLogo company={target.company} size="sm" /> : null}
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
        {reminders !== null ? <ReminderConsent initiallyOn={reminders} /> : null}
      </div>

      <Gaps
        view={view}
        signedIn={Boolean(user)}
        loginHref={`/login?next=${encodeURIComponent(`/prep-pack/countdown?job=${encodeURIComponent(jobId ?? "")}`)}`}
      />

      <section aria-labelledby="countdown-plan">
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
          {openDays.map((day) => (
            <DayCard key={day.date} day={day} today={today} />
          ))}
        </ol>
        {lockedDays > 0 ? (
          <Locked
            reason={access.reason}
            lockedDays={lockedDays}
            questionCount={view.questionCount}
            company={view.questionCompany}
            signedIn={Boolean(user)}
            loginHref={`/login?next=${encodeURIComponent(planPath)}`}
          />
        ) : null}
        {access.reason === "free" ? (
          <p className="mt-3 text-role-body-small text-fg-secondary">
            This is your free Countdown for this month, with its first {FREE_OPEN_DAYS} days open.
          </p>
        ) : null}
      </section>

      {view.guides.length > 0 ? (
        <section aria-labelledby="countdown-guides">
          <h2 id="countdown-guides" className="text-lg font-semibold text-fg-primary">
            Interview Vault guides
          </h2>
          <ul className="mt-2 space-y-1">
            {view.guides.map((guide) => (
              <li key={guide.id}>
                <Link href={guide.href} className="inline-flex min-h-11 items-center gap-2 text-role-body text-accent">
                  <CompanyLogo company={guide.company} size="sm" />
                  {guide.company} · {guide.role}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <p className="text-role-caption text-fg-tertiary">
        WorkGraph is not affiliated with or endorsed by {target.company || "this employer"}. A plan does not guarantee
        any question or result.
      </p>
    </PageContainer>
  );
}
