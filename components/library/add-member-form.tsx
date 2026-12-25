'use client'

import { UserPlus } from 'lucide-react'
import { useActionState, useState } from 'react'

import { addMember } from '@/app/lib/actions'
import { idleState, type ActionState } from '@/app/lib/definitions'
import { ShowLinkDialog } from '@/components/library/show-link-dialog'
import { useActionFeedback } from '@/components/library/use-action-feedback'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function AddMemberForm({ libraryId }: { libraryId: number }) {
  const [state, formAction, pending] = useActionState<ActionState<{ memberId: number; name: string; path: string }>, FormData>(
    addMember.bind(null, libraryId),
    idleState,
  )

  // The new member's link, shown once in a dialog.
  const [newLink, setNewLink] = useState<{ name: string; path: string } | null>(null)

  useActionFeedback(state, (result) => {
    if (result.data) setNewLink({ name: result.data.name, path: result.data.path })
  })

  const error = state.fieldErrors?.name
  return (
    <>
    <form action={formAction} className="grid gap-2">
      <Label htmlFor="member-name">Name</Label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          id="member-name"
          name="name"
          placeholder="e.g. Grandma"
          defaultValue={state.fields?.name}
          maxLength={80}
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'member-name-error' : 'member-name-hint'}
          className="h-10 sm:h-9"
        />
        <Button type="submit" size="lg" className="h-10 sm:h-9" disabled={pending}>
          <UserPlus aria-hidden />
          {pending ? 'Adding…' : 'Add member'}
        </Button>
      </div>
      {error ? (
        <p id="member-name-error" className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : (
        <p id="member-name-hint" className="text-xs text-muted-foreground">
          You&apos;ll get a private link to send them. No account needed.
        </p>
      )}
    </form>
    <ShowLinkDialog
      path={newLink?.path ?? null}
      memberName={newLink?.name ?? ''}
      onClose={() => setNewLink(null)}
    />
    </>
  )
}
