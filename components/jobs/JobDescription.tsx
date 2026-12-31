import { Text } from "@/components/ui/text"
import { parseJobPosting, type Block } from "@/lib/job-sections"

/** Bullets that follow each other are one list. */
function groups(blocks: Block[]) {
  const out: { bullet: boolean; lines: string[] }[] = []
  for (const block of blocks) {
    const last = out[out.length - 1]
    if (last && last.bullet && block.bullet) last.lines.push(block.text)
    else out.push({ bullet: block.bullet, lines: [block.text] })
  }
  return out
}

/** A posting's text under its own headings. Used by the list's side panel and the full job page. */
export function JobDescription({ raw, empty }: { raw: string; empty: string }) {
  const { details, sections } = parseJobPosting(raw)
  if (!sections.length && !details.length) return <Text role="body" className="mt-2">{empty}</Text>
  return (
    <div className="mt-2 space-y-4 break-words">
      {details.length ? (
        <dl className="grid gap-x-4 gap-y-2 rounded-card bg-surface-sunken p-3 sm:grid-cols-[auto_1fr]">
          {details.map((detail, index) => (
            <div key={index} className="contents">
              <dt className="text-role-body-small text-ink-muted">{detail.label}</dt>
              <dd className="text-role-body-small text-ink">{detail.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {sections.map((section, index) => (
        <div key={index} className="space-y-2">
          {section.title ? <p className="text-role-body font-semibold text-ink">{section.title}</p> : null}
          {groups(section.blocks).map((group, at) =>
            group.bullet ? (
              <ul key={at} className="list-disc space-y-1 pl-5">
                {group.lines.map((line, row) => (
                  <li key={row} className="text-role-body text-ink">{line}</li>
                ))}
              </ul>
            ) : (
              <Text key={at} role="body">{group.lines[0]}</Text>
            ),
          )}
        </div>
      ))}
    </div>
  )
}
