-- =============================================================================
-- FamilyShelf V1 — library access
--
-- What this migration does, in order:
--   1. Cleans up rows that would break the new constraints.
--   2. Tightens LibraryMember / Library columns and adds an invite token.
--   3. Sets table/column privileges (what a role may touch at all).
--   4. Adds helper functions used by RLS.
--   5. Enables Row Level Security (which rows a user may touch).
--   6. Adds a trigger so a library can never lose its last owner.
--   7. Adds RPC functions for actions RLS alone can't express safely.
--
-- Why both privileges (3) and RLS (5)?
--   GRANTs decide *which columns/operations* are possible; RLS decides *which rows*.
--   E.g. an owner may UPDATE member rows (RLS), but only the `role`/`name`
--   columns (GRANT) — so they can't re-point a row at someone else's account.
--
-- Error codes raised here (the app maps them to friendly messages):
--   FS001 last owner   FS002 invalid/used invite   FS003 already a member
--   FS004 not allowed  FS005 invalid name
--
-- Review before applying. Apply with the Supabase SQL editor or `supabase db push`.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. Cleanup
-- -----------------------------------------------------------------------------

-- Rows with no library were created by the old "owner row on first sign-in"
-- idea. Ownership is now created together with the library, so they are
-- obsolete. Inspect first if you want:  select * from "LibraryMember" where "libraryId" is null;
delete from public."LibraryMember" where "libraryId" is null;

-- A member must always have a role.
update public."LibraryMember" set role = 'member' where role is null;

-- An owner must be a real account (an unclaimed row can't own anything).
update public."LibraryMember" set role = 'member' where role = 'owner' and "userId" is null;


-- -----------------------------------------------------------------------------
-- 2. Columns and constraints
-- -----------------------------------------------------------------------------

alter table public."LibraryMember"
  alter column "libraryId" set not null,
  alter column role set not null,
  alter column role set default 'member';

-- Deleting a library deletes its memberships.
alter table public."LibraryMember" drop constraint if exists "LibraryMember_libraryId_fkey";
alter table public."LibraryMember"
  add constraint "LibraryMember_libraryId_fkey"
  foreign key ("libraryId") references public."Library"(id) on delete cascade;

-- userId stays NULLABLE on purpose: NULL means "invited, not joined yet".
-- Deleting an account removes its memberships.
alter table public."LibraryMember" drop constraint if exists "LibraryMember_userId_fkey";
alter table public."LibraryMember"
  add constraint "LibraryMember_userId_fkey"
  foreign key ("userId") references auth.users(id) on delete cascade;

-- One membership per account per library. (NULLs are distinct in Postgres,
-- so many unclaimed invites per library are still allowed.)
alter table public."LibraryMember" drop constraint if exists "LibraryMember_libraryId_userId_key";
alter table public."LibraryMember"
  add constraint "LibraryMember_libraryId_userId_key" unique ("libraryId", "userId");

alter table public."LibraryMember" drop constraint if exists "LibraryMember_owner_has_user";
alter table public."LibraryMember"
  add constraint "LibraryMember_owner_has_user" check (role <> 'owner' or "userId" is not null);

-- NOT VALID: enforced for new/updated rows without failing on any legacy data.
alter table public."LibraryMember" drop constraint if exists "LibraryMember_name_length";
alter table public."LibraryMember"
  add constraint "LibraryMember_name_length"
  check (char_length(btrim(name)) between 1 and 80) not valid;

alter table public."Library" drop constraint if exists "Library_name_length";
alter table public."Library"
  add constraint "Library_name_length"
  check (char_length(btrim(name)) between 1 and 80) not valid;

-- Secret token for the invite link. Unguessable (random UUID), unlike the
-- numeric row id. Set to NULL once someone claims the row, so a link works once.
alter table public."LibraryMember"
  add column if not exists "inviteToken" uuid unique default gen_random_uuid();

-- Existing member rows with no account yet get a token; joined rows don't need one.
update public."LibraryMember" set "inviteToken" = gen_random_uuid()
  where "userId" is null and "inviteToken" is null;
update public."LibraryMember" set "inviteToken" = null
  where "userId" is not null;


-- -----------------------------------------------------------------------------
-- 3. Privileges
-- -----------------------------------------------------------------------------

-- Signed-out visitors get nothing.
revoke all on public."Library"       from anon;
revoke all on public."LibraryMember" from anon;

-- Library: read, rename, delete. No INSERT — creation goes through
-- create_library() so the owner row is always created with it.
revoke all on public."Library" from authenticated;
grant select, delete on public."Library" to authenticated;
grant update (name)  on public."Library" to authenticated;

-- LibraryMember: every column EXCEPT inviteToken is readable, so other
-- members can't copy someone's invite link. Consequence for app code:
-- never `select('*')` on this table — list the columns.
revoke all on public."LibraryMember" from authenticated;
grant select (id, "libraryId", name, role, "userId") on public."LibraryMember" to authenticated;
grant insert ("libraryId", name, role)              on public."LibraryMember" to authenticated;
grant update (name, role)                           on public."LibraryMember" to authenticated;
grant delete                                        on public."LibraryMember" to authenticated;


-- -----------------------------------------------------------------------------
-- 4. Helper functions
-- -----------------------------------------------------------------------------
-- SECURITY DEFINER runs as the function owner and so skips RLS. That is what
-- stops infinite recursion: a LibraryMember policy that queried LibraryMember
-- directly would re-trigger itself. `search_path = ''` prevents a caller from
-- shadowing tables with their own objects, so every name is schema-qualified.

create or replace function public.is_library_member(lib bigint)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public."LibraryMember" m
    where m."libraryId" = lib and m."userId" = auth.uid()
  );
