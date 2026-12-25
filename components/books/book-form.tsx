'use client'

import { useRouter } from 'next/navigation'
import { useActionState } from 'react'

import { addBook, updateBook } from '@/app/lib/actions'
import { idleState, type ActionState } from '@/app/lib/definitions'
import { TextField } from '@/components/library/field'
import { useActionFeedback } from '@/components/library/use-action-feedback'
import { Button } from '@/components/ui/button'

type BookFormProps =
  | { mode: 'add'; libraryId: number }
  | { mode: 'edit'; libraryId: number; bookId: number; defaultTitle: string; defaultAuthor: string }

/** Add and edit share one form; after saving, go to the book's page. */
export function BookForm(props: BookFormProps) {
  const router = useRouter()
  const action =
    props.mode === 'add'
      ? addBook.bind(null, props.libraryId)
      : updateBook.bind(null, props.libraryId, props.bookId)

  const [state, formAction, pending] = useActionState<ActionState<{ bookId: number }>, FormData>(
    action,
    idleState,
  )

  useActionFeedback(state, (result) => {
    if (result.data) router.push(`/libraries/${props.libraryId}/books/${result.data.bookId}`)
  })

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <TextField
        id="book-title"
        name="title"
        label="Title"
        placeholder="e.g. Charlotte's Web"
        defaultValue={state.fields?.title ?? (props.mode === 'edit' ? props.defaultTitle : undefined)}
        maxLength={200}
        required
        autoFocus={props.mode === 'add'}
        error={state.fieldErrors?.title}
      />
      <TextField
        id="book-author"
        name="author"
        label="Author"
        placeholder="e.g. E. B. White"
        defaultValue={state.fields?.author ?? (props.mode === 'edit' ? props.defaultAuthor : undefined)}
        maxLength={120}
        required
        error={state.fieldErrors?.author}
      />
      <Button type="submit" size="lg" className="w-full sm:w-auto sm:self-start" disabled={pending}>
        {props.mode === 'add' ? (pending ? 'Adding…' : 'Add book') : pending ? 'Saving…' : 'Save changes'}
      </Button>
    </form>
  )
}
