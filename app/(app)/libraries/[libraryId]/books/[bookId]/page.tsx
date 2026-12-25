import { Pencil } from 'lucide-react'
import Link from 'next/link'
import { Suspense } from 'react'

import { loadBook } from '../load-book'
import { MemberProgressList } from '@/components/books/member-progress-list'
import { ProgressForm } from '@/components/books/progress-form'
import { PageHeader } from '@/components/library/page-header'
import { LibraryDetailSkeleton } from '@/components/library/skeletons'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

const dateFormat = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'long', year: 'numeric' })

export default function BookPage({ params }: PageProps<'/libraries/[libraryId]/books/[bookId]'>) {
  return (
    <Suspense fallback={<LibraryDetailSkeleton />}>
      <BookContent params={params} />
    </Suspense>
  )
}

async function BookContent({ params }: { params: Promise<{ libraryId: string; bookId: string }> }) {
  const { detail, book } = await loadBook(params)
  const libraryId = detail.library.id

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={book.title}
        description={
          <>
            by <span className="text-foreground">{book.author}</span>
            <span className="block text-xs sm:inline">
              <span className="hidden sm:inline"> · </span>
              Added {book.addedByName ? `by ${book.addedByName} ` : ''}on {dateFormat.format(new Date(book.createdAt))}
            </span>
          </>
        }
        back={{ href: `/libraries/${libraryId}/books`, label: 'Books' }}
        actions={
          <Link
            href={`/libraries/${libraryId}/books/${book.id}/edit`}
            className={buttonVariants({ variant: 'outline', size: 'lg', className: 'w-full sm:w-auto' })}
          >
            <Pencil aria-hidden />
            Edit book
          </Link>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>My progress</CardTitle>
          <CardDescription>Only you can change this. Everyone in the library can see it.</CardDescription>
        </CardHeader>
        <CardContent>
          {/* key: reset the form state when the saved progress changes */}
          <ProgressForm
            key={`${book.myProgress?.status}-${book.myProgress?.currentPage}`}
            bookId={book.id}
            current={book.myProgress}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b">
          <CardTitle>Everyone&apos;s progress</CardTitle>
          <CardDescription>
            {book.progress.length === 0
              ? 'Nobody has tracked this book yet.'
              : `${book.progress.length} of ${detail.members.length} members are tracking this book.`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <MemberProgressList
            members={detail.members}
            progress={book.progress}
            currentMemberId={detail.currentMemberId}
          />
        </CardContent>
      </Card>
    </div>
  )
}