$$;

create or replace function public.is_library_owner(lib bigint)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public."LibraryMember" m
    where m."libraryId" = lib and m."userId" = auth.uid() and m.role = 'owner'
  );
$$;


-- -----------------------------------------------------------------------------
-- 5. Row Level Security
-- -----------------------------------------------------------------------------

alter table public."Library"       enable row level security;
alter table public."LibraryMember" enable row level security;

-- Policies are permissive (OR-ed together), so any older policy could
-- silently widen access. Drop every existing policy on these two tables
-- and define the full set below.
do $$
declare p record;
begin
  for p in
    select policyname, tablename from pg_policies
    where schemaname = 'public' and tablename in ('Library', 'LibraryMember')
  loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

-- Library ---------------------------------------------------------------
create policy "members can view their libraries"
  on public."Library" for select to authenticated
  using (public.is_library_member(id));

create policy "owners can rename their libraries"
  on public."Library" for update to authenticated
  using (public.is_library_owner(id))
  with check (public.is_library_owner(id));

create policy "owners can delete their libraries"
  on public."Library" for delete to authenticated
  using (public.is_library_owner(id));

-- LibraryMember -----------------------------------------------------------
create policy "members can view members of their libraries"
  on public."LibraryMember" for select to authenticated
  using (public.is_library_member("libraryId"));

