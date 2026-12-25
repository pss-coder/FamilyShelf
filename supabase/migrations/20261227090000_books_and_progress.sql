-- =============================================================================
-- FamilyShelf V2: shared books + personal reading progress
--
-- Who can do what (enforced here, not just in the UI):
--   Book            any member of the book's library: view, add, edit, delete
--   ReadingProgress any member of the library: view everyone's progress
--                   each member: create/update/clear ONLY their own progress
--
-- Design notes:
--   * Progress belongs to a *member* (LibraryMember.id), not to an auth user.
--     A guest who moves to a new device, or whose link is reset, gets a new
--     auth user but keeps the same member row, so their progress survives.
--   * Clients can read ReadingProgress but have no INSERT/UPDATE/DELETE
--     rights on it at all. Writes go through set_my_progress() and
--     clear_my_progress(), which work out "my member row" from auth.uid().
--     There's no member id argument to tamper with, so changing someone
--     else's progress is impossible by construction.
--   * One progress row per (book, member): a UNIQUE constraint, used by the
--     upsert, makes duplicates impossible.
--   * Deleting a book deletes its progress (ON DELETE CASCADE). Removing a
--     member deletes their progress too.
--
-- Error codes (same convention as before): FS004 not allowed, FS005 invalid input.
--
-- Review before applying. Apply with the Supabase SQL editor or `supabase db push`.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Tables
-- -----------------------------------------------------------------------------

create type public."ReadingStatus" as enum ('not_started', 'reading', 'finished');

create table public."Book" (
  id                bigint generated always as identity primary key,
  "libraryId"       bigint not null
                      constraint "Book_libraryId_fkey"
                      references public."Library"(id) on delete cascade,
  title             text not null
                      constraint "Book_title_length" check (char_length(btrim(title)) between 1 and 200),
  author            text not null
                      constraint "Book_author_length" check (char_length(btrim(author)) between 1 and 120),
  -- Who added it, for "Added by …". Set by a trigger, so it can't be faked.
  -- Kept (as NULL) if that member later leaves.
  "addedByMemberId" bigint
                      constraint "Book_addedByMemberId_fkey"
                      references public."LibraryMember"(id) on delete set null,
  "createdAt"       timestamptz not null default now()
);

create index "Book_libraryId_idx" on public."Book" ("libraryId");

create table public."ReadingProgress" (
  id            bigint generated always as identity primary key,
  "bookId"      bigint not null
                  constraint "ReadingProgress_bookId_fkey"
                  references public."Book"(id) on delete cascade,
  "memberId"    bigint not null
                  constraint "ReadingProgress_memberId_fkey"
                  references public."LibraryMember"(id) on delete cascade,
  status        public."ReadingStatus" not null default 'not_started',
  "currentPage" integer
                  constraint "ReadingProgress_currentPage_range"
                  check ("currentPage" is null or "currentPage" between 0 and 100000),
  "updatedAt"   timestamptz not null default now(),
  -- Requirement 7: at most one progress record per member per book.
  constraint "ReadingProgress_bookId_memberId_key" unique ("bookId", "memberId")
);

create index "ReadingProgress_memberId_idx" on public."ReadingProgress" ("memberId");


-- -----------------------------------------------------------------------------
-- 2. Integrity triggers
-- -----------------------------------------------------------------------------

-- Book: fill in who added it and when, whatever the client sent.
create or replace function public.set_book_defaults()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new."addedByMemberId" := (
      select m.id from public."LibraryMember" m
      where m."libraryId" = new."libraryId" and m."userId" = auth.uid()
    );
    new."createdAt" := now();
  end if;
  return new;
end;
$$;

create trigger set_book_defaults
  before insert on public."Book"
  for each row execute function public.set_book_defaults();

-- ReadingProgress: the member and the book must be in the same library.
-- set_my_progress() already guarantees this; the trigger makes it true for
-- any future code path too.
create or replace function public.check_progress_library()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public."Book" b
    join public."LibraryMember" m on m."libraryId" = b."libraryId"
    where b.id = new."bookId" and m.id = new."memberId"
  ) then
    raise exception 'Progress must belong to a member of the book''s library.' using errcode = 'FS004';
  end if;
  return new;
end;
$$;

create trigger check_progress_library
  before insert or update on public."ReadingProgress"
  for each row execute function public.check_progress_library();


