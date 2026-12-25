import { LogoutButton } from '@/components/logout-button'
import { createClient } from '@/lib/supabase/server'
import { io } from 'next/cache'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'

async function OwnerContent() {
  await io()
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getClaims()

  if (error || !data?.claims) {
    redirect('/auth/login?next=%2Fowner')
  }

  return (
    <main className="flex min-h-svh w-full items-center justify-center p-6">
      <section className="flex flex-col items-center gap-4 text-center">
        <h1 className="font-heading text-3xl font-semibold tracking-tight">Your FamilyShelf</h1>
        <p className="text-muted-foreground">
          You&apos;re signed in as {data.claims.email ?? 'a FamilyShelf member'}.
        </p>
        <LogoutButton />
      </section>
    </main>
  )
}

export default function OwnerPage() {
  return (
    <main className="flex min-h-svh w-full items-center justify-center p-6">
      <Suspense
        fallback={<p className="text-sm text-muted-foreground">Loading your FamilyShelf...</p>}
      >
        <OwnerContent />
      </Suspense>
    </main>
  )
}
