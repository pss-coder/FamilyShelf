// Server-side reads. Call these only from Server Components or server actions.
//
// None of these queries filter by "is this user allowed?" — Row Level
// Security does that in the database. A library the user doesn't belong to
// simply comes back as "no row", which is why guessing an ID shows Not Found.
import type {
  LibraryDetail,
  LibrarySummary,
  LinkPreview,
  MemberView,
} from '@/app/lib/definitions'
import { createClient } from '@/lib/supabase/server'

// Member links are 43 URL-safe base64 characters (32 random bytes).
const LINK_TOKEN_PATTERN = /^[A-Za-z0-9_-]{20,100}$/

/** Parses a route param into a library id, or null if it can't be one. */
export function parseLibraryId(value: string): number | null {
  if (!/^\d{1,15}$/.test(value)) return null
  const id = Number(value)
  return id > 0 ? id : null
}

export function isLinkToken(value: string): boolean {
  return LINK_TOKEN_PATTERN.test(value)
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
  // Members come from an RPC because "is this member a guest?" lives in
  // auth.users, which the browser-facing API can't read directly.
  const [libraryResult, membersResult] = await Promise.all([
    supabase.from('Library').select('id, name').eq('id', libraryId).maybeSingle(),
    supabase.rpc('list_members', { p_library_id: libraryId }),
  ])

  if (libraryResult.error) {
    throw new Error(`Could not load the library: ${libraryResult.error.message}`)
  }
  if (membersResult.error) {
    throw new Error(`Could not load members: ${membersResult.error.message}`)
  }
  if (!libraryResult.data) return null

  const members: MemberView[] = membersResult.data.map((row) => ({
    id: row.id,
    libraryId: row.libraryId,
    name: row.name,
    role: row.role,
    // Generated RPC types can't express nullable columns; unjoined members have no user.
    userId: row.userId ?? null,
    isGuest: row.is_guest,
  }))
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

/** What a member link is for; null if it's invalid or has been reset. Works signed out. */
export async function getLinkPreview(token: string): Promise<LinkPreview | null> {
  if (!isLinkToken(token)) return null

  const supabase = await createClient()
  const { data, error } = await supabase.rpc('get_link_preview', { p_token: token })

  if (error) throw new Error(`Could not check the link: ${error.message}`)

  const row = data[0]
  if (!row) return null

  return {
    libraryName: row.library_name,
    memberName: row.member_name,
    ownerName: row.owner_name ?? null,
  }
}
