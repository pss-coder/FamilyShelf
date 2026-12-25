import { ChevronRight, Users } from 'lucide-react'
import Link from 'next/link'

import type { LibrarySummary } from '@/app/lib/definitions'
import { RoleBadge } from '@/components/library/role-badge'

export function LibraryCard({ library }: { library: LibrarySummary }) {
  return (
    <Link
      href={`/libraries/${library.id}`}
      className="group flex items-center gap-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10 transition-all hover:ring-primary/50 hover:shadow-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <div className="min-w-0 flex-1 space-y-2">
        <h2 className="truncate font-heading text-base font-medium">{library.name}</h2>
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <RoleBadge role={library.role} />
          <span className="inline-flex items-center gap-1">
            <Users className="size-3.5" aria-hidden />
            {library.memberCount} {library.memberCount === 1 ? 'member' : 'members'}
          </span>
        </div>
      </div>
      <ChevronRight
        className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
        aria-hidden
      />
    </Link>
  )
}
