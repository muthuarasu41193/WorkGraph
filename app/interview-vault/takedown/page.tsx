import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import type { Metadata } from "next";

import { TakedownForm } from "@/components/questions/TakedownForm";
import { PRIVACY_EMAIL } from "@/lib/legal";
import { uuidSchema } from "@/lib/validation/primitives";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Report a problem or ask for removal | WorkGraph",
  description: "Ask WorkGraph to remove or correct an interview question.",
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function TakedownPage({ searchParams }: Props) {
  const { question } = await searchParams;
  const questionId = uuidSchema.safeParse(question).success ? String(question) : null;
  const officer = process.env.GRIEVANCE_OFFICER_NAME?.trim();

  return (
    <PageContainer width="reading">
      <div className="space-y-2">
        <PageHeader title="Report a problem or ask for removal" />
        <p className="text-sm text-muted-foreground">
          For employers, candidates and anyone else. You do not need an account.
          {questionId ? " This report is about the question you came from." : " Name the question or page in the box."}
        </p>
      </div>
      <TakedownForm questionId={questionId} />
      <p className="text-sm text-muted-foreground">
        {officer ? `Grievance officer: ${officer}. ` : ""}We acknowledge a request within 24 hours and aim to resolve it within 7 days. You can also email{" "}
        <a className="underline" href={`mailto:${PRIVACY_EMAIL}`}>
          {PRIVACY_EMAIL}
        </a>
        .
      </p>
    </PageContainer>
  );
}
