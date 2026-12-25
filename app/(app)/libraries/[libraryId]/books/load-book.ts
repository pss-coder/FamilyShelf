import { notFound } from 'next/navigation'

import { loadLibrary } from '../load-library'
import { getBookDetail, parseId } from '@/app/lib/data'

/**
 * Shared loader for /libraries/[libraryId]/books/[bookId]/*. A book in
 * another library, or a library you're not in, gives the same Not Found.
 */
export async function loadBook(params: Promise<{ libraryId: string; bookId: string }>, subPath = '') {
  const { bookId: rawBookId } = await params
  const detail = await loadLibrary(
    params.then(({ libraryId }) => ({ libraryId })),
    `/books/${rawBookId}${subPath}`,
  )

  const bookId = parseId(rawBookId)
  if (bookId === null) notFound()

  const book = await getBookDetail(detail, bookId)
  if (!book) notFound()

  return { detail, book }
}
