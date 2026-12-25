import { createClient } from '@/lib/supabase/server'
import { safeNextPath } from '@/lib/safe-next-path'
import { NextResponse, type NextRequest } from 'next/server'

function authErrorRedirect(request: NextRequest, message: string) {
  const url = new URL('/auth/error', request.url)
  url.searchParams.set('error', message)
  return NextResponse.redirect(url)
}

function getNextPath(next: string | null, origin: string) {
  if (!next) return '/libraries'

  try {
    const url = new URL(next, origin)
    if (url.origin !== origin) return '/libraries'

    return safeNextPath(`${url.pathname}${url.search}${url.hash}`, '/libraries', origin)
  } catch {
    return '/libraries'
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const tokenHash = searchParams.get('token_hash')
  const type = searchParams.get('type')

  if (!tokenHash || (type !== 'email' && type !== 'recovery')) {
    return authErrorRedirect(request, 'The confirmation link is invalid or incomplete.')
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.verifyOtp({
    token_hash: tokenHash,
    type,
  })

  if (error) {
    return authErrorRedirect(request, error.message)
  }

  const next = getNextPath(searchParams.get('next'), request.nextUrl.origin)
  return NextResponse.redirect(new URL(next, request.url))
}
