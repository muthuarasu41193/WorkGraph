import { PageContainer } from "@/components/ui/page-container"

export function PageSkeleton() {
  return (
    <PageContainer gap="none" className="space-y-3 py-4">
      <div className="space-y-3" aria-hidden>
        <div className="h-9 w-48 animate-pulse rounded-control bg-surface-sunken" />
        <div className="h-4 w-72 max-w-full animate-pulse rounded-control bg-surface-sunken" />
        <div className="h-24 animate-pulse rounded-card bg-surface-sunken" />
        <div className="h-24 animate-pulse rounded-card bg-surface-sunken" />
      </div>
    </PageContainer>
  )
}
