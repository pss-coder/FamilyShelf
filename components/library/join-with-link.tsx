'use client'

import { KeyRound, LinkIcon, MailOpen } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState, useSyncExternalStore, useTransition } from 'react'
import { toast } from 'sonner'

import { previewLink, redeemLink } from '@/app/lib/actions'
import type { LinkPreview } from '@/app/lib/definitions'
import { EmptyState } from '@/components/library/empty-state'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { createClient } from '@/lib/supabase/client'

// The token lives in the URL fragment (`/join#<token>`). Browsers never send
// the fragment to the server, so the server can't render this page with it:
// we read it here, in the browser, and pass it to server actions explicitly.
function subscribeToHash(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}
const readHash = () => window.location.hash.slice(1)
const noHashOnServer = () => null

type Viewer = { kind: 'signed-out' } | { kind: 'guest' } | { kind: 'account'; email: string | null }

type Loaded =
  | { token: string; status: 'invalid' }
  | { token: string; status: 'ready'; preview: LinkPreview; viewer: Viewer }

export function JoinWithLink() {
  const router = useRouter()
  const token = useSyncExternalStore(subscribeToHash, readHash, noHashOnServer)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [joining, startJoin] = useTransition()

  // Check the link (works signed out) and who is viewing, before creating anything.
  useEffect(() => {
    if (!token) return
    let cancelled = false

    async function load(currentToken: string) {
      const [result, claimsResult] = await Promise.all([
        previewLink(currentToken),
        createClient().auth.getClaims(),
      ])
      if (cancelled) return

      if (result.status !== 'success' || !result.data) {
        setLoaded({ token: currentToken, status: 'invalid' })
        return
      }

      const claims = claimsResult.data?.claims
      const viewer: Viewer = !claims
        ? { kind: 'signed-out' }
        : claims.is_anonymous
          ? { kind: 'guest' }
          : { kind: 'account', email: typeof claims.email === 'string' ? claims.email : null }

      setLoaded({ token: currentToken, status: 'ready', preview: result.data, viewer })
    }

    load(token)
    return () => {
      cancelled = true
    }
  }, [token])

  // Derived, not stored: a result for a different token counts as still loading.
  const current = token && loaded?.token === token ? loaded : null

  if (token === '' || current?.status === 'invalid') {
    return (
      <EmptyState
        icon={<LinkIcon />}
        title="This link doesn't work"
        description="It may have been reset by the library owner, or copied incompletely. Ask the owner for a new link."
        action={
          <Link href="/" className={buttonVariants({ variant: 'outline' })}>
            Go to FamilyShelf
          </Link>
        }
      />
    )
  }

  if (!token || !current) {
    return <Skeleton className="mx-auto h-80 w-full max-w-md rounded-xl" aria-label="Checking your link" />
  }

  const { preview, viewer } = current

  function join(currentToken: string) {
    startJoin(async () => {
      // No session yet: become a guest. Supabase anonymous sign-in creates a
      // real (email-less) user, so database rules apply to guests as usual.
      if (viewer.kind === 'signed-out') {
        const { error } = await createClient().auth.signInAnonymously()
        if (error) {
          toast.error(
            /anonymous/i.test(error.message)
              ? "Guest access isn't turned on for FamilyShelf yet. Ask the library owner."
              : `Couldn't start a guest session: ${error.message}`,
          )
          return
        }
      }

      const result = await redeemLink(currentToken)
      if (result.status === 'success' && result.data) {
        toast.success(result.message)
        router.push(`/libraries/${result.data.libraryId}`)
        router.refresh()
      } else {
        toast.error(result.message ?? 'Could not open the library.')
      }
    })
  }

  return (
    <div className="mx-auto w-full max-w-md">
      <Card>
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <MailOpen className="size-6" aria-hidden />
          </div>
          <CardTitle className="text-xl">Confirm invitation</CardTitle>
          <CardDescription>
            {preview.ownerName ?? 'The owner'} invited you to{' '}
            <span className="font-medium text-foreground">{preview.libraryName}</span> as{' '}
            <span className="font-medium text-foreground">{preview.memberName}</span>.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          {viewer.kind === 'account' ? (
            <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
              You&apos;ll join with your account{viewer.email ? ` (${viewer.email})` : ''}. After that,
              just sign in to get back in; you won&apos;t need this link.
            </p>
          ) : (
            <div className="flex gap-3 rounded-lg bg-muted p-3 text-sm">
              <KeyRound className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              <p className="text-muted-foreground">
                <span className="font-medium text-foreground">Keep this link.</span> Bookmark it or
                save it somewhere safe. It&apos;s how you get back in after signing out or on another
                device. Don&apos;t share it: anyone with it can get in as you.
              </p>
            </div>
          )}

          <Button size="lg" className="w-full" disabled={joining} onClick={() => join(token)}>
            {joining
              ? 'Joining…'
              : viewer.kind === 'account'
                ? 'Join with my account'
                : 'Join library'}
          </Button>

          {viewer.kind === 'signed-out' && (
            <p className="text-center text-xs text-muted-foreground">
              Have a FamilyShelf account?{' '}
              <Link
                href={`/auth/login?next=${encodeURIComponent(`/join#${token}`)}`}
                className="underline underline-offset-4"
              >
                Sign in first
              </Link>{' '}
              to join with it.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
