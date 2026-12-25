import { UserPlus } from 'lucide-react'
import Link from 'next/link'
import { Suspense } from 'react'

import { requireUser } from '@/app/lib/auth'
import { EmptyState } from '@/components/library/empty-state'
import { LibraryNameForm } from '@/components/library/library-name-form'
import { PageHeader } from '@/components/library/page-header'
import { LibraryDetailSkeleton } from '@/components/library/skeletons'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'

export default function NewLibraryPage() {
  return (
    <Suspense fallback={<LibraryDetailSkeleton />}>
      <NewLibraryContent />
    </Suspense>
  )
}

async function NewLibraryContent() {
  const user = await requireUser('/libraries/new')

  // Only account holders own libraries: a guest who clears their cookies
  // would leave a library nobody can manage.
  if (user.isAnonymous) {
    return (
      <EmptyState
        icon={<UserPlus />}
        title="Create an account to start a library"
        description="You're signed in as a guest with a member link. Guests can use libraries they're invited to, but only account holders can create one."
        action={
          <Link href="/libraries" className={buttonVariants({ variant: 'outline' })}>
            Back to your libraries
          </Link>
        }
      />
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Create a library"
        description="You'll be its owner. Next, you can invite your family."
        back={{ href: '/libraries', label: 'Your libraries' }}
      />
      <Card>
        <CardContent>
          <LibraryNameForm mode="create" />
        </CardContent>
      </Card>
    </div>
  )
}
