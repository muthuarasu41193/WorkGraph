import { PageHeader } from "@/components/ui/page-header";
import { PageContainer } from "@/components/ui/page-container";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { QuestionForm, ReviewToggle, type QuestionFormValues } from "@/components/admin/QuestionForms";
import { requireStaffPage } from "@/lib/access/require-staff";
import { listAdminCompanies, readAdminQuestion } from "@/lib/questions/admin-store";
import { uuidSchema } from "@/lib/validation/primitives";
import { OPEN_BANK } from "@/lib/questions/open-source/sources";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Edit question", robots: { index: false, follow: false } };

const BLANK: Omit<QuestionFormValues, "companySlug"> = {
  title: "",
  role: "",
  round: "technical",
  topic: "",
  difficulty: "medium",
  experienceLevel: "any",
  driveType: "any",
  location: "",
  label: "practice",
  status: "draft",
  lastReportedOn: "",
  body: "",
  checklist: [],
};

export default async function AdminQuestionPage({ params }: { params: Promise<{ id: string }> }) {
  // Editing shows the locked text, so read-only staff do not get this page.
  await requireStaffPage("admin");
  const { id } = await params;
  const isNew = id === "new";
  if (!isNew && !uuidSchema.safeParse(id).success) notFound();

  const companies = await listAdminCompanies();
  const found = isNew ? null : await readAdminQuestion(id);
  if (!isNew && !found) notFound();

  const values: QuestionFormValues = found
    ? {
        id: found.question.id,
        companySlug: found.question.company_slug,
        title: found.question.title,
        role: found.question.role,
        round: found.question.round,
        topic: found.question.topic,
        difficulty: found.question.difficulty,
        experienceLevel: found.question.experience_level,
        driveType: found.question.drive_type,
        location: found.question.location ?? "",
        label: found.question.label,
        status: found.question.status,
        lastReportedOn: found.question.last_reported_on ?? "",
        body: found.body,
        checklist: found.checklist,
      }
    : { ...BLANK, companySlug: companies.find((company) => company.slug !== OPEN_BANK.slug)?.slug ?? "" };

  return (
    <main id="main-content">
      <PageContainer width="reading" gap="none" className="space-y-6 py-8">
        <Link className="text-sm underline" href="/admin/questions">Back to all questions</Link>
        <PageHeader title={isNew ? "Add a question" : "Edit question"} />
        {found ? (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">
              {found.question.reviewed_at ? "Marked reviewed." : "Not reviewed yet."}
              {found.question.origin === "seed" ? " Added by the starter content file." : ""}
            </p>
            <ReviewToggle id={found.question.id} reviewed={Boolean(found.question.reviewed_at)} />
          </div>
        ) : null}
        {companies.length === 0 ? (
          <p className="text-sm text-destructive" role="alert">Add a company first.</p>
        ) : (
          <QuestionForm values={values} companies={companies} />
        )}
      </PageContainer>
    </main>
  );
}
