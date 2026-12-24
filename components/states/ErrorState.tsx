import { TriangleAlert } from "lucide-react"

import { Button } from "@/components/ui/button"
import { messages } from "@/lib/messages"

/** Something failed to load. Says what happened and offers one way forward. */
export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-card border border-danger bg-danger-wash p-4">
      <TriangleAlert aria-hidden className="size-5 shrink-0 text-danger" />
      <p className="min-w-0 flex-1 text-role-body-small text-ink">{message}</p>
      <Button type="button" variant="outline" className="min-h-11" onClick={onRetry}>
        {messages.statesTryAgain}
      </Button>
    </div>
  )
}
