'use client'

import { useState, useTransition } from 'react'
import { toast } from 'sonner'

import type { ActionState } from '@/app/lib/definitions'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'

type ConfirmDialogProps<T> = {
  /** The element that opens the dialog, usually a Button. */
  trigger: React.ReactElement
  title: string
  description: React.ReactNode
  confirmLabel: string
  pendingLabel: string
  onConfirm: () => Promise<ActionState<T>>
  /** Runs after a successful action, with its result (e.g. to show a new link). */
  onSuccess?: (result: ActionState<T>) => void
}

/**
 * A "Are you sure?" dialog for destructive actions. It stays open while the
 * action runs (so the person sees progress), closes only on success, and
 * reports the outcome with a toast.
 */
export function ConfirmDialog<T = undefined>({
  trigger,
  title,
  description,
  confirmLabel,
  pendingLabel,
  onConfirm,
  onSuccess,
}: ConfirmDialogProps<T>) {
  const [open, setOpen] = useState(false)
  const [pending, startTransition] = useTransition()

  function handleConfirm() {
    startTransition(async () => {
      const result = await onConfirm()
      if (result.status === 'success') {
        if (result.message) toast.success(result.message)
        setOpen(false)
        onSuccess?.(result)
      } else {
        toast.error(result.message ?? 'Something went wrong.')
      }
    })
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
      <AlertDialogTrigger render={trigger} />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={handleConfirm} disabled={pending}>
            {pending ? pendingLabel : confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