-- -----------------------------------------------------------------------------
-- 3. Privileges
-- -----------------------------------------------------------------------------
-- Same lesson as before: reads use table-level grants (column-level SELECT
-- breaks PostgREST). Column-level grants on writes are fine: they stop
-- clients from moving a book to another library or setting addedByMemberId.

revoke all on public."Book"            from anon, authenticated;
revoke all on public."ReadingProgress" from anon, authenticated;

grant select, delete                     on public."Book" to authenticated;
grant insert ("libraryId", title, author) on public."Book" to authenticated;
grant update (title, author)             on public."Book" to authenticated;

-- Read-only for clients; writes only through the functions in section 5.
grant select on public."ReadingProgress" to authenticated;


-- -----------------------------------------------------------------------------
-- 4. Row Level Security
-- -----------------------------------------------------------------------------

alter table public."Book"            enable row level security;
alter table public."ReadingProgress" enable row level security;

-- Book: every member of the library has full access to its books.
-- is_library_member() comes from the first migration (SECURITY DEFINER, no recursion).
create policy "members can view books"
  on public."Book" for select to authenticated
  using (public.is_library_member("libraryId"));

create policy "members can add books"
  on public."Book" for insert to authenticated
  with check (public.is_library_member("libraryId"));

create policy "members can edit books"
  on public."Book" for update to authenticated
  using (public.is_library_member("libraryId"))
  with check (public.is_library_member("libraryId"));

create policy "members can delete books"
  on public."Book" for delete to authenticated
  using (public.is_library_member("libraryId"));

-- ReadingProgress: visible to everyone in the book's library. No write
-- policies exist, so even with a grant a direct write would match no rows.
create or replace function public.can_view_book(p_book_id bigint)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public."Book" b
    where b.id = p_book_id and public.is_library_member(b."libraryId")
  );
$$;

create policy "members can view progress in their libraries"
  on public."ReadingProgress" for select to authenticated
  using (public.can_view_book("bookId"));


-- -----------------------------------------------------------------------------
-- 5. Progress functions: the only way to write progress
-- -----------------------------------------------------------------------------

-- Creates or updates the caller's progress for a book (an upsert on the
-- unique (bookId, memberId) pair, so it never duplicates).
create or replace function public.set_my_progress(
  p_book_id      bigint,
  p_status       public."ReadingStatus",
  p_current_page integer default null
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_member_id bigint;
begin
  -- "My" member row in the book's library. Not found = not a member (or
  -- no such book): the same answer either way, so nothing leaks.
  select m.id into v_member_id
    from public."Book" b
    join public."LibraryMember" m on m."libraryId" = b."libraryId"
    where b.id = p_book_id and m."userId" = auth.uid();

  if auth.uid() is null or v_member_id is null then
    raise exception 'Only members of this library can track progress for its books.' using errcode = 'FS004';
  end if;
  if p_status is null then
    raise exception 'Choose a reading status.' using errcode = 'FS005';
  end if;
  if p_current_page is not null and p_current_page not between 0 and 100000 then
    raise exception 'Current page must be a number between 0 and 100000.' using errcode = 'FS005';
  end if;

  insert into public."ReadingProgress" ("bookId", "memberId", status, "currentPage", "updatedAt")
  values (p_book_id, v_member_id, p_status, p_current_page, now())
  on conflict ("bookId", "memberId")
    do update set status        = excluded.status,
                  "currentPage" = excluded."currentPage",
                  "updatedAt"   = now();
end;
$$;

-- Removes the caller's own progress for a book (back to "no progress").
create or replace function public.clear_my_progress(p_book_id bigint)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'You need to be signed in.' using errcode = 'FS004';
  end if;

  delete from public."ReadingProgress" p
  using public."LibraryMember" m
  where p."bookId" = p_book_id
    and p."memberId" = m.id
    and m."userId" = auth.uid();
end;
$$;


-- -----------------------------------------------------------------------------
-- 6. Function permissions
-- -----------------------------------------------------------------------------

revoke execute on function public.set_book_defaults()        from public, anon, authenticated;
revoke execute on function public.check_progress_library()   from public, anon, authenticated;

revoke execute on function public.can_view_book(bigint)                                   from public, anon;
revoke execute on function public.set_my_progress(bigint, public."ReadingStatus", integer) from public, anon;
revoke execute on function public.clear_my_progress(bigint)                               from public, anon;

grant execute on function public.can_view_book(bigint)                                   to authenticated;
grant execute on function public.set_my_progress(bigint, public."ReadingStatus", integer) to authenticated;
grant execute on function public.clear_my_progress(bigint)                               to authenticated;
