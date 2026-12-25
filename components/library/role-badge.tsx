import { Crown, User } from 'lucide-react'

import type { Role } from '@/app/lib/definitions'
import { Badge } from '@/components/ui/badge'

export function RoleBadge({ role }: { role: Role }) {
  return role === 'owner' ? (
    <Badge>
      <Crown aria-hidden />
      Owner
    </Badge>
  ) : (
    <Badge variant="secondary">
      <User aria-hidden />
      Member
    </Badge>
  )
}
