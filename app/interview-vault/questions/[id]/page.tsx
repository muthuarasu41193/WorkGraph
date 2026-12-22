import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { SprintCheckout } from "@/components/billing/SprintCheckout";
import { DeviceReset } from "@/components/growth/DeviceReset";
import { SightingButton } from "@/components/questions/ContributeActions";
import { PracticeForm } from "@/components/questions/PracticeForm";
import { LabelBadge, questionFacts } from "@/components/questions/QuestionList";
import { UnlockButton } from "@/components/questions/UnlockButton";
import { getSessionUser } from "@/lib/auth/session-server";
import { paywallActive } from "@/lib/billing/sprint-store";
import { breadcrumbJsonLd, jsonLdString, questionDescription, questionPageTitle } from "@/lib/growth/seo";
import { viewQuestion, type QuestionView } from "@/lib/questions/access";
import { contributionsEnabled } from "@/lib/questions/flags";
import { practiceAvailable } from "@/lib/questions/practice-server";
import { loadQuestionBank, supabaseQuestionAccessDb } from "@/lib/questions/server";
import { LABEL_MEANINGS } from "@/lib/questions/taxonomy";
import { logRouteError } from "@/lib/security/log";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

async function findQuestion(id: string) {
  const bank = await loadQuestionBank();
  return { bank, question: bank.questions.find((item) => item.id === id) ?? null };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { bank, question } = await findQuestion((await params).id);
  if (!question) return { title: "Interview question | WorkGraph", robots: { index: false, follow: false } };
  const companyName = bank.companies.find((item) => item.slug === question.companySlug)?.name ?? "this company";
  const description = questionDescription(question, companyName);
  const path = `/interview-vault/questions/${question.id}`;
  return {
    title: questionPageTitle(question),
    description,
    alternates: { canonical: path },
    openGraph: { title: question.title, description, url: path },
  };
}

async function readView(userId: string, questionId: string): Promise<QuestionView> {
  try {
    return await viewQuestion(userId, questionId, { db: supabaseQuestionAccessDb });
  } catch (error) {
    logRouteError("questions/page", error);
    return { state: "refused", reason: "unavailable" };
  }
}

function resetDate(iso: string | null): string {
  if (!iso) return "next month";
  return `on ${new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "UTC" })}`;
}

function Panel({ children }: { children: React.ReactNode }) {
  return <section className="space-y-3 rounded-xl border bg-card p-5">{children}</section>;
}

function Body({ view, questionId, offer }: { view: QuestionView | null; questionId: string; offer: React.ReactNode }) {
  if (!view) {
    return (
      <Panel>
        <p>Sign in to open this question. A free account opens 5 full questions a month.</p>
        <p className="flex gap-4">
          <Link className="underline" href="/signup">Create a free account</Link>
          <Link className="underline" href="/login">Sign in</Link>
        </p>
      </Panel>
    );
  }
  if (view.state === "open") {
    return (
      <Panel>
        <h2 className="text-lg font-semibold">Question</h2>
        <p className="whitespace-pre-wrap">{view.content.body}</p>
        {view.content.checklist.length > 0 ? (
          <>
            <h2 className="text-lg font-semibold">A strong answer covers</h2>
            <ul className="list-disc space-y-1 pl-5">
              {view.content.checklist.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </>
        ) : null}
      </Panel>
    );
  }
  if (view.state === "locked") {
    const left = Math.max(0, view.allowance.limit - view.allowance.used);
    const earned = view.allowance.bonus ?? 0;
    return (
      <Panel>
        <p>
          The full question and answer checklist are locked. You have {left} of {view.allowance.limit} free ones left
          this month{earned > 0 ? `, and ${earned} earned by sharing` : ""}.
          Opening one is permanent.
        </p>
        <UnlockButton questionId={questionId} label="Open this question" />
      </Panel>
    );
  }
  if (view.state === "limit") {
    return (
      <Panel>
        <p>
          You have used all {view.allowance.limit} free questions for this month. The count starts again{" "}
          {resetDate(view.allowance.resetsAt)}. Questions you already opened stay open.
        </p>
        <p>
          <Link className="underline" href="/pricing">Open every question with a Pass</Link>
        </p>
        {offer}
      </Panel>
    );
  }
  if (view.state === "refused" && view.reason === "devices") {
    return (
      <Panel>
        <p role="alert">
          This account has been used on too many browsers lately, so questions are paused here. Use a browser you used
          before, or sign out the others from your account.
        </p>
        <DeviceReset />
      </Panel>
    );
  }
  return (
    <Panel>
      <p role="alert">This question cannot be opened on your account right now. Try again shortly.</p>
    </Panel>
  );
}

export default async function QuestionPage({ params }: Props) {
  const { id } = await params;
  const { bank, question } = await findQuestion(id);
  if (bank.questions.length === 0) redirect("/interview-vault");
  if (!question) notFound();

  const user = await getSessionUser();
  const view = user ? await readView(user.id, question.id) : null;
  const company = bank.companies.find((item) => item.slug === question.companySlug);

  const selling = view?.state === "limit" ? await paywallActive() : false;
  const offer =
    selling && company ? (
      <SprintCheckout
        companySlug={company.slug}
        companyName={company.name}
        signedIn
        loginHref={`/login?next=${encodeURIComponent(`/interview-vault/questions/${question.id}`)}`}
      />
    ) : null;
  const practise = view?.state === "open" && (await practiceAvailable());

  const breadcrumbs = breadcrumbJsonLd([
    { name: "Interview Vault", path: "/interview-vault" },
    { name: `${company?.name ?? "Company"} interview preparation`, path: `/interview-vault/companies/${question.companySlug}` },
    { name: question.title, path: `/interview-vault/questions/${question.id}` },
  ]);

  return (
    <article className="mx-auto max-w-3xl space-y-5">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(breadcrumbs) }} />
      <header className="space-y-2">
        <Link href={`/interview-vault/companies/${question.companySlug}`} className="text-sm underline">
          {company?.name ?? "Company"} questions
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">{question.title}</h1>
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <LabelBadge label={question.label} />
          {questionFacts(question)}
        </p>
        <p className="text-sm text-muted-foreground">{LABEL_MEANINGS[question.label]}</p>
      </header>
      <Body view={view} questionId={question.id} offer={offer} />
      {practise ? <PracticeForm questionId={question.id} /> : null}
      {user && question.label === "reported" && contributionsEnabled() ? (
        <SightingButton questionId={question.id} />
      ) : null}
      <p className="text-sm">
        <Link href={`/interview-vault/takedown?question=${question.id}`} className="underline">
          Report a problem or ask for removal
        </Link>
      </p>
    </article>
  );
}
