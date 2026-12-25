'use client'

import { TriangleAlert } from 'lucide-react'

import { EmptyState } from '@/components/library/empty-state'
import { Button } from '@/components/ui/button'

// Unexpected failures (network, database down). Expected ones, such as
// "not allowed", are handled where they happen and shown as toasts.
export default function AppError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <EmptyState
      icon={<TriangleAlert />}
      title="Something went wrong"
      description="We couldn't load this page. Check your connection and try again."
      action={<Button onClick={() => retry()}>Try again</Button>}
    />
  )
}
