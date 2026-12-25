import { BookOpen } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'

import { JoinWithLink } from '@/components/library/join-with-link'
import { ThemeToggle } from '@/components/ui/theme-toggle'

export const metadata: Metadata = {
  title: 'Join a library · FamilyShelf',
  // The page is reached through private links: keep it out of search engines,
  // and never send the URL to other sites as a Referer.
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
}

// Outside the signed-in (app) layout on purpose: guests arrive signed out.
export default function JoinPage() {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="border-b">
        <div className="mx-auto flex h-14 w-full max-w-3xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2 font-heading text-lg font-semibold tracking-tight">
            <BookOpen className="size-5 text-primary" aria-hidden />
            FamilyShelf
          </Link>
          <ThemeToggle />
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
        <JoinWithLink />
      </main>
    </div>
  )
}
