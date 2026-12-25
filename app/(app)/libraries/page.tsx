import { LibraryBig, Plus } from 'lucide-react'
import Link from 'next/link'
import { Suspense } from 'react'

import { requireUser } from '@/app/lib/auth'
import { getMyLibraries } from '@/app/lib/data'
import { EmptyState } from '@/components/library/empty-state'
import { LibraryCard } from '@/components/library/library-card'
import { PageHeader } from '@/components/library/page-header'
import { LibraryListSkeleton } from '@/components/library/skeletons'
import { buttonVariants } from '@/components/ui/button'

export default function LibrariesPage() {
  return (
    <Suspense fallback={<LibraryListSkeleton />}>
      <LibrariesContent />
    </Suspense>
  )
}

const createButton = (
  <Link href="/libraries/new" className={buttonVariants({ size: 'lg', className: 'w-full sm:w-auto' })}>
    <Plus aria-hidden />
    Create library
  </Link>
)

async function LibrariesContent() {
  const user = await requireUser('/libraries')
  const libraries = await getMyLibraries(user.id)
  // Guests (joined with a link) can't create libraries; the database enforces this too.
  const canCreate = !user.isAnonymous

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Your libraries"
        description="Libraries you own or have joined."
        actions={canCreate && libraries.length > 0 ? createButton : undefined}
      />
      {libraries.length === 0 ? (
        canCreate ? (
          <EmptyState
            icon={<LibraryBig />}
            title="You have no library yet"
            description="Create one for your household, or ask a family member for a link."
            action={createButton}
          />
        ) : (
          <EmptyState
            icon={<LibraryBig />}
            title="No library on this device"
            description="Your link may have been reset or opened on another device. Open your link again, or ask the library owner for a new one."
          />
        )
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {libraries.map((library) => (
            <LibraryCard key={library.id} library={library} />
          ))}
        </div>
      )}
    </div>
  )
}
