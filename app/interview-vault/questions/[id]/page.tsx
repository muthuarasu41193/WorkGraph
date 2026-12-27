import { CompanyLogo } from "@/components/jobs/CompanyLogo";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { BackLink } from "@/components/vault/BackLink";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { SprintCheckout } from "@/components/billing/SprintCheckout";
import { DeviceReset } from "@/components/growth/DeviceReset";
import { SightingButton } from "@/components/questions/ContributeActions";
import { OpenSourceCredit, OpenSourceFallbackCredit } from "@/components/questions/OpenSourceCredit";
import { PracticeForm } from "@/components/questions/PracticeForm";
import { AiPractice } from "@/components/vault/ai/AiPractice";
import { LabelBadge, OpenSourceBadge, questionFacts } from "@/components/questions/QuestionList";
import { QuestionText } from "@/components/questions/QuestionText";
import { UnlockButton } from "@/components/questions/UnlockButton";
import { PrepControls } from "@/components/vault/prep/PrepControls";
import { getSessionUser } from "@/lib/auth/session-server";
import { paywallActive } from "@/lib/billing/sprint-store";
import { breadcrumbJsonLd, jsonLdString, questionDescription, questionPageTitle } from "@/lib/growth/seo";
import { viewQuestion, type QuestionView } from "@/lib/questions/access";
import { contributionsEnabled } from "@/lib/questions/flags";
import { openQuestion } from "@/lib/questions/open-source/data";
import { isFreeToRead, isImportedSource, isOpenBank, sourceLabel } from "@/lib/questions/open-source/sources";
import { practiceAvailable } from "@/lib/questions/practice-server";
import { loadQuestionBank, supabaseQuestionAccessDb } from "@/lib/questions/server";
import { LABEL_MEANINGS } from "@/lib/questions/taxonomy";
import { logRouteError } from "@/lib/security/log";
import { vaultAiAvailable } from "@/lib/vault/ai-server";
import { loadPrepStates } from "@/lib/vault/prep-server";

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
  const open = openQuestion(question.id);
  const from = open ? sourceLabel(open.source) : "a public project";
  const description = isOpenBank(question)
    ? `${question.topic} interview practice question from ${from}.`
    : questionDescription(question, companyName);
  const path = `/interview-vault/questions/${question.id}`;
  return {
    title: questionPageTitle(question),
    description,
    alternates: { canonical: path },
    openGraph: { title: question.title, description, url: path },
  };
}

/** CC BY questions, and ones with no answer to unlock, are shown to everyone, signed in or not. */
async function freeText(id: string): Promise<{ body: string; checklist: string[] } | null> {
  const meta = openQuestion(id);
  if (!meta || !isFreeToRead(meta)) return null;
  const content = (await import("@/lib/questions/open-source/data/content.json")).default;
  return (content as Record<string, { body: string; checklist: string[] }>)[id] ?? null;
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
  return <section className="space-y-3 rounded-card border border-hairline bg-surface-raised p-5">{children}</section>;
}

function Body({
  view,
  questionId,
  offer,
  imported,
}: {
  view: QuestionView | null;
  questionId: string;
  offer: React.ReactNode;
  imported: boolean;
}) {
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
        <h2 className="text-lg font-semibold">{imported ? "Question and notes from the source" : "Question"}</h2>
        {imported ? <QuestionText text={view.content.body} /> : <p className="whitespace-pre-wrap">{view.content.body}</p>}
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
  const shownFree = await freeText(question.id);
  const view = user && !shownFree ? await readView(user.id, question.id) : null;
  const company = bank.companies.find((item) => item.slug === question.companySlug);
  const open = openQuestion(question.id);
  const source = open && isImportedSource(open.source) ? { source: open.source, sourceUrl: open.sourceUrl } : null;
  // WorkGraph's own questions sit in the same bank but are not from a public project.
  const imported = isOpenBank(question) && (!open || source !== null);
  // Questions outside a real company have no company page to go back to.
  const back = company
    ? { name: `${company.name} interview preparation`, label: `${company.name} questions`, path: `/interview-vault/companies/${company.slug}` }
    : { name: "Interview questions", label: "All questions", path: "/interview-vault/questions" };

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
  // Answer feedback marks against a WorkGraph checklist, which imported questions do not have.
  const practise = !isOpenBank(question) && view?.state === "open" && (await practiceAvailable());

  // The coach reads WorkGraph's own questions only, like answer feedback.
  const coached = Boolean(user) && !isOpenBank(question) && view?.state === "open" && (await vaultAiAvailable());

  // Marks are offered only on a question this person can read.
  const prep = user && (shownFree || view?.state === "open") ? await loadPrepStates(user.id, { questionId: question.id }) : null;

  const breadcrumbs = breadcrumbJsonLd([
    { name: "Interview Vault", path: "/interview-vault" },
    { name: back.name, path: back.path },
    { name: question.title, path: `/interview-vault/questions/${question.id}` },
  ]);

  return (
    <PageContainer width="reading">
    <article className="space-y-5">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(breadcrumbs) }} />
      <header className="space-y-2">
        <BackLink href={back.path}>{back.label}</BackLink>
        {company && !imported ? (
          <p className="flex items-center gap-2 text-sm font-medium">
            <CompanyLogo company={company.name} size="sm" />
            {company.name}
          </p>
        ) : null}
        <PageHeader title={question.title} />
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {imported ? <OpenSourceBadge /> : <LabelBadge label={question.label} />}
          {questionFacts(question)}
        </p>
        {imported ? null : (
          <p className="text-sm text-muted-foreground">
            {LABEL_MEANINGS[question.label]}
            {company ? ` WorkGraph is not affiliated with ${company.name}.` : ""}
          </p>
        )}
      </header>
      {imported ? source ? <OpenSourceCredit question={source} /> : <OpenSourceFallbackCredit /> : null}
      {shownFree ? (
        <Panel>
          <p className="text-sm text-muted-foreground">Free to read. It does not use a free question.</p>
          <QuestionText text={shownFree.body} />
          {shownFree.checklist.length > 0 ? (
            <ul className="list-disc space-y-1 pl-5">
              {shownFree.checklist.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          ) : null}
        </Panel>
      ) : (
        <Body view={view} questionId={question.id} offer={offer} imported={imported} />
      )}
      {prep ? (
        <PrepControls key={question.id} target={{ kind: "bank", questionId: question.id }} initial={prep[question.id]} />
      ) : null}
      {practise ? <PracticeForm questionId={question.id} /> : null}
      {coached ? <AiPractice key={`ai-${question.id}`} target={{ kind: "bank", questionId: question.id }} /> : null}
      {user && question.label === "reported" && contributionsEnabled() ? (
        <SightingButton questionId={question.id} />
      ) : null}
      <p className="text-sm">
        <Link href={`/interview-vault/takedown?question=${question.id}`} className="inline-flex min-h-11 items-center underline">
          Report a problem or ask for removal
        </Link>
      </p>
    </article>
    </PageContainer>
  );
}
