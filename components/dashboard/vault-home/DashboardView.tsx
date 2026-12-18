import { ArrowRight, BookOpen, Bookmark, Briefcase, Coins, type LucideIcon } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { ReactionButton } from "@/components/vault/ReactionButton";
import { ReferenceGuides } from "@/components/vault/ReferenceGuides";
import { browseLabel } from "@/lib/home-view";

import { NotesBoard } from "@/components/notes/NotesBoard";

import { CompanyMark } from "./CompanyMark";
import { PipelineStrip, type PipelineSummary } from "./PipelineStrip";
import { PlanCard, type PlanSummary } from "./PlanCard";
import { JobSaveButton } from "./JobSaveButton";
import { VaultBooks } from "./VaultBooks";

export type DashboardGuide = {
  id: string;
  company: string;
  role: string;
  level: string | null;
  age: string;
  skills: string[];
  bookmarked: boolean;
  helpful: boolean;
  helpfulCount: number;
  /** The viewer wrote it, so it takes no helpful vote from them. */
  own?: boolean;
};

export type DashboardJob = { id: string; title: string; company: string; location: string; url?: string | null; saved?: boolean };

export type DashboardViewProps = {
  greeting: string;
  firstName: string;
  experienceCount: number;
  contributions: string;
  sales: string | null;
  guides: DashboardGuide[];
  jobs: DashboardJob[];
  plan?: PlanSummary;
  pipeline?: PipelineSummary | null;
};

function Tile({ href, icon: Icon, title, children }: { href: string; icon: LucideIcon; title: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="flex items-center gap-4 rounded-card border border-hairline bg-surface-raised px-4 py-2.5 text-ink hover:border-accent hover:no-underline"
    >
      <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-control bg-surface-sunken">
        <Icon aria-hidden className="size-5" strokeWidth={1.75} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-role-card-title">{title}</span>
        <span className="block text-role-caption text-ink-muted">{children}</span>
      </span>
      <ArrowRight aria-hidden className="size-5 shrink-0" strokeWidth={1.75} />
    </Link>
  );
}

function SectionHead({ id, title, note, href, link }: { id: string; title: string; note: string; href: string; link: string }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
      <div>
        <h2 id={id} className="text-role-subheading">{title}</h2>
        <p className="text-role-body text-ink-muted">{note}</p>
      </div>
      <Link href={href} className="inline-flex min-h-10 items-center gap-2 text-role-body font-medium text-accent">
        {link}
        <ArrowRight aria-hidden className="size-4" />
      </Link>
    </div>
  );
}

function GuideRow({ guide }: { guide: DashboardGuide }) {
  const href = `/interview-vault/${guide.id}`;
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-hairline px-4 py-2 last:border-b-0 md:px-6">
      <CompanyMark company={guide.company} />
      <Link href={href} className="min-w-0 flex-1 text-ink lg:w-52 lg:flex-none">
        <span className="block truncate text-role-body font-semibold">{guide.company}</span>
        <span className="block truncate text-role-caption text-ink-muted">{guide.role}</span>
      </Link>
      <span className="hidden w-32 shrink-0 border-l border-hairline pl-6 sm:block">
        <span className="block text-role-body font-semibold">{guide.level ?? "—"}</span>
        <span className="block text-role-caption text-ink-muted">{guide.age}</span>
      </span>
      <span className="order-last flex w-full flex-wrap gap-2 lg:order-none lg:w-auto lg:flex-1">
        {guide.skills.map((skill) => (
          <span key={skill} className="rounded-tag bg-surface-sunken px-2.5 py-1 text-role-caption text-ink">
            {skill}
          </span>
        ))}
      </span>
      <span className="ml-auto flex items-center gap-1">
        {guide.own ? null : (
          <ReactionButton kind="helpful" experienceId={guide.id} initialOn={guide.helpful} initialCount={guide.helpfulCount} signedIn />
        )}
        <ReactionButton kind="bookmark" experienceId={guide.id} initialOn={guide.bookmarked} signedIn />
      </span>
    </li>
  );
}

