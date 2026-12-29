import Link from "next/link"
import { Inbox, type LucideIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Text } from "@/components/ui/text"

export function EmptyState({
  title,
  reason,
  actionLabel,
  actionHref,
  onAction,
  icon: Icon = Inbox,
}: {
  title: string
  reason: string
  actionLabel: string
  actionHref?: string
  onAction?: () => void
  icon?: LucideIcon
}) {
  return (
    <div className="flex flex-col items-center rounded-card border border-dashed border-field-border px-4 py-8 text-center">
      <span className="flex text-ink-subtle">
        <Icon aria-hidden className="size-5" strokeWidth={1.75} />
      </span>
      <Text as="h2" role="subheading" className="mt-3">{title}</Text>
      <Text role="body-small" className="mt-2 max-w-[48ch] text-ink-muted">{reason}</Text>
      {actionHref ? (
        <Button asChild variant="secondary" className="mt-4 min-h-11">
          <Link href={actionHref}>{actionLabel}</Link>
        </Button>
      ) : (
        <Button type="button" variant="secondary" className="mt-4 min-h-11" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  )
}
