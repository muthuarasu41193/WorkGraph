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
      . Adapted by WorkGraph: edited into plain text, sometimes shortened or retitled, with tags and marked WorkGraph
      notes added. It is not a question any company asked, and the authors do not endorse WorkGraph.{" "}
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

/** For an imported row that the current bundle no longer describes. */
export function OpenSourceFallbackCredit() {
  return (
    <p className="rounded-xl border p-4 text-sm text-muted-foreground">
      From a public open-source project, adapted by WorkGraph. It is not a question any company asked.{" "}
      <Link href={CREDITS_PATH} className="underline">
        Sources and licence notices
      </Link>
    </p>
  );
}
