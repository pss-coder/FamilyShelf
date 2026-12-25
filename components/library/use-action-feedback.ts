'use client'

import { useEffect, useRef } from 'react'
import { toast } from 'sonner'

import type { ActionState } from '@/app/lib/definitions'

/**
 * Shows a toast whenever a `useActionState` result arrives, and runs
 * `onSuccess` for follow-ups such as navigation. Field errors stay inline
 * next to their input, so they don't also get a toast.
 */
export function useActionFeedback<T>(
  state: ActionState<T>,
  onSuccess?: (state: ActionState<T>) => void,
) {
  // Keep the latest callback without re-running the effect when it changes.
  const onSuccessRef = useRef(onSuccess)
  useEffect(() => {
    onSuccessRef.current = onSuccess
  })

  useEffect(() => {
    if (state.status === 'success') {
      if (state.message) toast.success(state.message)
      onSuccessRef.current?.(state)
    } else if (state.status === 'error' && state.message) {
      toast.error(state.message)
    }
  }, [state])
}
