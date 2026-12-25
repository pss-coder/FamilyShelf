import { BookPlus, LibraryBig } from 'lucide-react'
import Link from 'next/link'
import { Suspense } from 'react'

import { loadLibrary } from '../load-library'
import { getLibraryBooks } from '@/app/lib/data'
import { BookList } from '@/components/books/book-list'
import { EmptyState } from '@/components/library/empty-state'
import { PageHeader } from '@/components/library/page-header'
import { LibraryDetailSkeleton } from '@/components/library/skeletons'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'

export default function BooksPage({ params }: PageProps<'/libraries/[libraryId]/books'>) {
  return (
    <Suspense fallback={<LibraryDetailSkeleton />}>
      <BooksContent params={params} />
    </Suspense>
  )
}

async function BooksContent({ params }: { params: Promise<{ libraryId: string }> }) {
  const detail = await loadLibrary(params, '/books')
  const books = await getLibraryBooks(detail)
  const libraryId = detail.library.id

  const addButton = (
    <Link
      href={`/libraries/${libraryId}/books/new`}
      className={buttonVariants({ size: 'lg', className: 'w-full sm:w-auto' })}
    >
      <BookPlus aria-hidden />
      Add book
    </Link>
  )

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Books"
        description={`${books.length} ${books.length === 1 ? 'book' : 'books'} in ${detail.library.name}. Anyone in the library can add or edit them.`}
        back={{ href: `/libraries/${libraryId}`, label: 'Back to library' }}
        actions={books.length > 0 ? addButton : undefined}
      />
      {books.length === 0 ? (
        <EmptyState
          icon={<LibraryBig />}
          title="No books yet"
          description="Add the first book to your family's shelf."
          action={addButton}
        />
      ) : (
        <Card>
          <CardContent>
            <BookList libraryId={libraryId} books={books} searchable />
          </CardContent>
        </Card>
      )}
    </div>
  )
}
