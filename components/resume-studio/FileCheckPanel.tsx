import { messages } from "@/lib/messages"
import type { FileCheckResult, FileCheckSection } from "@/lib/talent-intelligence/services/ats-analyzer"

const STATUS_TEXT: Record<FileCheckSection["status"], string> = {
  good: messages.fileCheckGood,
  warning: messages.fileCheckPartly,
  critical: messages.fileCheckNeedsWork,
}

/** Points per section for the file readability check. Pure markup, so a server page can render it too. */
export function FileCheckPanel({ result }: { result: FileCheckResult }) {
  return (
    <section
      aria-labelledby="file-check-title"
      className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-border-default bg-surface p-3"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="file-check-title" className="text-role-title">{messages.fileCheckTitle}</h2>
        <p className="text-role-title">{`${result.score} / 100`}</p>
      </div>
      <p className="text-role-caption text-fg-secondary">{messages.fileCheckEstimate}</p>
      <ul className="flex flex-col gap-3">
        {result.sections.map((entry) => (
          <li key={entry.id} className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-medium">{entry.label}</span>
              <span>
                {`${entry.points} / ${entry.max}`}{" "}
                <span className="text-role-caption text-fg-secondary">{STATUS_TEXT[entry.status]}</span>
              </span>
            </div>
            <p className="text-role-caption">{entry.observation}</p>
            {entry.recommendation && <p className="text-role-caption text-fg-secondary">{entry.recommendation}</p>}
          </li>
        ))}
      </ul>
    </section>
  )
}
