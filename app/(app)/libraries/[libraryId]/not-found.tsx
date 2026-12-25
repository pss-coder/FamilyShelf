import { SearchX } from 'lucide-react'
import Link from 'next/link'

import { EmptyState } from '@/components/library/empty-state'
import { buttonVariants } from '@/components/ui/button'

export default function LibraryNotFound() {
  return (
    <EmptyState
      icon={<SearchX />}
      title="Library not found"
      description="It may have been deleted, or you don't have access to it."
      action={
        <Link href="/libraries" className={buttonVariants({ variant: 'outline' })}>
          Back to your libraries
        </Link>
      }
    />
  )
}
