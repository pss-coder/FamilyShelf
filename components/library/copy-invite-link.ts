'use client'

import { toast } from 'sonner'

import { getInviteLink } from '@/app/lib/actions'

/** Fetches a member's invite link (owner-only, checked by the DB) and copies it. */
export async function copyInviteLink(memberId: number, memberName: string) {
  const result = await getInviteLink(memberId)
  if (result.status !== 'success' || !result.data) {
    toast.error(result.message ?? 'Could not get the invite link.')
    return
  }

  const url = `${window.location.origin}${result.data.path}`
  try {
    await navigator.clipboard.writeText(url)
    toast.success(`Invite link for ${memberName} copied`, {
      description: 'Send it only to them: the link works once.',
    })
  } catch {
    // Clipboard can be blocked (e.g. insecure context); show the link instead.
    toast.message('Copy this invite link', { description: url, duration: 20000 })
  }
}
