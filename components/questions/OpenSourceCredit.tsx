/** Who wrote an imported question and under which licence. Public: shown even while the text is locked. */
import Link from "next/link";

import { LICENCE_URLS, OPEN_SOURCES, repoUrl } from "@/lib/questions/open-source/sources";
import type { OpenQuestionMeta } from "@/lib/questions/open-source/types";

export const CREDITS_PATH = "/interview-vault/questions/credits";

export function OpenSourceCredit({ question }: { question: Pick<OpenQuestionMeta, "source" | "sourceUrl"> }) {
  const source = OPEN_SOURCES[question.source];
  return (
    <p className="rounded-xl border p-4 text-sm text-muted-foreground">
      From{" "}
      <a href={repoUrl(question.source)} target="_blank" rel="noopener noreferrer" className="underline">
        {source.name}
      </a>{" "}
      by {source.author}, licensed{" "}
      <a href={LICENCE_URLS[source.licence]} target="_blank" rel="noopener noreferrer" className="underline">
        {source.licence}
      </a>
      . WorkGraph reformatted the text and added tags. It is not a question any company asked, and the authors do not
      endorse WorkGraph.{" "}
      <a href={question.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">
        Read the original free
      </a>
      {" · "}
      <Link href={CREDITS_PATH} className="underline">
        Licence notices
      </Link>
    </p>
  );
}
