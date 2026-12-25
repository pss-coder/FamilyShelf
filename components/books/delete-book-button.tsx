'use client'

import { Trash2 } from 'lucide-react'
import { useRouter } from 'next/navigation'

import { deleteBook } from '@/app/lib/actions'
import { ConfirmDialog } from '@/components/library/confirm-dialog'
import { Button } from '@/components/ui/button'

export function DeleteBookButton({
  libraryId,
  bookId,
  title,
}: {
  libraryId: number
  bookId: number
  title: string
}) {
  const router = useRouter()
  return (
    <ConfirmDialog
      trigger={
        <Button variant="destructive" size="lg" className="w-full sm:w-auto">
          <Trash2 aria-hidden />
          Delete book
        </Button>
      }
      title={`Delete “${title}”?`}
      description="It's removed from the library for everyone, along with everyone's reading progress for it. You can't undo this."
      confirmLabel="Delete book"
      pendingLabel="Deleting…"
      onConfirm={() => deleteBook(libraryId, bookId)}
      onSuccess={() => router.push(`/libraries/${libraryId}/books`)}
    />
  )
}
