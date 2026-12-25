-- =============================================================================
-- FamilyShelf: guest access links (members can join without an account)
--
-- How it works:
--   * The owner adds a member and gets a secret link: /join#<token>.
--   * Opening it signs the visitor in with Supabase *anonymous sign-in* (a
--     real auth user with no email/password), then redeem_member_link() ties
--     the member row to that user. All existing RLS keeps working, because
--     a guest is an ordinary `authenticated` user with an auth.uid().
--   * The link is the guest's key. Opening it on another device moves access
--     there (one device at a time). If it's lost, the owner resets it: a new
--     link is issued and the old one, and whoever used it, loses access.
--   * If the visitor already has a FamilyShelf account, the row is tied to
--     that account and the link is deleted: from then on the account is the key.
--
-- Treat the link like a password:
--   * 32 random bytes, so it can't be guessed.
--   * Only its SHA-256 hash is stored. Nobody, not even the owner, can read
--     a link back later; it is shown once when created or reset.
--
-- Requires: Authentication → Sign In / Providers → "Allow anonymous sign-ins".
--
-- New/changed error codes (messages are written for people):
--   FS002 link invalid or reset   FS003 already a member
--   FS004 not allowed             FS005 invalid name
--
-- Review before applying. Apply with the Supabase SQL editor or `supabase db push`.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;


-- -----------------------------------------------------------------------------
-- 1. Store link hashes instead of tokens
-- -----------------------------------------------------------------------------

-- Links are now created by RPCs (so the plaintext can be returned once),
-- not by a trigger.
drop trigger if exists create_invite_for_member on public."LibraryMember";
drop function if exists public.create_invite_for_member();

-- Old UUID tokens can't be turned into the new links. Owners can issue
-- new ones with "Reset link".
delete from public."LibraryInvite";

alter table public."LibraryInvite" drop column if exists token;
alter table public."LibraryInvite" add column if not exists "tokenHash" bytea not null unique;

-- (RLS stays on with no policies and no client grants, as before.)


-- -----------------------------------------------------------------------------
-- 2. Internal helpers (not callable by clients)
-- -----------------------------------------------------------------------------

-- 32 random bytes as URL-safe base64 (no padding): about 43 characters.
create or replace function public._new_member_token()
returns text
language sql volatile set search_path = ''
as $$
  select rtrim(translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'), '=');
$$;

create or replace function public._hash_member_token(p_token text)
returns bytea
language sql immutable set search_path = ''
as $$
  select extensions.digest(p_token, 'sha256');
$$;

-- Is this auth user a guest (anonymous sign-in)?
create or replace function public.is_anonymous_user(p_uid uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select u.is_anonymous from auth.users u where u.id = p_uid), false);
$$;


-- -----------------------------------------------------------------------------
-- 3. Owners can't be guests
-- -----------------------------------------------------------------------------
-- Same last-owner guard as before, plus: only account holders can be
-- promoted to owner (a guest who clears their cookies could otherwise
-- leave a library with an owner nobody can sign in as).

create or replace function public.guard_last_owner()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.role = 'owner' and old.role <> 'owner' then
    if new."userId" is null or public.is_anonymous_user(new."userId") then
      raise exception 'Only members who joined with a FamilyShelf account can be owners.'
        using errcode = 'FS004';
    end if;
    return new;
  end if;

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


-- -----------------------------------------------------------------------------
-- 4. RPC functions
-- -----------------------------------------------------------------------------

-- Guests can join libraries, but only account holders can create them.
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
  if public.is_anonymous_user(v_uid) then
    raise exception 'Create a FamilyShelf account to start your own library.' using errcode = 'FS004';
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

  insert into public."LibraryMember" ("libraryId", "userId", role, name)
  values (v_id, v_uid, 'owner', left(coalesce(v_display, 'Owner'), 80));

  return v_id;
end;
$$;

-- Owner adds a member and gets their link in one step. The plaintext
-- token is returned only here, once; only its hash is stored.
create or replace function public.add_member(p_library_id bigint, p_name text)
returns table (member_id bigint, token text)
language plpgsql security definer set search_path = ''
as $$
declare
  v_name      text := btrim(coalesce(p_name, ''));
  v_member_id bigint;
  v_token     text := public._new_member_token();
begin
  if auth.uid() is null or not public.is_library_owner(p_library_id) then
    raise exception 'Only the library owner can add members.' using errcode = 'FS004';
  end if;
  if char_length(v_name) not between 1 and 80 then
    raise exception 'Name must be between 1 and 80 characters.' using errcode = 'FS005';
  end if;

  insert into public."LibraryMember" ("libraryId", name, role)
  values (p_library_id, v_name, 'member')
  returning id into v_member_id;

  insert into public."LibraryInvite" ("memberId", "tokenHash")
  values (v_member_id, public._hash_member_token(v_token));

  return query select v_member_id, v_token;
end;
$$;

-- Owner issues a new link for a guest (or not-yet-joined) member. The old
-- link stops working and the device using it is signed out of the library
-- (userId is cleared). Account members don't use links, so they're refused.
create or replace function public.reset_member_link(p_member_id bigint)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_lib   bigint;
  v_user  uuid;
  v_token text := public._new_member_token();