export function DashboardView({ greeting, firstName, experienceCount, contributions, sales, guides, jobs, plan, pipeline }: DashboardViewProps) {
  return (
    <div className="flex flex-col gap-4">
      <header>
        <p className="text-role-body-lg text-ink-muted">
          {greeting}, {firstName}
        </p>
        <h1 className="mt-1 text-role-display">Your next move starts with what you know.</h1>
        <p className="mt-1 text-role-body-lg text-ink-muted">
          Real interview experiences, role insights, and career opportunities — all in one place.
        </p>
      </header>

      <section aria-labelledby="vault-panel" className="relative overflow-hidden rounded-card border border-hairline bg-surface-sunken p-5 md:px-9 md:py-6">
        <VaultBooks className="pointer-events-none absolute right-6 top-1/2 hidden w-[300px] -translate-y-1/2 xl:block" />
        <div className="relative max-w-[820px]">
          <p className="flex items-center gap-3 text-role-caption font-semibold uppercase tracking-[0.12em] text-accent">
            <BookOpen aria-hidden className="size-5" strokeWidth={1.75} />
            Interview vault
          </p>
          <h2 id="vault-panel" className="mt-3 text-role-title">Real interviews. Shared by people who’ve been there.</h2>
          <p className="mt-1 max-w-[680px] text-role-body-lg text-ink-muted">
            Access candid interview experiences, questions, and prep insights from candidates across top companies and roles.
          </p>
          <div className="mt-4 flex flex-wrap gap-5">
            <Button asChild size="lg">
              <Link href="/interview-vault">
                {browseLabel(experienceCount)}
                <ArrowRight aria-hidden className="size-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="secondary">
              <Link href="/interview-vault/sell">Share your experience</Link>
            </Button>
          </div>
          <p className="mt-3 flex items-center gap-2 text-role-caption text-ink-muted">
            <Coins aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
            Set your own price for each guide you share. Seller payouts are not open yet.
          </p>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <Tile href="/jobs" icon={Briefcase} title="Explore roles">Discover opportunities that fit your profile.</Tile>
        <Tile href="/interview-vault/saved" icon={Bookmark} title="Saved interviews">Revisit interviews you’ve bookmarked.</Tile>
        <Tile href="/interview-vault/dashboard" icon={Coins} title="Your impact">
          {contributions}
          {sales ? (
            <>
              {" · "}
              <strong className="text-ink">{sales}</strong> in sales
            </>
          ) : null}
        </Tile>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <PipelineStrip pipeline={pipeline ?? null} />
          <section aria-labelledby="todo-heading">
            <h2 id="todo-heading" className="mb-2 text-role-subheading">To do next</h2>
            <NotesBoard compact />
          </section>
        </div>
        {plan ? <PlanCard plan={plan} /> : null}
      </div>

      <section aria-labelledby="recent-interviews" className="mt-6">
        <SectionHead id="recent-interviews" title="Recent interview experiences" note="The newest guides shared by candidates." href="/interview-vault" link="View all interviews" />
        {guides.length ? (
          <ul className="mt-3 rounded-card border border-hairline bg-surface-raised">
            {guides.map((guide) => (
              <GuideRow key={guide.id} guide={guide} />
            ))}
          </ul>
        ) : (
          <>
            <p className="mt-3 rounded-card border border-hairline bg-surface-raised p-5 text-role-body text-ink-muted">
              No experiences are published yet.{" "}
              <Link href="/interview-vault/sell" className="text-accent underline">Share the first one</Link>.
            </p>
            <div className="mt-6">
              <ReferenceGuides />
            </div>
          </>
        )}
      </section>

      <section aria-labelledby="recommended-jobs" className="mt-6">
        <SectionHead id="recommended-jobs" title="Recommended jobs for you" note="Roles aligned with your skills and experience." href="/jobs" link="View all jobs" />
        {jobs.length ? (
          <ul className="mt-3 grid gap-4 lg:grid-cols-3">
            {jobs.map((job) => (
              <li key={job.id} className="relative flex items-center gap-4 rounded-card border border-hairline bg-surface-raised px-5 py-2.5 hover:border-accent">
                <CompanyMark company={job.company} jobUrl={job.url} />
                <span className="min-w-0 flex-1">
                  <Link href={`/jobs/${encodeURIComponent(job.id)}`} className="block truncate text-role-body font-semibold text-ink after:absolute after:inset-0">
                    {job.title}
                  </Link>
                  <span className="block truncate text-role-caption text-ink-muted">
                    {[job.company, job.location].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <JobSaveButton jobId={job.id} title={job.title} initialSaved={job.saved} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 rounded-card border border-hairline bg-surface-raised p-5 text-role-body text-ink-muted">
            <Link href="/profile?view=profile" className="text-accent underline">Add your resume and skills</Link> to see roles that fit you.
          </p>
        )}
      </section>
    </div>
  );
}
