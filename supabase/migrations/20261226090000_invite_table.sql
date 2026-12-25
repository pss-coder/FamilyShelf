-- =============================================================================
-- FamilyShelf V1: move invite tokens into their own private table
--
-- Why: the previous migration hid "LibraryMember"."inviteToken" with
-- column-level SELECT grants. That broke ordinary reads: PostgREST queries
-- such as embedded counts (`LibraryMember(count)`) or `select('*')` failed with
-- "permission denied for table LibraryMember". Column privileges and PostgREST
-- don't mix well, and Supabase advises against them.
--
-- Better design: keep the secret in a separate table that clients can't
-- touch at all (RLS on, no policies, no grants). Only the SECURITY DEFINER
-- functions below read or write it. LibraryMember goes back to a normal
-- table-level SELECT grant; RLS still decides which rows each user sees.
--
-- Error codes are unchanged: FS001 last owner, FS002 invalid/used invite,
-- FS003 already a member, FS004 not allowed, FS005 invalid name.
--
-- Review before applying. Apply with the Supabase SQL editor or `supabase db push`.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. The private invite table
-- -----------------------------------------------------------------------------

-- One invite per unclaimed member. Deleted when the member joins or is removed.
create table if not exists public."LibraryInvite" (
  "memberId"  bigint primary key references public."LibraryMember"(id) on delete cascade,
  token       uuid not null unique default gen_random_uuid(),
  "createdAt" timestamptz not null default now()
);

-- RLS on with no policies = no rows for any client role. Revoking grants as
-- well means even a future policy mistake can't expose tokens.
alter table public."LibraryInvite" enable row level security;
revoke all on public."LibraryInvite" from anon, authenticated;


-- -----------------------------------------------------------------------------
-- 2. Move existing tokens, then drop the old column
-- -----------------------------------------------------------------------------

-- Keep existing links working: copy tokens of members who haven't joined yet.
insert into public."LibraryInvite" ("memberId", token)
select m.id, m."inviteToken"
from public."LibraryMember" m
where m."userId" is null and m."inviteToken" is not null
on conflict ("memberId") do nothing;

-- Unclaimed members that somehow have no token get a fresh one.
insert into public."LibraryInvite" ("memberId")
select m.id
from public."LibraryMember" m
where m."userId" is null
on conflict ("memberId") do nothing;

alter table public."LibraryMember" drop column if exists "inviteToken";


-- -----------------------------------------------------------------------------
-- 3. Privileges on LibraryMember
-- -----------------------------------------------------------------------------

-- Reads: normal table-level grant again. RLS limits rows to your libraries.
grant select on public."LibraryMember" to authenticated;

-- Writes keep their column-level grants from the previous migration:
--   insert ("libraryId", name, role), update (name, role)
-- so a client still can't set "userId" and attach someone else's account.
-- (Column grants on writes are fine; the trouble was only with reads.)


-- -----------------------------------------------------------------------------
-- 4. New unclaimed members get an invite automatically
-- -----------------------------------------------------------------------------

create or replace function public.create_invite_for_member()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new."userId" is null then
    insert into public."LibraryInvite" ("memberId") values (new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists create_invite_for_member on public."LibraryMember";
create trigger create_invite_for_member
  after insert on public."LibraryMember"
  for each row execute function public.create_invite_for_member();


-- -----------------------------------------------------------------------------
-- 5. RPC functions, now reading tokens from LibraryInvite
-- -----------------------------------------------------------------------------

-- Same as before, minus the old "inviteToken" column. The owner row has a
-- userId, so the trigger above creates no invite for it.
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

  insert into public."LibraryMember" ("libraryId", "userId", role, name)
  values (v_id, v_uid, 'owner', left(coalesce(v_display, 'Owner'), 80));

  return v_id;
end;
$$;

-- Owner-only: a member's invite token for the "copy link" button.
-- Returns NULL if the member has already joined (their invite is gone).
create or replace function public.get_invite_token(p_member_id bigint)
returns uuid
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_lib   bigint;
  v_token uuid;
begin
  select m."libraryId", i.token into v_lib, v_token
    from public."LibraryMember" m
    left join public."LibraryInvite" i on i."memberId" = m.id
    where m.id = p_member_id;

  if v_lib is null or not public.is_library_owner(v_lib) then
    raise exception 'Only the library owner can get invite links.' using errcode = 'FS004';
  end if;

  return v_token;
end;
$$;

-- What the Confirm Invitation page shows, for whoever holds the token.
-- No row = invalid or already used.
create or replace function public.get_invite_preview(p_token uuid)
returns table (library_id bigint, library_name text, member_name text, owner_name text)
language sql stable security definer set search_path = ''
as $$
  select
    l.id,
    l.name,
    m.name,
    (select o.name from public."LibraryMember" o
      where o."libraryId" = l.id and o.role = 'owner'
      order by o.id limit 1)
  from public."LibraryInvite" i
  join public."LibraryMember" m on m.id = i."memberId"
  join public."Library" l on l.id = m."libraryId"
  where i.token = p_token and m."userId" is null;
$$;

-- Claims an invite: links the caller's account to the member row, then
-- deletes the invite so the link works only once.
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

  -- FOR UPDATE locks the invite and member rows, so two people can't
  -- claim the same link at the same moment.
  select m.id, m."libraryId" into v_member_id, v_lib
    from public."LibraryInvite" i
    join public."LibraryMember" m on m.id = i."memberId"
    where i.token = p_token and m."userId" is null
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
    set "userId" = v_uid, name = v_name
    where id = v_member_id;

  delete from public."LibraryInvite" where "memberId" = v_member_id;

  return v_lib;
end;
$$;


-- -----------------------------------------------------------------------------
-- 6. Function permissions
-- -----------------------------------------------------------------------------
-- `create or replace` keeps existing grants, but restating them keeps this
-- file self-contained. The trigger function is never called directly.

revoke execute on function public.create_invite_for_member()    from public, anon, authenticated;
revoke execute on function public.create_library(text)          from public, anon;
revoke execute on function public.get_invite_token(bigint)      from public, anon;
revoke execute on function public.get_invite_preview(uuid)      from public, anon;
revoke execute on function public.accept_invite(uuid, text)     from public, anon;

grant execute on function public.create_library(text)      to authenticated;
grant execute on function public.get_invite_token(bigint)  to authenticated;
grant execute on function public.get_invite_preview(uuid)  to authenticated;
grant execute on function public.accept_invite(uuid, text) to authenticated;
