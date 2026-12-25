import { Suspense } from 'react'

import { loadLibrary } from '../../load-library'
import { BookForm } from '@/components/books/book-form'
import { PageHeader } from '@/components/library/page-header'
import { LibraryDetailSkeleton } from '@/components/library/skeletons'
import { Card, CardContent } from '@/components/ui/card'

export default function NewBookPage({ params }: PageProps<'/libraries/[libraryId]/books/new'>) {
  return (
    <Suspense fallback={<LibraryDetailSkeleton />}>
      <NewBookContent params={params} />
    </Suspense>
  )
}

async function NewBookContent({ params }: { params: Promise<{ libraryId: string }> }) {
  // Loading the library first means non-members get Not Found, not a form.
  const { library } = await loadLibrary(params, '/books/new')

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Add a book"
        description={`It will be shared with everyone in ${library.name}.`}
        back={{ href: `/libraries/${library.id}/books`, label: 'Books' }}
      />
      <Card>
        <CardContent>
          <BookForm mode="add" libraryId={library.id} />
        </CardContent>
      </Card>
    </div>
  )
}
