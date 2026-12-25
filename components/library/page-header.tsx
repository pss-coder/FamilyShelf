import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'

type PageHeaderProps = {
  title: React.ReactNode
  description?: React.ReactNode
  back?: { href: string; label: string }
  /** Buttons shown on the right on desktop, under the title on mobile. */
  actions?: React.ReactNode
}

export function PageHeader({ title, description, back, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-4">
      {back && (
        <Link
          href={back.href}
          className="inline-flex w-fit items-center gap-1.5 rounded-md text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {back.label}
        </Link>
      )}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h1 className="font-heading text-2xl font-semibold tracking-tight break-words sm:text-3xl">
            {title}
          </h1>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-col gap-2 sm:flex-row">{actions}</div>}
      </div>
    </div>
  )
}
