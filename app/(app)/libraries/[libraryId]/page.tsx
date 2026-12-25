import { BookPlus, Library as LibraryIcon, Pencil, Users } from 'lucide-react'
import Link from 'next/link'
import { Suspense } from 'react'

import { loadLibrary } from './load-library'
import { getLibraryBooks } from '@/app/lib/data'
import { BookList } from '@/components/books/book-list'
import { DeleteLibraryButton, LeaveLibraryButton } from '@/components/library/library-danger-actions'
import { MemberList } from '@/components/library/member-list'
import { PageHeader } from '@/components/library/page-header'
import { RoleBadge } from '@/components/library/role-badge'
import { LibraryDetailSkeleton } from '@/components/library/skeletons'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export default function LibraryPage({ params }: PageProps<'/libraries/[libraryId]'>) {
  return (
    <Suspense fallback={<LibraryDetailSkeleton />}>
      <LibraryContent params={params} />
    </Suspense>
  )
}

async function LibraryContent({ params }: { params: Promise<{ libraryId: string }> }) {
  const detail = await loadLibrary(params)
  const books = await getLibraryBooks(detail)
  const recentBooks = books.slice(0, 5)
  const { library, currentRole, members } = detail
  const isOwner = currentRole === 'owner'

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={library.name}
        description={
          <span className="inline-flex items-center gap-2">
            Your role <RoleBadge role={currentRole} />
          </span>
        }
        back={{ href: '/libraries', label: 'Your libraries' }}
        actions={
          isOwner && (
            <Link
              href={`/libraries/${library.id}/edit`}
              className={buttonVariants({ variant: 'outline', size: 'lg', className: 'w-full sm:w-auto' })}
            >
              <Pencil aria-hidden />
              Edit library
            </Link>
          )
        }
      />

      <Card>
        <CardHeader className="border-b">
          <CardTitle className="flex items-center gap-2">
            <Users className="size-4 text-muted-foreground" aria-hidden />
            Members
          </CardTitle>
          <CardDescription>
            {members.length} {members.length === 1 ? 'person' : 'people'} share this library.
          </CardDescription>
          {isOwner && (
            <CardAction>
              <Link href={`/libraries/${library.id}/members`} className={buttonVariants({ size: 'sm' })}>
                Manage
              </Link>
            </CardAction>
          )}
        </CardHeader>
        <CardContent>
          <MemberList detail={detail} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b">
          <CardTitle className="flex items-center gap-2">
            <LibraryIcon className="size-4 text-muted-foreground" aria-hidden />
            Books
          </CardTitle>
          <CardDescription>
            {books.length === 0
              ? 'No books yet. Anyone in the library can add one.'
              : `${books.length} ${books.length === 1 ? 'book' : 'books'} on the shelf.`}
          </CardDescription>
          <CardAction>
            <Link href={`/libraries/${library.id}/books/new`} className={buttonVariants({ size: 'sm' })}>
              <BookPlus aria-hidden />
              Add
            </Link>
          </CardAction>
        </CardHeader>
        {books.length > 0 && (
          <CardContent className="flex flex-col gap-2">
            <BookList libraryId={library.id} books={recentBooks} />
            <Link
              href={`/libraries/${library.id}/books`}
              className={buttonVariants({ variant: 'outline', className: 'w-full sm:w-auto sm:self-start' })}
            >
              {books.length > recentBooks.length ? `View all ${books.length} books` : 'Manage books'}
            </Link>
          </CardContent>
        )}
      </Card>

      <div className="flex justify-end border-t pt-6">
        {isOwner ? (
          <DeleteLibraryButton libraryId={library.id} libraryName={library.name} />
        ) : (
          <LeaveLibraryButton libraryId={library.id} libraryName={library.name} />
        )}
      </div>
    </div>
  )
}
