import { notFound } from 'next/navigation'

import { requireUser } from '@/app/lib/auth'
import { getLibraryDetail, parseLibraryId } from '@/app/lib/data'

/**
 * Shared loader for /libraries/[libraryId]/*. A malformed id, a missing
 * library and a library you're not in all give the same Not Found, so a
 * guessed id tells an outsider nothing.
 */
export async function loadLibrary(params: Promise<{ libraryId: string }>, subPath = '') {
  const { libraryId: raw } = await params
  const user = await requireUser(`/libraries/${raw}${subPath}`)

  const libraryId = parseLibraryId(raw)
  if (libraryId === null) notFound()

  const detail = await getLibraryDetail(libraryId, user.id)
  if (!detail) notFound()

  return detail
}
