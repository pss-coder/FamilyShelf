'use client'

import { Link2, UserMinus } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { toast } from 'sonner'

import { changeMemberRole, removeMember } from '@/app/lib/actions'
import type { LibraryMember, Role } from '@/app/lib/definitions'
import { ConfirmDialog } from '@/components/library/confirm-dialog'
import { copyInviteLink } from '@/components/library/copy-invite-link'
import { RoleBadge } from '@/components/library/role-badge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

const ROLE_ITEMS = [
  { value: 'owner', label: 'Owner' },
  { value: 'member', label: 'Member' },
] satisfies { value: Role; label: string }[]

type MemberRowProps = {
  member: LibraryMember
  libraryId: number
  /** The viewer is an owner, so show the management controls. */
  canManage: boolean
  isSelf: boolean
  /** This member is the library's only owner: removing or demoting is blocked. */
  isLastOwner: boolean
}

export function MemberRow({ member, libraryId, canManage, isSelf, isLastOwner }: MemberRowProps) {
  const router = useRouter()
  const [rolePending, startRoleTransition] = useTransition()
  const [linkPending, startLinkTransition] = useTransition()
  const hasJoined = member.userId !== null

  function handleRoleChange(role: Role | null) {
    if (!role || role === member.role) return
    startRoleTransition(async () => {
      const result = await changeMemberRole(libraryId, member.id, role)
      if (result.status === 'success') toast.success(result.message)
      else toast.error(result.message)
    })
  }

  return (
    <li className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-3">
        <Avatar>
          <AvatarFallback>{member.name.charAt(0).toUpperCase()}</AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <p className="truncate font-medium">
            {member.name}
            {isSelf && <span className="font-normal text-muted-foreground"> (you)</span>}
          </p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {!canManage && <RoleBadge role={member.role} />}
            {!hasJoined && <Badge variant="outline">Invite pending</Badge>}
          </div>
        </div>
      </div>

      {canManage && (
        <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap sm:justify-end">
          {/* An unclaimed invite can't be an owner (DB check), and the last owner can't be demoted (DB trigger). */}
          <Select
            items={ROLE_ITEMS}
            value={member.role}
            onValueChange={(value) => handleRoleChange(value as Role | null)}
            disabled={rolePending || !hasJoined || isLastOwner}
          >
            <SelectTrigger className="w-28" aria-label={`Role for ${member.name}`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ROLE_ITEMS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {!hasJoined && (
            <Button
              variant="outline"
              disabled={linkPending}
              onClick={() => startLinkTransition(() => copyInviteLink(member.id, member.name))}
            >
              <Link2 aria-hidden />
              {linkPending ? 'Copying…' : 'Copy link'}
            </Button>
          )}

          <ConfirmDialog
            trigger={
              <Button
                variant="ghost"
                size="icon"
                disabled={isLastOwner}
                aria-label={`Remove ${member.name}`}
                title={isLastOwner ? 'A library needs at least one owner' : `Remove ${member.name}`}
              >
                <UserMinus />
              </Button>
            }
            title={isSelf ? 'Remove yourself from this library?' : `Remove ${member.name} from this library?`}
            description={
              isSelf
                ? "You'll lose access to it straight away."
                : hasJoined
                  ? 'They will lose access to it.'
                  : 'Their invite link will stop working.'
            }
            confirmLabel="Remove member"
            pendingLabel="Removing…"
            onConfirm={() => removeMember(libraryId, member.id)}
            onSuccess={isSelf ? () => router.push('/libraries') : undefined}
          />
        </div>
      )}
    </li>
  )
}
