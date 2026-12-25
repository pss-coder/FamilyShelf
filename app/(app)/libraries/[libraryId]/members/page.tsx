import Link from 'next/link'
import { Suspense } from 'react'

import { loadLibrary } from '../load-library'
import { AddMemberForm } from '@/components/library/add-member-form'
import { MemberList } from '@/components/library/member-list'
import { OwnerOnlyNotice } from '@/components/library/owner-only-notice'
import { PageHeader } from '@/components/library/page-header'
import { LibraryDetailSkeleton } from '@/components/library/skeletons'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export default function MembersPage({ params }: PageProps<'/libraries/[libraryId]/members'>) {
  return (
    <Suspense fallback={<LibraryDetailSkeleton />}>
      <MembersContent params={params} />
    </Suspense>
  )
}

async function MembersContent({ params }: { params: Promise<{ libraryId: string }> }) {
  const detail = await loadLibrary(params, '/members')
  const { library, currentRole, members } = detail
  if (currentRole !== 'owner') return <OwnerOnlyNotice libraryId={library.id} />

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Members"
        description={`Add family members to ${library.name} and send each one their private invite link.`}
        back={{ href: `/libraries/${library.id}`, label: 'Back to library' }}
      />

      <Card>
        <CardHeader>
          <CardTitle>Add a member</CardTitle>
          <CardDescription>
            Each invite link works once and links the person&apos;s FamilyShelf account to this library.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <AddMemberForm libraryId={library.id} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b">
          <CardTitle>
            {members.length} {members.length === 1 ? 'member' : 'members'}
          </CardTitle>
          <CardDescription>A library always needs at least one owner.</CardDescription>
        </CardHeader>
        <CardContent>
          <MemberList detail={detail} manage />
        </CardContent>
      </Card>

      <Link
        href={`/libraries/${library.id}`}
        className={buttonVariants({ size: 'lg', className: 'w-full sm:w-auto sm:self-end' })}
      >
        Done
      </Link>
    </div>
  )
}
