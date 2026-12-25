import Link from 'next/link'
import { Suspense } from 'react'

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

async function AuthErrorMessage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>
}) {
  const params = await searchParams
  const error = Array.isArray(params.error) ? params.error[0] : params.error

  if (!error) return null

  return (
    <p className="break-words text-sm text-destructive" role="alert">
      {error}
    </p>
  )
}

export default function AuthErrorPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>
}) {
  return (
    <main className="flex min-h-svh w-full items-center justify-center p-6 md:p-10">
      <div className="w-full max-w-sm">
        <Card>
          <CardHeader>
            <CardTitle>We couldn&apos;t verify that link</CardTitle>
            <CardDescription>The link may have expired or already been used.</CardDescription>
          </CardHeader>
          <CardContent>
            <Suspense fallback={null}>
              <AuthErrorMessage searchParams={searchParams} />
            </Suspense>
            <div className="mt-4 text-center text-sm">
              <Link href="/auth/login" className="underline underline-offset-4">
                Back to sign in
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </main>
  )
}
