'use client'

import { LogOut, Trash2 } from 'lucide-react'
import { useRouter } from 'next/navigation'

import { deleteLibrary, leaveLibrary } from '@/app/lib/actions'
import { ConfirmDialog } from '@/components/library/confirm-dialog'
import { Button } from '@/components/ui/button'

type Props = { libraryId: number; libraryName: string }

export function DeleteLibraryButton({ libraryId, libraryName }: Props) {
  const router = useRouter()
  return (
    <ConfirmDialog
      trigger={
        <Button variant="destructive" size="lg" className="w-full sm:w-auto">
          <Trash2 aria-hidden />
          Delete library
        </Button>
      }
      title={`Delete “${libraryName}”?`}
      description="This permanently deletes the library and removes everyone's access to it. You can't undo this."
      confirmLabel="Delete library"
      pendingLabel="Deleting…"
      onConfirm={() => deleteLibrary(libraryId)}
      onSuccess={() => router.push('/libraries')}
    />
  )
}

export function LeaveLibraryButton({ libraryId, libraryName }: Props) {
  const router = useRouter()
  return (
    <ConfirmDialog
      trigger={
        <Button variant="destructive" size="lg" className="w-full sm:w-auto">
          <LogOut aria-hidden />
          Leave library
        </Button>
      }
      title={`Leave “${libraryName}”?`}
      description="You'll lose access to this library. An owner would need to invite you again."
      confirmLabel="Leave library"
      pendingLabel="Leaving…"
      onConfirm={() => leaveLibrary(libraryId)}
      onSuccess={() => router.push('/libraries')}
    />
  )
}
