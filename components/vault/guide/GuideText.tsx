import { splitCodeBlocks } from "@/lib/vault/code-blocks";

/** Plain text a person typed, with ``` blocks shown as code. */
export function GuideText({ text }: { text: string }) {
  return (
    <div className="space-y-2">
      {splitCodeBlocks(text).map((block, index) =>
        block.code ? (
          <CodeBlock key={index} code={block.value} />
        ) : (
          <p key={index} className="whitespace-pre-line text-role-body text-ink [overflow-wrap:anywhere]">
            {block.value}
          </p>
        ),
      )}
    </div>
  );
}

export function CodeBlock({ code }: { code: string }) {
  return (
    <pre tabIndex={0} className="max-w-full overflow-x-auto rounded-control bg-surface-sunken p-3 text-role-caption text-ink">
      <code>{code}</code>
    </pre>
  );
}

/** Editor text, already cleaned on the server. */
export function GuideHtml({ html }: { html: string }) {
  return (
    <div
      className="prose prose-sm max-w-none [overflow-wrap:anywhere] dark:prose-invert [&_pre]:overflow-x-auto"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
