import type { LibraryDetail, MemberProgress } from '@/app/lib/definitions'
import { ReadingStatusBadge } from '@/components/books/reading-status'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'

const dateFormat = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short' })

/** Everyone in the library and where they are with this book (read-only). */
export function MemberProgressList({
  members,
  progress,
  currentMemberId,
}: {
  members: LibraryDetail['members']
  progress: MemberProgress[]
  currentMemberId: number
}) {
  const byMember = new Map(progress.map((entry) => [entry.memberId, entry]))

  return (
    <ul className="divide-y">
      {members.map((member) => {
        const entry = byMember.get(member.id)
        return (
          <li key={member.id} className="flex items-center justify-between gap-3 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <Avatar size="sm">
                <AvatarFallback>{member.name.charAt(0).toUpperCase()}</AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {member.name}
                  {member.id === currentMemberId && (
                    <span className="font-normal text-muted-foreground"> (you)</span>
                  )}
                </p>
                {entry && (
                  <p className="text-xs text-muted-foreground">
                    Updated {dateFormat.format(new Date(entry.updatedAt))}
                  </p>
                )}
              </div>
            </div>
            {entry ? (
              <ReadingStatusBadge status={entry.status} currentPage={entry.currentPage} className="shrink-0" />
            ) : (
              <span className="shrink-0 text-xs text-muted-foreground">No progress yet</span>
            )}
          </li>
        )
      })}
    </ul>
  )
}
