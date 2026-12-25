'use client'

import { UserPlus } from 'lucide-react'
import { useActionState } from 'react'
import { toast } from 'sonner'

import { addMember } from '@/app/lib/actions'
import { idleState, type ActionState } from '@/app/lib/definitions'
import { copyInviteLink } from '@/components/library/copy-invite-link'
import { useActionFeedback } from '@/components/library/use-action-feedback'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function AddMemberForm({ libraryId }: { libraryId: number }) {
  const [state, formAction, pending] = useActionState<ActionState<{ memberId: number; name: string }>, FormData>(
    addMember.bind(null, libraryId),
    idleState,
  )

  useActionFeedback(state, (result) => {
    // Offer the next step right away: copying the new member's invite link.
    const added = result.data
    if (added) {
      toast('Next: send their invite link', {
        action: { label: 'Copy link', onClick: () => copyInviteLink(added.memberId, added.name) },
        duration: 10000,
      })
    }
  })

  const error = state.fieldErrors?.name
  return (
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
          They&apos;ll get a private link to join with their FamilyShelf account.
        </p>
      )}
    </form>
  )
}
