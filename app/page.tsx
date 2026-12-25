import { ThemeToggle } from "@/components/ui/theme-toggle";
import Link from "next/link";

export default function Home() {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between px-6 py-6">
        <Link href="/" className="font-heading text-xl font-semibold tracking-tight">
          FamilyShelf
        </Link>
        <nav className="flex items-center gap-3" aria-label="Main navigation">
          <ThemeToggle />
          <Link
            href="/auth/login"
            className="inline-flex h-9 items-center justify-center rounded-lg border border-border px-3 text-sm font-medium transition-colors hover:bg-muted"
          >
            Sign in
          </Link>
        </nav>
      </header>

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center px-6 py-20">
        <section className="max-w-3xl">
          <p className="mb-5 text-sm font-medium text-primary">Made for your family</p>
          <h1 className="font-heading text-5xl font-semibold tracking-tight sm:text-7xl">
            Make room for the stories you share.
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-muted-foreground">
            FamilyShelf brings your family&apos;s collections together, so the things you love are
            easier to find and enjoy.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link
              href="/auth/sign-up"
              className="inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/80 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              Create an account
            </Link>
            <Link
              href="/auth/login"
              className="inline-flex h-10 items-center justify-center rounded-lg border border-border px-4 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              Sign in
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
