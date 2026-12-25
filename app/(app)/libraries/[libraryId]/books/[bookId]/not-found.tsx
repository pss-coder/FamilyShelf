import { SearchX } from 'lucide-react'
import Link from 'next/link'

import { EmptyState } from '@/components/library/empty-state'
import { buttonVariants } from '@/components/ui/button'

export default function BookNotFound() {
  return (
    <EmptyState
      icon={<SearchX />}
      title="Book not found"
      description="It may have been deleted, or it belongs to a library you don't have access to."
      action={
        <Link href="/libraries" className={buttonVariants({ variant: 'outline' })}>
          Back to your libraries
        </Link>
      }
    />
  )
}
