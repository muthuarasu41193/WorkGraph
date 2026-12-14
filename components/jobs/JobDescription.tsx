import { Text } from "@/components/ui/text"
import { parseJobSections, type Block } from "@/lib/job-sections"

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
  const sections = parseJobSections(raw)
  if (!sections.length) return <Text role="body" className="mt-2">{empty}</Text>
  return (
    <div className="mt-2 space-y-4 break-words">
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
