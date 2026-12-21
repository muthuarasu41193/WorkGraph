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
    <div className="mx-auto max-w-2xl space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight">Report a problem or ask for removal</h1>
        <p className="text-sm text-muted-foreground">
          For employers, candidates and anyone else. You do not need an account.
          {questionId ? " This report is about the question you came from." : " Name the question or page in the box."}
        </p>
      </header>
      <TakedownForm questionId={questionId} />
      <p className="text-sm text-muted-foreground">
        {officer ? `Grievance officer: ${officer}. ` : ""}We acknowledge a request within 24 hours and aim to resolve it within 15 days. You can also email{" "}
        <a className="underline" href={`mailto:${PRIVACY_EMAIL}`}>
          {PRIVACY_EMAIL}
        </a>
        .
      </p>
    </div>
  );
}
