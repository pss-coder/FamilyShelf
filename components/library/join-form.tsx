'use client'

import { useRouter } from 'next/navigation'
import { useActionState } from 'react'

import { acceptInvite } from '@/app/lib/actions'
import { idleState, type ActionState } from '@/app/lib/definitions'
import { TextField } from '@/components/library/field'
import { useActionFeedback } from '@/components/library/use-action-feedback'
import { Button } from '@/components/ui/button'

export function JoinForm({ token, defaultName }: { token: string; defaultName: string }) {
  const router = useRouter()
  const [state, formAction, pending] = useActionState<ActionState<{ libraryId: number }>, FormData>(
    acceptInvite.bind(null, token),
    idleState,
  )

  useActionFeedback(state, (result) => {
    if (result.data) router.push(`/libraries/${result.data.libraryId}`)
  })

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <TextField
        id="join-name"
        name="name"
        label="Your name"
        defaultValue={state.fields?.name ?? defaultName}
        maxLength={80}
        required
        error={state.fieldErrors?.name}
        hint="This is how other members will see you."
      />
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? 'Joining…' : 'Join library'}
      </Button>
    </form>
  )
}
