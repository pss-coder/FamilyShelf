'use client'

import { useRouter } from 'next/navigation'
import { useActionState } from 'react'

import { createLibrary, renameLibrary } from '@/app/lib/actions'
import { idleState, type ActionState } from '@/app/lib/definitions'
import { TextField } from '@/components/library/field'
import { useActionFeedback } from '@/components/library/use-action-feedback'
import { Button } from '@/components/ui/button'

type LibraryNameFormProps =
  | { mode: 'create' }
  | { mode: 'rename'; libraryId: number; defaultName: string }

export function LibraryNameForm(props: LibraryNameFormProps) {
  const router = useRouter()

  // One form for both create and rename. `bind` pre-fills the libraryId
  // argument, so the action receives (libraryId, prevState, formData).
  const action =
    props.mode === 'create' ? createLibrary : renameLibrary.bind(null, props.libraryId)

  const [state, formAction, pending] = useActionState<ActionState<{ libraryId: number }>, FormData>(
    action,
    idleState,
  )

  useActionFeedback(state, (result) => {
    // After creating, go to Members so the owner can invite people (as in the wireframe).
    if (props.mode === 'create' && result.data) {
      router.push(`/libraries/${result.data.libraryId}/members`)
    }
  })

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <TextField
        id="library-name"
        name="name"
        label="Library name"
        placeholder="e.g. The Tan family shelf"
        defaultValue={state.fields?.name ?? (props.mode === 'rename' ? props.defaultName : undefined)}
        maxLength={80}
        required
        autoFocus={props.mode === 'create'}
        error={state.fieldErrors?.name}
        hint="Everyone in the library will see this name."
      />
      <Button type="submit" size="lg" className="w-full sm:w-auto sm:self-start" disabled={pending}>
        {props.mode === 'create'
          ? pending
            ? 'Creating…'
            : 'Create library'
          : pending
            ? 'Saving…'
            : 'Save name'}
      </Button>
    </form>
  )
}
