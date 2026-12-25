import { redirect } from 'next/navigation'

import { createClient } from '@/lib/supabase/server'

export type CurrentUser = {
  id: string
  email: string | null
  /** Signed in through a member link (Supabase anonymous sign-in), no account. */
  isAnonymous: boolean
}

/**
 * Returns the signed-in user, or redirects to sign-in (coming back to
 * `nextPath` afterwards). The proxy also redirects signed-out visitors, but
 * every server entry point checks again: never rely on one layer alone.
 */
export async function requireUser(nextPath = '/libraries'): Promise<CurrentUser> {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getClaims()

  if (error || !data?.claims) {
    redirect(`/auth/login?next=${encodeURIComponent(nextPath)}`)
  }

  return {
    id: data.claims.sub,
    email: typeof data.claims.email === 'string' && data.claims.email ? data.claims.email : null,
    isAnonymous: data.claims.is_anonymous === true,
  }
}
