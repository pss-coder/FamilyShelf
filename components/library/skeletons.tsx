import { Skeleton } from '@/components/ui/skeleton'

export function PageHeaderSkeleton() {
  return (
    <div className="space-y-2">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-4 w-72 max-w-full" />
    </div>
  )
}

export function LibraryListSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading libraries">
      <PageHeaderSkeleton />
      <div className="grid gap-3 sm:grid-cols-2">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-[84px] rounded-xl" />
        ))}
      </div>
    </div>
  )
}

export function LibraryDetailSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading library">
      <PageHeaderSkeleton />
      <Skeleton className="h-64 rounded-xl" />
    </div>
  )
}
