import { Suspense } from 'react'

import { loadBook } from '../../load-book'
import { BookForm } from '@/components/books/book-form'
import { DeleteBookButton } from '@/components/books/delete-book-button'
import { PageHeader } from '@/components/library/page-header'
import { LibraryDetailSkeleton } from '@/components/library/skeletons'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export default function EditBookPage({ params }: PageProps<'/libraries/[libraryId]/books/[bookId]/edit'>) {
  return (
    <Suspense fallback={<LibraryDetailSkeleton />}>
      <EditBookContent params={params} />
    </Suspense>
  )
}

async function EditBookContent({ params }: { params: Promise<{ libraryId: string; bookId: string }> }) {
  const { detail, book } = await loadBook(params, '/edit')
  const libraryId = detail.library.id

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Edit book"
        description={book.title}
        back={{ href: `/libraries/${libraryId}/books/${book.id}`, label: 'Back to book' }}
      />

      <Card>
        <CardContent>
          <BookForm
            key={`${book.title}-${book.author}`}
            mode="edit"
            libraryId={libraryId}
            bookId={book.id}
            defaultTitle={book.title}
            defaultAuthor={book.author}
          />
        </CardContent>
      </Card>

      <Card className="ring-destructive/30">
        <CardHeader>
          <CardTitle className="text-destructive">Delete book</CardTitle>
          <CardDescription>
            Removes it for everyone, along with all reading progress for it.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DeleteBookButton libraryId={libraryId} bookId={book.id} title={book.title} />
        </CardContent>
      </Card>
    </div>
  )
}
