import { LinkIcon, MailOpen } from 'lucide-react'
import Link from 'next/link'
import { Suspense } from 'react'

import { requireUser } from '@/app/lib/auth'
import { getInvitePreview } from '@/app/lib/data'
import { EmptyState } from '@/components/library/empty-state'
import { JoinForm } from '@/components/library/join-form'
import { LibraryDetailSkeleton } from '@/components/library/skeletons'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export default function JoinPage({ params }: PageProps<'/join/[token]'>) {
  return (
    <Suspense fallback={<LibraryDetailSkeleton />}>
      <JoinContent params={params} />
    </Suspense>
  )
}

async function JoinContent({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  // Signed-out visitors go to sign-in (or sign-up) and come back to this link.
  await requireUser(`/join/${token}`)
  const invite = await getInvitePreview(token)

  if (!invite) {
    return (
      <EmptyState
        icon={<LinkIcon />}
        title="This invite link doesn't work"
        description="It may have been used already or removed. Ask the library owner for a new link."
        action={
          <Link href="/libraries" className={buttonVariants({ variant: 'outline' })}>
            Go to your libraries
          </Link>
        }
      />
    )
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
            {invite.ownerName ?? 'The owner'} invited you to join{' '}
            <span className="font-medium text-foreground">{invite.libraryName}</span>.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <JoinForm token={token} defaultName={invite.memberName} />
          <p className="text-center text-xs text-muted-foreground">
            This link is unique to you. Don&apos;t share it, because it can only be used once.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