-- Owners add *unclaimed* member rows only. They cannot attach an account
-- (userId isn't even insertable) — the person does that by accepting the invite.
create policy "owners can add members"
  on public."LibraryMember" for insert to authenticated
  with check (
    public.is_library_owner("libraryId")
    and role = 'member'
    and "userId" is null
  );

create policy "owners can update members"
  on public."LibraryMember" for update to authenticated
  using (public.is_library_owner("libraryId"))
  with check (public.is_library_owner("libraryId"));

-- Owners remove anyone; anyone may remove themselves (leave).
-- The last-owner trigger below still applies to both.
create policy "owners remove members, members leave"
  on public."LibraryMember" for delete to authenticated
  using (public.is_library_owner("libraryId") or "userId" = auth.uid());


-- -----------------------------------------------------------------------------
-- 6. Last-owner guard
-- -----------------------------------------------------------------------------
-- Enforced in the database so no UI bug or direct API call can orphan a library.

create or replace function public.guard_last_owner()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- Only removing or demoting an owner is risky.
  if old.role <> 'owner' or (tg_op = 'UPDATE' and new.role = 'owner') then
    return coalesce(new, old);
  end if;

  -- The whole library is being deleted (FK cascade): allow.
  if not exists (select 1 from public."Library" l where l.id = old."libraryId") then
    return old;
  end if;

  if not exists (
    select 1 from public."LibraryMember" m
    where m."libraryId" = old."libraryId" and m.role = 'owner' and m.id <> old.id
  ) then
    raise exception 'A library must keep at least one owner. Make someone else an owner first, or delete the library.'
      using errcode = 'FS001';
  end if;

  return coalesce(new, old);
end;
$$;

drop trigger if exists guard_last_owner on public."LibraryMember";
create trigger guard_last_owner
  before update of role or delete on public."LibraryMember"
  for each row execute function public.guard_last_owner();


-- -----------------------------------------------------------------------------
-- 7. RPC functions
-- -----------------------------------------------------------------------------
-- These run as SECURITY DEFINER, so each one checks auth.uid() itself.

-- Creates a library and makes the caller its owner in one transaction —
-- there is never a moment where a library exists without an owner.
create or replace function public.create_library(p_name text)
returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_name    text := btrim(coalesce(p_name, ''));
  v_display text;
  v_id      bigint;
begin
  if v_uid is null then
    raise exception 'You need to be signed in.' using errcode = 'FS004';
  end if;
  if char_length(v_name) not between 1 and 80 then
    raise exception 'Library name must be between 1 and 80 characters.' using errcode = 'FS005';
  end if;

  select coalesce(
           nullif(btrim(u.raw_user_meta_data ->> 'name'), ''),
           nullif(split_part(u.email, '@', 1), ''),
           'Owner')
    into v_display
    from auth.users u where u.id = v_uid;

  insert into public."Library" (name) values (v_name) returning id into v_id;

  insert into public."LibraryMember" ("libraryId", "userId", role, name, "inviteToken")
  values (v_id, v_uid, 'owner', left(coalesce(v_display, 'Owner'), 80), null);

  return v_id;
end;
$$;

-- Owner-only: read a member's invite token to build the "copy link" URL.
-- Returns NULL if the member has already joined.
create or replace function public.get_invite_token(p_member_id bigint)
returns uuid
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_lib   bigint;
  v_token uuid;
begin
  select m."libraryId", m."inviteToken" into v_lib, v_token
    from public."LibraryMember" m where m.id = p_member_id;

  if v_lib is null or not public.is_library_owner(v_lib) then
    raise exception 'Only the library owner can get invite links.' using errcode = 'FS004';
  end if;

  return v_token;
end;
$$;

-- What the Confirm Invitation page shows. The invitee isn't a member yet,
-- so RLS would hide the library; this exposes only these three fields,
-- and only to someone holding the secret token. No row = invalid or used.
create or replace function public.get_invite_preview(p_token uuid)
returns table (library_id bigint, library_name text, member_name text, owner_name text)
language sql stable security definer set search_path = ''
as $$
  select
    l.id::bigint,
    l.name::text,
    m.name::text,
    (select o.name::text from public."LibraryMember" o
      where o."libraryId" = l.id and o.role = 'owner'
      order by o.id limit 1)
  from public."LibraryMember" m
  join public."Library" l on l.id = m."libraryId"
  where m."inviteToken" = p_token and m."userId" is null;
$$;

-- Claims an invite: links the caller's account to the member row and burns the token.
create or replace function public.accept_invite(p_token uuid, p_name text)
returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid       uuid := auth.uid();
  v_name      text := btrim(coalesce(p_name, ''));
  v_member_id bigint;
  v_lib       bigint;
begin
  if v_uid is null then
    raise exception 'You need to be signed in.' using errcode = 'FS004';
  end if;
  if char_length(v_name) not between 1 and 80 then
    raise exception 'Name must be between 1 and 80 characters.' using errcode = 'FS005';
  end if;

  -- FOR UPDATE locks the row so two people can't claim the same link at once.
  select m.id, m."libraryId" into v_member_id, v_lib
    from public."LibraryMember" m
    where m."inviteToken" = p_token and m."userId" is null
    for update;

  if v_member_id is null then
    raise exception 'This invitation link is invalid or has already been used.' using errcode = 'FS002';
  end if;

  if exists (
    select 1 from public."LibraryMember" m
    where m."libraryId" = v_lib and m."userId" = v_uid
  ) then
    raise exception 'You are already a member of this library.' using errcode = 'FS003';
  end if;

  update public."LibraryMember"
    set "userId" = v_uid, name = v_name, "inviteToken" = null
    where id = v_member_id;

  return v_lib;
end;
$$;

-- Functions are executable by PUBLIC by default; limit them to signed-in users.
revoke execute on function public.create_library(text)          from public, anon;
revoke execute on function public.get_invite_token(bigint)      from public, anon;
revoke execute on function public.get_invite_preview(uuid)      from public, anon;
revoke execute on function public.accept_invite(uuid, text)     from public, anon;
revoke execute on function public.is_library_member(bigint)     from public, anon;
revoke execute on function public.is_library_owner(bigint)      from public, anon;
revoke execute on function public.guard_last_owner()            from public, anon, authenticated;

grant execute on function public.create_library(text)      to authenticated;
grant execute on function public.get_invite_token(bigint)  to authenticated;
grant execute on function public.get_invite_preview(uuid)  to authenticated;
grant execute on function public.accept_invite(uuid, text) to authenticated;
grant execute on function public.is_library_member(bigint) to authenticated;
grant execute on function public.is_library_owner(bigint)  to authenticated;
