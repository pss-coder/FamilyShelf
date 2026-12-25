'use client'

import { useActionState, useState, useTransition } from 'react'
import { toast } from 'sonner'

import { clearMyProgress, setMyProgress } from '@/app/lib/actions'
import { idleState, type MemberProgress, type ReadingStatus } from '@/app/lib/definitions'
import { READING_STATUS_META } from '@/components/books/reading-status'
import { useActionFeedback } from '@/components/library/use-action-feedback'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

const STATUSES: ReadingStatus[] = ['not_started', 'reading', 'finished']

/** The signed-in member's own progress. The server decides whose row this is. */
export function ProgressForm({ bookId, current }: { bookId: number; current: MemberProgress | null }) {
  const [state, formAction, pending] = useActionState(setMyProgress.bind(null, bookId), idleState)
  const [clearing, startClear] = useTransition()
  useActionFeedback(state)

  // Controlled so the page field can react to the chosen status.
  const [status, setStatus] = useState<ReadingStatus>(
    (state.fields?.status as ReadingStatus | undefined) ?? current?.status ?? 'reading',
  )

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">Status</legend>
        {/* Real radio inputs (visually styled as segments): keyboard and screen-reader friendly. */}
        <div className="grid grid-cols-3 gap-2">
          {STATUSES.map((value) => {
            const meta = READING_STATUS_META[value]
            const Icon = meta.icon
            const checked = status === value
            return (
              <label
                key={value}
                className={cn(
                  'flex cursor-pointer flex-col items-center gap-1.5 rounded-lg border p-3 text-center text-xs font-medium transition-colors sm:flex-row sm:justify-center sm:text-sm',
                  'has-focus-visible:ring-3 has-focus-visible:ring-ring/50',
                  checked ? 'border-primary bg-primary/10 text-primary' : 'hover:bg-muted',
                )}
              >
                <input
                  type="radio"
                  name="status"
                  value={value}
                  checked={checked}
                  onChange={() => setStatus(value)}
                  className="sr-only"
                />
                <Icon className="size-4" aria-hidden />
                {meta.label}
              </label>
            )
          })}
        </div>
        {state.fieldErrors?.status && (
          <p className="text-sm text-destructive" role="alert">
            {state.fieldErrors.status}
          </p>
        )}
      </fieldset>

      {status === 'reading' && (
        <div className="grid gap-2">
          <Label htmlFor="current-page">
            Current page <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Input
            id="current-page"
            name="currentPage"
            type="number"
            inputMode="numeric"
            min={0}
            max={100000}
            placeholder="e.g. 42"
            defaultValue={state.fields?.currentPage ?? current?.currentPage ?? undefined}
            aria-invalid={state.fieldErrors?.currentPage ? true : undefined}
            aria-describedby={state.fieldErrors?.currentPage ? 'current-page-error' : undefined}
            className="h-10 w-full sm:h-9 sm:w-40"
          />
          {state.fieldErrors?.currentPage && (
            <p id="current-page-error" className="text-sm text-destructive" role="alert">
              {state.fieldErrors.currentPage}
            </p>
          )}
        </div>
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Button type="submit" size="lg" disabled={pending || clearing}>
          {pending ? 'Saving…' : current ? 'Update my progress' : 'Save my progress'}
        </Button>
        {current && (
          <Button
            type="button"
            variant="ghost"
            size="lg"
            disabled={pending || clearing}
            onClick={() =>
              startClear(async () => {
                const result = await clearMyProgress(bookId)
                if (result.status === 'success') toast.success(result.message)
                else toast.error(result.message)
              })
            }
          >
            {clearing ? 'Clearing…' : 'Clear my progress'}
          </Button>
        )}
      </div>
    </form>
  )
}
