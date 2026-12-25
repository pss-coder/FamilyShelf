import { BookCheck, BookOpen, Bookmark } from 'lucide-react'

import type { ReadingStatus } from '@/app/lib/definitions'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

export const READING_STATUS_META: Record<
  ReadingStatus,
  { label: string; icon: typeof BookOpen; className: string }
> = {
  not_started: { label: 'Not started', icon: Bookmark, className: 'bg-muted text-muted-foreground' },
  reading: { label: 'Reading', icon: BookOpen, className: 'bg-primary/10 text-primary' },
  finished: { label: 'Finished', icon: BookCheck, className: 'bg-primary text-primary-foreground' },
}

export function ReadingStatusBadge({
  status,
  currentPage,
  className,
}: {
  status: ReadingStatus
  currentPage?: number | null
  className?: string
}) {
  const meta = READING_STATUS_META[status]
  const Icon = meta.icon
  return (
    <Badge className={cn('border-transparent', meta.className, className)}>
      <Icon aria-hidden />
      {meta.label}
      {status === 'reading' && currentPage != null && <span className="opacity-80">· p. {currentPage}</span>}
    </Badge>
  )
}
