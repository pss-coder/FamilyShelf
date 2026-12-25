import { Suspense } from 'react'

import { requireUser } from '@/app/lib/auth'
import { AppHeader } from '@/components/library/app-header'

// Shared shell for every signed-in page: header + centered, mobile-first column.
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col">
      {/* Reading the session is request-specific, so it streams in behind a fallback. */}
      <Suspense fallback={<AppHeader email={null} />}>
        <HeaderWithUser />
      </Suspense>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 sm:py-10">{children}</main>
    </div>
  )
}

async function HeaderWithUser() {
  const user = await requireUser()
  return <AppHeader email={user.email} isGuest={user.isAnonymous} />
}
