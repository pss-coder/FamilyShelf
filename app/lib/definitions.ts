// Type definitions for FamilyShelf data.
//
// Row types are *derived* from the generated Supabase types instead of being
// hand-written, so they can't drift from the real tables. After changing the
// database, regenerate them:
//   supabase gen types typescript --project-id <ref> --schema public > lib/supabase/database.types.ts
import type { Enums, Tables } from '@/lib/supabase/database.types'

// ---- Database rows -----------------------------------------------------------

export type Library = Tables<'Library'>

export type Role = Enums<'Role'>

// Member links live in the private "LibraryInvite" table as hashes only;
// clients can't read it, and links are created/redeemed through RPC functions.
export type LibraryMember = Tables<'LibraryMember'>

// ---- View models (shapes the UI needs) ---------------------------------------

/** One card on the "My libraries" dashboard. */
export type LibrarySummary = {
  id: number
  name: string
  role: Role
  memberCount: number
}

/** Everything the library detail / manage pages render. */
export type LibraryDetail = {
  library: Library
  currentRole: Role
  currentMemberId: number
  /** Owners first, then by name. */
  members: MemberView[]
}

/** A member row plus whether they joined as a guest (via their link, no account). */
export type MemberView = LibraryMember & { isGuest: boolean }

/** What the join page shows before anyone signs in. */
export type LinkPreview = {
  libraryName: string
  memberName: string
  ownerName: string | null
}

// ---- Books & reading progress -----------------------------------------------

export type Book = Tables<'Book'>

export type ReadingStatus = Enums<'ReadingStatus'>

export type ReadingProgress = Tables<'ReadingProgress'>

/** One member's progress on one book, with their name for display. */
export type MemberProgress = {
  memberId: number
  memberName: string
  status: ReadingStatus
  currentPage: number | null
  updatedAt: string
}

/** A row in the library's book list. */
export type BookSummary = {
  id: number
  title: string
  author: string
  /** The signed-in member's own progress, or null if they haven't tracked this book. */
  myProgress: MemberProgress | null
  /** Everyone's progress (including mine). */
  progress: MemberProgress[]
}

/** Everything the book page renders. */
export type BookDetail = BookSummary & {
  createdAt: string
  addedByName: string | null
}

// ---- Server action results ---------------------------------------------------

/**
 * Every server action returns this, so forms can show inline errors and
 * toasts the same way. Used with React's `useActionState`.
 */
export type ActionState<TData = undefined> = {
  status: 'idle' | 'success' | 'error'
  message?: string
  fieldErrors?: Record<string, string>
  /**
   * Submitted values, sent back on error. React resets a form after its action
   * runs, so the inputs use these as defaultValue to keep what the person typed.
   */
  fields?: Record<string, string>
  data?: TData
}

export const idleState = { status: 'idle' } as const satisfies ActionState
