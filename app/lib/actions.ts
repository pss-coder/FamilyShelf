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
import type { ActionState, LinkPreview, ReadingStatus, Role } from '@/app/lib/definitions'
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
        : 'Some of what you entered is empty or too long. Please check and try again.'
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

// ---- books -------------------------------------------------------------------
// Any member may add, edit or delete books (RLS: is_library_member). Unlike
// library settings, there's no owner-only check here: that's the point.

type BookFields = { ok: true; title: string; author: string } | { ok: false; state: ActionState<{ bookId: number }> }

function readBookFields(formData: FormData): BookFields {
  const title = String(formData.get('title') ?? '').trim()
  const author = String(formData.get('author') ?? '').trim()
  const fieldErrors: Record<string, string> = {}
  if (!title) fieldErrors.title = 'Title is required.'
  else if (title.length > 200) fieldErrors.title = 'Title must be 200 characters or fewer.'
  if (!author) fieldErrors.author = 'Author is required.'
  else if (author.length > 120) fieldErrors.author = 'Author must be 120 characters or fewer.'

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, state: { status: 'error', fieldErrors, fields: { title, author } } }
  }
  return { ok: true, title, author }
}

export async function addBook(
  libraryId: number,
  _prev: ActionState<{ bookId: number }>,
  formData: FormData,
): Promise<ActionState<{ bookId: number }>> {
  await requireUser(`/libraries/${libraryId}/books/new`)

  const fields = readBookFields(formData)
  if (!fields.ok) return fields.state

  const supabase = await createClient()
  // A plain insert: RLS checks membership of libraryId, and a trigger records
  // who added it. Non-members get an RLS error (42501).
  const { data, error } = await supabase
    .from('Book')
    .insert({ libraryId, title: fields.title, author: fields.author })
    .select('id')
    .single()

  if (error) {
    return {
      status: 'error',
      message: friendlyError(error, 'Could not add the book.'),
      fields: { title: fields.title, author: fields.author },
    }
  }

  revalidateApp()
  return { status: 'success', message: `Added “${fields.title}”.`, data: { bookId: data.id } }
}

export async function updateBook(
  libraryId: number,
  bookId: number,
  _prev: ActionState<{ bookId: number }>,
  formData: FormData,
): Promise<ActionState<{ bookId: number }>> {
  await requireUser(`/libraries/${libraryId}/books/${bookId}/edit`)

  const fields = readBookFields(formData)
  if (!fields.ok) return fields.state

  const supabase = await createClient()
  const { error, count } = await supabase
    .from('Book')
    .update({ title: fields.title, author: fields.author }, { count: 'exact' })
    .eq('id', bookId)
    .eq('libraryId', libraryId)

  if (error) {
    return {
      status: 'error',
      message: friendlyError(error, 'Could not save the book.'),
      fields: { title: fields.title, author: fields.author },
    }
  }
  if (!count) {
    return {
      status: 'error',
      message: "That book wasn't found, or you don't have access to it.",
      fields: { title: fields.title, author: fields.author },
    }
  }

  revalidateApp()
  return { status: 'success', message: 'Book saved.', data: { bookId } }
}

export async function deleteBook(libraryId: number, bookId: number): Promise<ActionState> {
  await requireUser()

  const supabase = await createClient()
  // Its reading progress is removed with it (ON DELETE CASCADE).
  const { error, count } = await supabase
    .from('Book')
    .delete({ count: 'exact' })
    .eq('id', bookId)
    .eq('libraryId', libraryId)

  if (error) return { status: 'error', message: friendlyError(error, 'Could not delete the book.') }
  if (!count) return { status: 'error', message: "That book wasn't found, or you don't have access to it." }

  revalidateApp()
  return { status: 'success', message: 'Book deleted.' }
}

// ---- reading progress --------------------------------------------------------
// Only through RPCs that find "my" member row from the session, so there is
// no way to pass someone else's member id.

const READING_STATUSES = Constants.public.Enums.ReadingStatus

export async function setMyProgress(
  bookId: number,
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireUser()

  const rawStatus = String(formData.get('status') ?? '')
  const rawPage = String(formData.get('currentPage') ?? '').trim()
  const fields = { status: rawStatus, currentPage: rawPage }

  if (!READING_STATUSES.includes(rawStatus as ReadingStatus)) {
    return { status: 'error', fieldErrors: { status: 'Choose a reading status.' }, fields }
  }
  const status = rawStatus as ReadingStatus

  let currentPage: number | undefined
  if (rawPage !== '') {
    if (!/^\d{1,6}$/.test(rawPage) || Number(rawPage) > 100000) {
      return { status: 'error', fieldErrors: { currentPage: 'Enter a page number from 0 to 100000.' }, fields }
    }
    currentPage = Number(rawPage)
  }

  const supabase = await createClient()
  const { error } = await supabase.rpc('set_my_progress', {
    p_book_id: bookId,
    p_status: status,
    // Leaving the argument out stores NULL ("no page recorded").
    ...(currentPage !== undefined ? { p_current_page: currentPage } : {}),
  })

  if (error) return { status: 'error', message: friendlyError(error, 'Could not save your progress.'), fields }

  revalidateApp()
  return { status: 'success', message: 'Progress saved.' }
}

export async function clearMyProgress(bookId: number): Promise<ActionState> {
  await requireUser()

  const supabase = await createClient()
  const { error } = await supabase.rpc('clear_my_progress', { p_book_id: bookId })

  if (error) return { status: 'error', message: friendlyError(error, 'Could not clear your progress.') }

  revalidateApp()
  return { status: 'success', message: 'Progress cleared.' }
}
