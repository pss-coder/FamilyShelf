import { Suspense } from 'react'

import { loadLibrary } from '../load-library'
import { DeleteLibraryButton } from '@/components/library/library-danger-actions'
import { LibraryNameForm } from '@/components/library/library-name-form'
import { OwnerOnlyNotice } from '@/components/library/owner-only-notice'
import { PageHeader } from '@/components/library/page-header'
import { LibraryDetailSkeleton } from '@/components/library/skeletons'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export default function EditLibraryPage({ params }: PageProps<'/libraries/[libraryId]/edit'>) {
  return (
    <Suspense fallback={<LibraryDetailSkeleton />}>
      <EditContent params={params} />
    </Suspense>
  )
}

async function EditContent({ params }: { params: Promise<{ libraryId: string }> }) {
  const { library, currentRole } = await loadLibrary(params, '/edit')
  if (currentRole !== 'owner') return <OwnerOnlyNotice libraryId={library.id} />

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Edit library"
        description={library.name}
        back={{ href: `/libraries/${library.id}`, label: 'Back to library' }}
      />

      <Card>
        <CardHeader>
          <CardTitle>Library name</CardTitle>
        </CardHeader>
        <CardContent>
          {/* key: remount with the saved name after a rename */}
          <LibraryNameForm key={library.name} mode="rename" libraryId={library.id} defaultName={library.name} />
        </CardContent>
      </Card>

      <Card className="ring-destructive/30">
        <CardHeader>
          <CardTitle className="text-destructive">Danger zone</CardTitle>
          <CardDescription>
            Deleting the library removes it for every member. This can&apos;t be undone.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DeleteLibraryButton libraryId={library.id} libraryName={library.name} />
        </CardContent>
      </Card>
    </div>
  )
}