begin
  select m."libraryId", m."userId" into v_lib, v_user
    from public."LibraryMember" m
    where m.id = p_member_id
    for update;

  if v_lib is null or auth.uid() is null or not public.is_library_owner(v_lib) then
    raise exception 'Only the library owner can reset links.' using errcode = 'FS004';
  end if;
  if v_user is not null and not public.is_anonymous_user(v_user) then
    raise exception 'This member joined with their FamilyShelf account, so they don''t need a link.'
      using errcode = 'FS004';
  end if;

  update public."LibraryMember" set "userId" = null where id = p_member_id;

  insert into public."LibraryInvite" ("memberId", "tokenHash")
  values (p_member_id, public._hash_member_token(v_token))
  on conflict ("memberId")
    do update set "tokenHash" = excluded."tokenHash", "createdAt" = now();

  return v_token;
end;
$$;

-- What the join page shows before anyone signs in. Callable by signed-out
-- visitors (anon) so no guest user is created for a bad link. It reveals
-- three names, and only to someone holding a valid 256-bit token.
create or replace function public.get_link_preview(p_token text)
returns table (library_name text, member_name text, owner_name text)
language sql stable security definer set search_path = ''
as $$
  select
    l.name,
    m.name,
    (select o.name from public."LibraryMember" o
      where o."libraryId" = l.id and o.role = 'owner'
      order by o.id limit 1)
  from public."LibraryInvite" i
  join public."LibraryMember" m on m.id = i."memberId"
  join public."Library" l on l.id = m."libraryId"
  where char_length(p_token) between 20 and 100
    and i."tokenHash" = public._hash_member_token(p_token);
$$;

-- Ties the member row to the caller (a guest or an account holder).
--   * Same user again: nothing to do.
--   * Another device (a new guest): access moves here and the old one loses it.
--   * Account holder: the link is deleted; their account is the key from now on.
create or replace function public.redeem_member_link(p_token text)
returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid       uuid := auth.uid();
  v_member_id bigint;
  v_lib       bigint;
  v_current   uuid;
begin
  if v_uid is null then
    raise exception 'You need to be signed in.' using errcode = 'FS004';
  end if;

  -- FOR UPDATE: two devices redeeming at the same moment are handled one after the other.
  select m.id, m."libraryId", m."userId" into v_member_id, v_lib, v_current
    from public."LibraryInvite" i
    join public."LibraryMember" m on m.id = i."memberId"
    where char_length(coalesce(p_token, '')) between 20 and 100
      and i."tokenHash" = public._hash_member_token(p_token)
    for update;

  if v_member_id is null then
    raise exception 'This link is invalid or has been reset. Ask the library owner for a new one.'
      using errcode = 'FS002';
  end if;

  if v_current is distinct from v_uid then
    if exists (
      select 1 from public."LibraryMember" m
      where m."libraryId" = v_lib and m."userId" = v_uid and m.id <> v_member_id
    ) then
      raise exception 'You are already a member of this library.' using errcode = 'FS003';
    end if;

    update public."LibraryMember" set "userId" = v_uid where id = v_member_id;
  end if;

  if not public.is_anonymous_user(v_uid) then
    delete from public."LibraryInvite" where "memberId" = v_member_id;
  end if;

  return v_lib;
end;
$$;

-- Members of a library, plus whether each one is a guest. auth.users can't
-- be queried by clients, so this SECURITY DEFINER function adds that one
-- flag. It returns nothing for libraries the caller isn't in.
create or replace function public.list_members(p_library_id bigint)
returns table (
  id          bigint,
  "libraryId" bigint,
  name        text,
  role        public."Role",
  "userId"    uuid,
  is_guest    boolean
)
language sql stable security definer set search_path = ''
as $$
  select m.id, m."libraryId", m.name, m.role, m."userId", coalesce(u.is_anonymous, false)
  from public."LibraryMember" m
  left join auth.users u on u.id = m."userId"
  where m."libraryId" = p_library_id
    and public.is_library_member(p_library_id);
$$;


-- -----------------------------------------------------------------------------
-- 5. Remove the old invite functions
-- -----------------------------------------------------------------------------

drop function if exists public.get_invite_token(bigint);
drop function if exists public.get_invite_preview(uuid);
drop function if exists public.accept_invite(uuid, text);


-- -----------------------------------------------------------------------------
-- 6. Function permissions
-- -----------------------------------------------------------------------------

revoke execute on function public._new_member_token()        from public, anon, authenticated;
revoke execute on function public._hash_member_token(text)   from public, anon, authenticated;
revoke execute on function public.is_anonymous_user(uuid)    from public, anon, authenticated;
revoke execute on function public.guard_last_owner()         from public, anon, authenticated;

revoke execute on function public.create_library(text)          from public, anon;
revoke execute on function public.add_member(bigint, text)      from public, anon;
revoke execute on function public.reset_member_link(bigint)     from public, anon;
revoke execute on function public.redeem_member_link(text)      from public, anon;
revoke execute on function public.list_members(bigint)          from public, anon;
revoke execute on function public.get_link_preview(text)        from public;

grant execute on function public.create_library(text)       to authenticated;
grant execute on function public.add_member(bigint, text)   to authenticated;
grant execute on function public.reset_member_link(bigint)  to authenticated;
grant execute on function public.redeem_member_link(text)   to authenticated;
grant execute on function public.list_members(bigint)       to authenticated;
grant execute on function public.get_link_preview(text)     to anon, authenticated;
