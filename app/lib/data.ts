// Server-side reads. Call these only from Server Components or server actions.
//
// None of these queries filter by "is this user allowed?" — Row Level
// Security does that in the database. A library the user doesn't belong to
// simply comes back as "no row", which is why guessing an ID shows Not Found.
import type {
  InvitePreview,
  LibraryDetail,
  LibraryMember,
  LibrarySummary,
} from '@/app/lib/definitions'
import { createClient } from '@/lib/supabase/server'

// Ask only for the columns the UI needs: smaller responses, and a schema
// change can't silently send new (possibly sensitive) columns to the browser.
const MEMBER_COLUMNS = 'id, libraryId, name, role, userId'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Parses a route param into a library id, or null if it can't be one. */
export function parseLibraryId(value: string): number | null {
  if (!/^\d{1,15}$/.test(value)) return null
  const id = Number(value)
  return id > 0 ? id : null
}

export function isInviteToken(value: string): boolean {
  return UUID_PATTERN.test(value)
}

/** Libraries the user belongs to, with their role in each. */
export async function getMyLibraries(userId: string): Promise<LibrarySummary[]> {
  const supabase = await createClient()

  // Start from the user's own membership rows, and pull each library (and
  // its member count) through the foreign key in the same request.
  const { data, error } = await supabase
    .from('LibraryMember')
    .select('role, Library(id, name, LibraryMember(count))')
    .eq('userId', userId)

  if (error) throw new Error(`Could not load your libraries: ${error.message}`)

  return data
    .flatMap((row): LibrarySummary[] => {
      if (!row.Library) return []
      return [
        {
          id: row.Library.id,
          name: row.Library.name,
          role: row.role,
          memberCount: row.Library.LibraryMember[0]?.count ?? 0,
        },
      ]
    })
    .sort((a, b) => a.name.localeCompare(b.name))
}

/**
 * The library plus its members, or null when it doesn't exist *or* the user
 * isn't a member. Callers show Not Found for both, so the app never reveals
 * whether someone else's library exists.
 */
export async function getLibraryDetail(
  libraryId: number,
  userId: string,
): Promise<LibraryDetail | null> {
  const supabase = await createClient()

  // Two independent queries: run them in parallel, not one after the other.
  const [libraryResult, membersResult] = await Promise.all([
    supabase.from('Library').select('id, name').eq('id', libraryId).maybeSingle(),
    supabase.from('LibraryMember').select(MEMBER_COLUMNS).eq('libraryId', libraryId),
  ])

  if (libraryResult.error) {
    throw new Error(`Could not load the library: ${libraryResult.error.message}`)
  }
  if (membersResult.error) {
    throw new Error(`Could not load members: ${membersResult.error.message}`)
  }
  if (!libraryResult.data) return null

  const members: LibraryMember[] = membersResult.data
  const me = members.find((member) => member.userId === userId)
  if (!me) return null

  members.sort((a, b) => {
    if (a.role !== b.role) return a.role === 'owner' ? -1 : 1
    return a.name.localeCompare(b.name)
  })

  return {
    library: libraryResult.data,
    currentRole: me.role,
    currentMemberId: me.id,
    members,
  }
}

/** Details for the Confirm Invitation page; null if the link is invalid or used. */
export async function getInvitePreview(token: string): Promise<InvitePreview | null> {
  if (!isInviteToken(token)) return null

  const supabase = await createClient()
  const { data, error } = await supabase.rpc('get_invite_preview', { p_token: token })

  if (error) throw new Error(`Could not load the invitation: ${error.message}`)

  const row = data[0]
  if (!row) return null

  return {
    libraryId: row.library_id,
    libraryName: row.library_name,
    memberName: row.member_name,
    ownerName: row.owner_name,
  }
}
