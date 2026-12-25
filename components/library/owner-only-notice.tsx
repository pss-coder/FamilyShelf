import { Lock } from 'lucide-react'
import Link from 'next/link'

import { buttonVariants } from '@/components/ui/button'
import { EmptyState } from '@/components/library/empty-state'

/**
 * Shown when a member opens an owner-only page. This only explains things:
 * even without it, the database would reject every change they tried.
 */
export function OwnerOnlyNotice({ libraryId }: { libraryId: number }) {
  return (
    <EmptyState
      icon={<Lock />}
      title="Only owners can manage this library"
      description="Ask a library owner if something needs to change."
      action={
        <Link href={`/libraries/${libraryId}`} className={buttonVariants({ variant: 'outline' })}>
          Back to library
        </Link>
      }
    />
  )
}
