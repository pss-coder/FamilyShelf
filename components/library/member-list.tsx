import type { LibraryDetail } from '@/app/lib/definitions'
import { MemberRow } from '@/components/library/member-row'

type MemberListProps = {
  detail: LibraryDetail
  /** Show role/link/remove controls (Manage members page, owners only). */
  manage?: boolean
}

export function MemberList({ detail, manage = false }: MemberListProps) {
  const ownerCount = detail.members.filter((member) => member.role === 'owner').length
  const canManage = manage && detail.currentRole === 'owner'

  return (
    <ul className="divide-y">
      {detail.members.map((member) => (
        <MemberRow
          key={member.id}
          member={member}
          libraryId={detail.library.id}
          canManage={canManage}
          isSelf={member.id === detail.currentMemberId}
          isLastOwner={member.role === 'owner' && ownerCount === 1}
        />
      ))}
    </ul>
  )
}
