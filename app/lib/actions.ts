'use server'

// Server actions: every write in the app goes through here.
//
// Each action follows the same steps:
//   1. requireUser(): only signed-in users get past this point.
//   2. Validate input, which gives friendly field errors.
//   3. Call Supabase. RLS, privileges, constraints and the last-owner trigger
//      make the final decision, so a tampered request can't skip a rule.
//   4. Turn database errors into messages a person can act on.
//   5. Revalidate so every page shows fresh data.
//
// Server actions are public HTTP endpoints, so never trust their arguments
// (including the bound libraryId/memberId). The database re-checks all of them.
import { revalidatePath } from 'next/cache'
import type { PostgrestError } from '@supabase/supabase-js'

import { requireUser } from '@/app/lib/auth'
import { getLinkPreview, isLinkToken } from '@/app/lib/data'
import type { ActionState, LinkPreview, Role } from '@/app/lib/definitions'
import { Constants } from '@/lib/supabase/database.types'
import { createClient } from '@/lib/supabase/server'

const NAME_MAX = 80

// ---- helpers -----------------------------------------------------------------

type NameResult = { ok: true; value: string } | { ok: false; error: string; raw: string }

function readName(formData: FormData, field: string, label: string): NameResult {
  const raw = formData.get(field)
  const value = typeof raw === 'string' ? raw.trim() : ''
  if (!value) return { ok: false, error: `${label} is required.`, raw: value }
  if (value.length > NAME_MAX) {
    return { ok: false, error: `${label} must be ${NAME_MAX} characters or fewer.`, raw: value }
  }
  return { ok: true, value }
}

/** Maps Postgres/PostgREST errors to messages a person can act on. */
function friendlyError(error: PostgrestError, fallback: string): string {
  switch (error.code) {
    // Our own codes from the migration: their messages are already written for people.
    case 'FS001':
    case 'FS002':
    case 'FS003':
    case 'FS004':
    case 'FS005':
      return error.message
    case '23505': // unique_violation
      return 'That person is already a member of this library.'
    case '23514': // check_violation
      return error.message.includes('owner_has_user')
        ? 'Only members who have joined can be made owners.'
        : 'Names must be between 1 and 80 characters.'
    case '42501': // insufficient_privilege / RLS rejected the row
      return "You don't have permission to do that."
    default:
      console.error(error)
      return fallback
  }
}

// One layout wraps every signed-in page, so revalidating it refreshes the
// dashboard, the library pages and the header together.
function revalidateApp() {
  revalidatePath('/(app)', 'layout')
}

const noPermission: ActionState = {
  status: 'error',
  message: "That library wasn't found, or you don't have permission to change it.",
}

// ---- libraries ---------------------------------------------------------------

export async function createLibrary(
  _prev: ActionState<{ libraryId: number }>,
  formData: FormData,
): Promise<ActionState<{ libraryId: number }>> {
  const user = await requireUser('/libraries/new')
  // The database refuses this too; checking here just gives a clearer message sooner.
  if (user.isAnonymous) {
    return { status: 'error', message: 'Create a FamilyShelf account to start your own library.' }
  }

  const name = readName(formData, 'name', 'Library name')
  if (!name.ok) return { status: 'error', fieldErrors: { name: name.error }, fields: { name: name.raw } }

  const supabase = await createClient()
  // An RPC, not two inserts: the library and its owner row are created in
  // one transaction, so there's never a library without an owner.
  const { data, error } = await supabase.rpc('create_library', { p_name: name.value })

  if (error) {
    return {
      status: 'error',
      message: friendlyError(error, 'Could not create the library.'),
      fields: { name: name.value },
    }
  }

  revalidateApp()
  return { status: 'success', message: `“${name.value}” is ready.`, data: { libraryId: data } }
}

export async function renameLibrary(
  libraryId: number,
  _prev: ActionState<{ libraryId: number }>,
  formData: FormData,
): Promise<ActionState<{ libraryId: number }>> {
  await requireUser(`/libraries/${libraryId}/edit`)

  const name = readName(formData, 'name', 'Library name')
  if (!name.ok) return { status: 'error', fieldErrors: { name: name.error }, fields: { name: name.raw } }

  const supabase = await createClient()
  // When RLS blocks an UPDATE it doesn't raise an error: it matches 0 rows.
  // `count: 'exact'` lets us tell "saved" apart from "not allowed".
  const { error, count } = await supabase
    .from('Library')
    .update({ name: name.value }, { count: 'exact' })
    .eq('id', libraryId)

  if (error) {
    return {
      status: 'error',
      message: friendlyError(error, 'Could not rename the library.'),
      fields: { name: name.value },
    }
  }
  if (!count) return { ...noPermission, fields: { name: name.value } }

  revalidateApp()
  return { status: 'success', message: 'Library name saved.', data: { libraryId } }
}

