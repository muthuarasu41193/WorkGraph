import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { BackLink } from "@/components/vault/BackLink";
import type { Metadata } from "next";
import Link from "next/link";

import licences from "@/lib/questions/open-source/data/licences.json";
import { LICENCE_URLS, OPEN_SOURCES, repoUrl, type OpenSourceId } from "@/lib/questions/open-source/sources";

export const metadata: Metadata = {
  title: "Question credits and licences | WorkGraph",
  description: "The open-source projects some WorkGraph practice questions come from, and their licences.",
  alternates: { canonical: "/interview-vault/questions/credits" },
};

export default function CreditsPage() {
  return (
    <PageContainer width="reading">
      <div className="space-y-2">
        <BackLink href="/interview-vault/questions">Interview questions</BackLink>
        <PageHeader title="Question credits and licences" />
        <p className="text-sm text-muted-foreground">
          Questions marked Open source come from these public projects. WorkGraph reformatted them as plain text and added
          tags, retitled some, added notes marked as WorkGraph notes, and shortened the longest ones. Each question links to its original, which is free to read. None of them
          says what any company asks, and none of these authors endorses WorkGraph. Questions marked Practice were written by
          WorkGraph, with AI help, and come from none of these projects.
        </p>
      </div>
      {(Object.keys(OPEN_SOURCES) as OpenSourceId[]).map((id) => {
        const source = OPEN_SOURCES[id];
        return (
          <section key={id} aria-labelledby={id} className="space-y-2">
            <h2 id={id} className="text-lg font-semibold">
              {source.name}
            </h2>
            <p className="text-sm">
              By {source.author}.{" "}
              <a href={repoUrl(id)} target="_blank" rel="noopener noreferrer" className="underline">
                Source
              </a>
              {" · "}
              <a href={LICENCE_URLS[source.licence]} target="_blank" rel="noopener noreferrer" className="underline">
                {source.licence}
              </a>
            </p>
            {"notice" in source ? <p className="text-sm">{source.notice}</p> : null}
            <pre tabIndex={0} className="max-h-64 overflow-auto whitespace-pre-wrap rounded-md border p-3 text-xs">
              {licences[id].text}
            </pre>
          </section>
        );
      })}
    </PageContainer>
  );
}
