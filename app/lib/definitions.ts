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

// Invite tokens live in the private "LibraryInvite" table, which clients
// can't read; links are only ever fetched through RPC functions.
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
  members: LibraryMember[]
}

/** What the Confirm Invitation page shows. */
export type InvitePreview = {
  libraryId: number
  libraryName: string
  memberName: string
  ownerName: string | null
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
