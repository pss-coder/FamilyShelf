import { BookOpen } from 'lucide-react'
import Link from 'next/link'

import { UserMenu } from '@/components/library/user-menu'
import { ThemeToggle } from '@/components/ui/theme-toggle'

export function AppHeader({ email, isGuest = false }: { email: string | null; isGuest?: boolean }) {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur">
      <div className="mx-auto flex h-14 w-full max-w-3xl items-center justify-between px-4 sm:px-6">
        <Link
          href="/libraries"
          className="flex items-center gap-2 rounded-md font-heading text-lg font-semibold tracking-tight focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <BookOpen className="size-5 text-primary" aria-hidden />
          FamilyShelf
        </Link>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <UserMenu email={email} isGuest={isGuest} />
        </div>
      </div>
    </header>
  )
}
