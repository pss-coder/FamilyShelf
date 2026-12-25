'use client'

import { KeyRound, Library, LogOut } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'sonner'

import { createClient } from '@/lib/supabase/client'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export function UserMenu({ email, isGuest }: { email: string | null; isGuest: boolean }) {
  const router = useRouter()
  const [signingOut, setSigningOut] = useState(false)

  async function signOut() {
    setSigningOut(true)
    try {
      const { error } = await createClient().auth.signOut()
      if (error) throw error
      router.push('/')
      router.refresh()
    } catch (error: unknown) {
      toast.error(error instanceof Error ? error.message : 'Unable to sign out')
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon" className="rounded-full" aria-label="Account menu" />}
      >
        <Avatar>
          <AvatarFallback>{isGuest ? <KeyRound className="size-4" /> : (email ?? '?').charAt(0).toUpperCase()}</AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        {isGuest ? (
          <div className="max-w-64 px-2 py-1.5">
            <p className="text-sm font-medium">Signed in as a guest</p>
            <p className="text-xs text-muted-foreground">
              You joined with a link. Keep it: you&apos;ll need it to get back in after signing out or
              on another device.
            </p>
          </div>
        ) : (
          <div className="px-2 py-1.5">
            <p className="text-xs text-muted-foreground">Signed in as</p>
            <p className="truncate text-sm font-medium">{email ?? 'FamilyShelf user'}</p>
          </div>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem render={<Link href="/libraries" />}>
          <Library aria-hidden />
          My libraries
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onClick={signOut} disabled={signingOut}>
          <LogOut aria-hidden />
          {signingOut ? 'Signing out…' : 'Sign out'}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
