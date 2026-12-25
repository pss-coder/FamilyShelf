'use client'

import { ChevronRight, Search } from 'lucide-react'
import Link from 'next/link'
import { useDeferredValue, useState } from 'react'

import type { BookSummary } from '@/app/lib/definitions'
import { ReadingStatusBadge } from '@/components/books/reading-status'
import { Input } from '@/components/ui/input'

/** Short "2 reading · 1 finished" line about everyone's progress. */
function progressSummary(book: BookSummary) {
  const reading = book.progress.filter((p) => p.status === 'reading').length
  const finished = book.progress.filter((p) => p.status === 'finished').length
  const parts = []
  if (reading) parts.push(`${reading} reading`)
  if (finished) parts.push(`${finished} finished`)
  return parts.join(' · ')
}

export function BookList({
  libraryId,
  books,
  searchable = false,
}: {
  libraryId: number
  books: BookSummary[]
  searchable?: boolean
}) {
  const [query, setQuery] = useState('')
  // Keeps typing responsive on long lists: filtering may lag a frame behind input.
  const deferredQuery = useDeferredValue(query.trim().toLowerCase())
  const visible = deferredQuery
    ? books.filter(
        (book) =>
          book.title.toLowerCase().includes(deferredQuery) ||
          book.author.toLowerCase().includes(deferredQuery),
      )
    : books

  return (
    <div className="flex flex-col gap-3">
      {searchable && (
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title or author"
            aria-label="Search books"
            className="h-10 pl-8 sm:h-9"
          />
        </div>
      )}

      {visible.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No books match “{query}”.</p>
      ) : (
        <ul className="divide-y">
          {visible.map((book) => {
            const summary = progressSummary(book)
            return (
              <li key={book.id}>
                <Link
                  href={`/libraries/${libraryId}/books/${book.id}`}
                  className="group -mx-2 flex items-center gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{book.title}</p>
                    <p className="truncate text-sm text-muted-foreground">{book.author}</p>
                    {summary && <p className="mt-1 text-xs text-muted-foreground">{summary}</p>}
                  </div>
                  {book.myProgress && (
                    <ReadingStatusBadge
                      status={book.myProgress.status}
                      currentPage={book.myProgress.currentPage}
                      className="shrink-0"
                    />
                  )}
                  <ChevronRight
                    className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                    aria-hidden
                  />
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
