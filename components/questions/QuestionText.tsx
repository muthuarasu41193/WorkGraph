/** Imported text: paragraphs and code blocks. Always rendered as text, never as HTML. */
import { splitBlocks } from "@/lib/questions/open-source/text";

export function QuestionText({ text }: { text: string }) {
  return (
    <div className="space-y-3">
      {splitBlocks(text).map((block, i) =>
        block.code ? (
          <pre key={i} tabIndex={0} className="overflow-x-auto rounded-md bg-muted p-3 text-sm">
            <code>{block.text}</code>
          </pre>
        ) : (
          <p key={i} className="whitespace-pre-wrap break-words">
            {block.text}
          </p>
        ),
      )}
    </div>
  );
}