export async function deleteLibrary(libraryId: number): Promise<ActionState> {
  await requireUser()

  const supabase = await createClient()
  // Memberships go too, through ON DELETE CASCADE.
  const { error, count } = await supabase
    .from('Library')
    .delete({ count: 'exact' })
    .eq('id', libraryId)

  if (error) return { status: 'error', message: friendlyError(error, 'Could not delete the library.') }
  if (!count) return noPermission

  revalidateApp()
  return { status: 'success', message: 'Library deleted.' }
}

// ---- members -----------------------------------------------------------------

type MemberLink = { memberId: number; name: string; path: string }

/** The link is a URL *fragment*: browsers never send `#…` to servers, so it stays out of logs. */
function linkPath(token: string) {
  return `/join#${token}`
}

export async function addMember(
  libraryId: number,
  _prev: ActionState<MemberLink>,
  formData: FormData,
): Promise<ActionState<MemberLink>> {
  await requireUser(`/libraries/${libraryId}/members`)

  const name = readName(formData, 'name', 'Name')
  if (!name.ok) return { status: 'error', fieldErrors: { name: name.error }, fields: { name: name.raw } }

  const supabase = await createClient()
  // One RPC creates the member and their link. The plaintext token is
  // returned only this once; the database keeps just its hash.
  const { data, error } = await supabase.rpc('add_member', {
    p_library_id: libraryId,
    p_name: name.value,
  })

  if (error) {
    return {
      status: 'error',
      message: friendlyError(error, 'Could not add the member.'),
      fields: { name: name.value },
    }
  }

  const created = data[0]
  revalidateApp()
  return {
    status: 'success',
    message: `${name.value} was added.`,
    data: { memberId: created.member_id, name: name.value, path: linkPath(created.token) },
  }
}

export async function changeMemberRole(
  libraryId: number,
  memberId: number,
  role: Role,
): Promise<ActionState> {
  await requireUser()

  if (!Constants.public.Enums.Role.includes(role)) {
    return { status: 'error', message: 'Unknown role.' }
  }

  const supabase = await createClient()
  const { error, count } = await supabase
    .from('LibraryMember')
    .update({ role }, { count: 'exact' })
    .eq('id', memberId)
    .eq('libraryId', libraryId)

  if (error) return { status: 'error', message: friendlyError(error, 'Could not change the role.') }
  if (!count) return noPermission

  revalidateApp()
  return { status: 'success', message: role === 'owner' ? 'Member is now an owner.' : 'Owner is now a member.' }
}

export async function removeMember(libraryId: number, memberId: number): Promise<ActionState> {
  await requireUser()

  const supabase = await createClient()
  const { error, count } = await supabase
    .from('LibraryMember')
    .delete({ count: 'exact' })
    .eq('id', memberId)
    .eq('libraryId', libraryId)

  if (error) return { status: 'error', message: friendlyError(error, 'Could not remove the member.') }
  if (!count) return noPermission

  revalidateApp()
  return { status: 'success', message: 'Member removed.' }
}

export async function leaveLibrary(libraryId: number): Promise<ActionState> {
  const user = await requireUser()

  const supabase = await createClient()
  const { error, count } = await supabase
    .from('LibraryMember')
    .delete({ count: 'exact' })
    .eq('libraryId', libraryId)
    .eq('userId', user.id)

  if (error) return { status: 'error', message: friendlyError(error, 'Could not leave the library.') }
  if (!count) return noPermission

  revalidateApp()
  return { status: 'success', message: 'You left the library.' }
}

// ---- member links ------------------------------------------------------------

/**
 * Issues a new link for a guest (or not-yet-joined) member. The old link
 * stops working and whoever was using it loses access straight away.
 */
export async function resetMemberLink(memberId: number): Promise<ActionState<{ path: string }>> {
  await requireUser()

  const supabase = await createClient()
  const { data, error } = await supabase.rpc('reset_member_link', { p_member_id: memberId })

  if (error) return { status: 'error', message: friendlyError(error, 'Could not reset the link.') }

  revalidateApp()
  return { status: 'success', message: 'New link created.', data: { path: linkPath(data) } }
}

/**
 * What a link is for. Callable signed out: the join page asks this before
 * creating a guest session, so a bad link never creates a guest user.
 */
export async function previewLink(token: string): Promise<ActionState<LinkPreview>> {
  const preview = await getLinkPreview(token)
  if (!preview) {
    return { status: 'error', message: 'This link is invalid or has been reset.' }
  }
  return { status: 'success', data: preview }
}

/**
 * Ties the member to whoever is signed in: a guest session the join page
 * just created, or a real account (which then replaces the link).
 */
export async function redeemLink(token: string): Promise<ActionState<{ libraryId: number }>> {
  await requireUser('/libraries')

  if (!isLinkToken(token)) {
    return { status: 'error', message: 'This link is invalid or has been reset.' }
  }

  const supabase = await createClient()
  const { data, error } = await supabase.rpc('redeem_member_link', { p_token: token })

  if (error) return { status: 'error', message: friendlyError(error, 'Could not open the library.') }

  revalidateApp()
  return { status: 'success', message: "You're in!", data: { libraryId: data } }
}
