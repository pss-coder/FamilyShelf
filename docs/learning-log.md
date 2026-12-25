# FamilyShelf learning log

What to take from building FamilyShelf (accounts, shared libraries, guest links, shared books with personal progress) so the next app with **users + shared data + permissions** goes faster and safer.

Each section has the idea, where it lives in this repo, and what to do differently next time. Sections marked **Practice** are worth rebuilding yourself without help: that's where the learning sticks.

---

## 1. The workflow that worked

Most bugs in this project came from skipping or rushing a step, so the order matters.

1. **Write the spec as a permission table first.** The phase 1 and 2 specs started with "Capability | Owner | Member". That table *is* the authorization design. Everything else implements it.
2. **Model the data next.** Tables, keys, which columns can be null, uniqueness, and what happens on delete. Decide this before any UI.
3. **Encode the rules in the database.** Constraints, row-level security (RLS), triggers, functions. Apply as a reviewed migration file.
4. **Regenerate types**, so TypeScript knows the real schema.
5. **Write the server layer:** reads in `app/lib/data.ts`, writes in `app/lib/actions.ts`.
6. **Build the UI last**, on top of a layer that is already safe.
7. **Verify in layers:** type check, lint, build, a signed-out smoke test, then a manual two-account test.

> **Lesson:** UI-first feels faster, but it hides permission bugs until late. Rules-first meant the UI could never be the only thing stopping a bad action.

**Next time:** keep each migration in git, in order (`supabase/migrations/`). In this project three migrations ended up in a stash rather than the repo, so the repo didn't describe the live database. Treat migrations as source code.

---

## 2. Data modeling

### What the final model looks like

```
Library 1───* LibraryMember *───1 auth.users   (userId NULL = invited, not joined)
   │              │
   │              ├──1 LibraryInvite            (private: hashed link token)
   │              │
   1              *
   └──* Book 1──* ReadingProgress  (unique per book + member)
```

### Principles, and where we learned them

| Principle | In this repo | The mistake that taught it |
|---|---|---|
| **Make invalid states unrepresentable** | `NOT NULL` on `libraryId`/`role`; `check (role <> 'owner' or "userId" is not null)` | The original schema let `libraryId`, `role` and `userId` all be null, so "an owner of no library" was possible. |
| **Uniqueness belongs in the database** | `unique ("libraryId","userId")`, `unique ("bookId","memberId")` | "A member can't create duplicate progress" is one line of SQL, and it holds even when two requests race. |
| **Decide delete behaviour up front** | `ON DELETE CASCADE` (book → progress), `SET NULL` (who added a book) | Requirement 10 ("deleting a book handles its progress") is a foreign-key option, not app code. |
| **Create related rows in one transaction** | `create_library()` inserts the library *and* the owner row | The first idea created the owner row at first sign-in, before any library existed. |
| **Attach data to the most stable identity** | Progress points at `LibraryMember.id`, not `auth.users.id` | Guests get a new auth user per device, but their member row (and so their progress) survives. |
| **Keep secrets in their own table** | `LibraryInvite` (RLS on, no policies, no grants) | Hiding one column with column-level grants broke ordinary queries (see §8). |

**Practice:** sketch the model for a new idea (e.g. a shared recipe box or chore board) on paper before opening an editor. For every relationship, write down: can it be null? Is it unique? What happens on delete?

---

## 3. Security and authorization

### Defense in depth: every layer checks, and the database decides

| Layer | What it does here | Can a hacker skip it? |
|---|---|---|
| UI (hide buttons) | `OwnerOnlyNotice`, disabled Remove for the last owner | Yes, trivially |
| Proxy | `lib/supabase/middleware.ts` redirects signed-out users | Yes, by calling APIs directly |
| Server actions | `requireUser()`, input validation in `app/lib/actions.ts` | Partly: actions are public HTTP endpoints |
| **Database** | RLS policies, grants, constraints, triggers, `SECURITY DEFINER` functions | **No.** This is the real guard. |

The UI and server checks exist for **good error messages and good UX**. The database exists for **correctness**. Requirement 9 ("enforced by the database, not only by hiding controls") was the most important line in the spec.

### Patterns worth reusing

- **RLS = which rows; GRANTs = which columns and operations.** The owner may update member rows (RLS) but only `name`/`role` (GRANT), so they can't re-point a row at someone else's account.
- **`SECURITY DEFINER` helper functions** (`is_library_member`, `is_library_owner`) avoid policy recursion. Always add `set search_path = ''` and schema-qualify every name.
- **Expose actions, not tables**, when a rule is about *who you are*. `set_my_progress()` takes no member id; it works out "me" from `auth.uid()`. So "a member can't edit another member's progress" is impossible by construction, not just checked.
- **RLS doesn't raise errors on blocked UPDATE/DELETE.** It silently matches 0 rows. Use `{ count: 'exact' }` and treat `0` as "not allowed" (see `renameLibrary`).
- **Not Found, not Forbidden.** A library you're not in looks exactly like one that doesn't exist (`loadLibrary` → `notFound()`), so guessing ids reveals nothing.
- **Never trust server action arguments**, including ids pre-filled with `bind`. Anyone can call the endpoint with other values.
- **Bearer links are passwords:**
  - 256 random bits.
  - Store only the SHA-256 hash, so a link is shown once.
  - Put it in the URL fragment (`/join#token`), so it never reaches server logs.
  - Rotate it on reset.
  - Deny search indexing and the Referer header (`app/join/page.tsx` metadata).
- **Least privilege by default:** `revoke all … from anon`, then grant exactly what's needed. Functions are executable by `PUBLIC` unless you revoke that.

**Practice:** write SQL tests for the permission table (Supabase supports pgTAP via `supabase test db`). For each row in the spec table, write one test that the allowed role succeeds and one that the denied role fails. **This project has no automated tests yet. That is the single biggest gap to close.**

---

## 4. OOD principles, applied to a TypeScript/React/SQL app

There are no classes here, but object-oriented design is about **responsibilities, boundaries and dependencies**, and those apply to modules, functions, components and database objects too.

### S: Single Responsibility
Each module has one reason to change:
- `app/lib/data.ts` handles **reads**.
- `app/lib/actions.ts` handles **writes**.
- `app/lib/auth.ts` handles **who is signed in**.
- `components/ui/*` are **generic visuals**.
- `components/library/*` and `components/books/*` are **feature UI**.
- Pages only **compose**: load data, then render components.

*Smell to watch for:* a page component that queries Supabase, validates input and renders 200 lines of JSX.

### O: Open/Closed
Extend behaviour without editing the core:
- `ActionState<TData>` is generic, so every new action returns the same shape and the existing `useActionFeedback` hook handles toasts for free.
- `ConfirmDialog<T>` took an `onSuccess(result)` callback. Reset link reused it to show the new link without changing the dialog's internals.

### L: Liskov Substitution (in the TypeScript sense)
Variants must work wherever the base is expected:
- `LibraryNameForm` and `BookForm` take a **discriminated union** (`{ mode: 'create' } | { mode: 'rename', … }`). Each variant is a valid "form props" value, and TypeScript forces you to handle both.
- `BookDetail = BookSummary & {...}` can be passed anywhere a `BookSummary` is expected.

### I: Interface Segregation
Don't make consumers depend on shapes they don't need:
- **View models** (`LibrarySummary`, `MemberView`, `BookSummary`) are shaped for the screen, separate from database rows (`Tables<'Book'>`). The dashboard card doesn't receive every column of every table.
- `RoleBadge` takes `{ role }`, not a whole member object.

### D: Dependency Inversion
High-level code depends on abstractions, not details:
- Pages call `getLibraryDetail()`, not `supabase.from(...)`. If you swapped Supabase for another backend, pages wouldn't change.
- `createClient()` is the single factory for the server client. The `await io()` fix for Cache Components went in **one place** and covered every caller.

### More design principles that showed up

- **Encapsulation:** the `LibraryInvite` table is private, and the RPC functions are its public interface. Callers can't break its invariants because they can't touch it.
- **Single source of truth:** the database schema generates the TypeScript types (`lib/supabase/database.types.ts`), and `definitions.ts` *derives* from them. Hand-copied types drift.
- **Invariants live in one place:** "a library always has an owner" is one trigger (`guard_last_owner`), not checks scattered over five buttons.
- **Composition over inheritance:** `Card` + `CardHeader` + `CardAction`, `PageHeader`, `EmptyState`. Small pieces combined, never subclassed.
- **Tell, don't ask:** `set_my_progress(book, status)` tells the database what to do. The alternative, reading the row, deciding insert or update in JavaScript, then writing it, is slower and racy.
- **DRY, but only for real duplication:** `loadLibrary()` and `loadBook()` are shared because the "parse id → auth → load → notFound" sequence repeats on every nested page.

**Practice:** take one page (e.g. `books/[bookId]/page.tsx`) and explain out loud which principle each import serves. If you can't justify an import, it may be in the wrong layer.

---

## 5. Next.js 16 and React 19 patterns used

| Pattern | Where | Why |
|---|---|---|
| Server Components by default; `'use client'` only for interactivity | Pages are server; forms and dialogs are client | Less JavaScript shipped, and data access stays on the server |
| `cacheComponents` + `<Suspense>` around request-specific content | Every page: sync shell + async `…Content` | Static shell renders instantly; personalized data streams in |
| `await io()` before code that reads the clock or randomness | `lib/supabase/server.ts` | Supabase reads `Date.now()` on construction, and Cache Components rejects that during prerender |
| `params` is a `Promise` | `PageProps<'/libraries/[libraryId]'>` | It's a breaking change from older Next.js; always `await params` |
| Server actions + `useActionState` | All forms | Progressive forms with pending state and typed results |
| `revalidatePath('/(app)', 'layout')` | `revalidateApp()` | One call refreshes every signed-in page after a write |
| `not-found.tsx` / `error.tsx` per segment | `[libraryId]/not-found.tsx`, `(app)/error.tsx` | Expected cases vs unexpected failures. In 16.5, `error.tsx` gets `retry`. |
| Route groups | `app/(app)/` | Shared signed-in layout without changing URLs; `/join` sits outside it |

**Always read `node_modules/next/dist/docs/`** for the installed version. This project's Next.js differs from older tutorials (`io()`, `retry`, typed `PageProps`).

---

## 6. UI design: a system so you don't have to be a designer

Good UI here came from **rules applied consistently**, not taste.

1. **Use a design system and only its tokens.** shadcn/ui on Tailwind with semantic colours (`bg-primary`, `text-muted-foreground`, `text-destructive`). Never hard-code `#hex` or `text-red-500`. Dark mode then works for free.
2. **Build a few layout primitives and reuse them:**
   - `PageHeader` (title, description, back link, actions);
   - `Card` sections;
   - `EmptyState` (icon, title, one sentence, one action);
   - `TextField` (label, input, hint/error, wired for screen readers).

   Every page is a stack of these.
3. **Mobile first, with three rules:**
   - single column, `max-w-3xl`;
   - rows `flex-col sm:flex-row`;
   - primary buttons `w-full sm:w-auto`.
4. **Design every state, not just the happy path.** For each screen, check:
   - [ ] loading (skeleton matching the layout)
   - [ ] empty (with the next action)
   - [ ] error (inline for fields, toast for actions, error boundary for crashes)
   - [ ] success (toast and navigation)
   - [ ] pending (disabled button with "Saving…")
   - [ ] not allowed (explain, don't just hide)
5. **Destructive actions get a confirmation** that names the thing and the consequence ("Delete “Dune”? …everyone's reading progress for it. You can't undo this.").
6. **Copy is UI.**
   - Error messages say what to do next ("Make someone else an owner first, or delete the library.").
   - Database errors are mapped to human messages in one place (`friendlyError`).
7. **Accessibility basics:**
   - real `<label>`s;
   - `aria-invalid` and `aria-describedby` on fields;
   - `role="alert"` for errors;
   - radio inputs (not divs) for the status picker;
   - `aria-label` on icon-only buttons.

**Practice:** before coding a screen, list its states (above) and draw them as boxes on paper. Then build them in that order.

---

## 7. Supabase specifics worth remembering

- **Generated types:** `supabase gen types typescript --project-id <ref> --schema public > lib/supabase/database.types.ts`. Run it after every migration.
- **`supabase db query --read-only`** is safe for inspecting production (privileges, policies, owners).
- **Anonymous sign-in** gives a real `authenticated` user with `is_anonymous: true`, so RLS works unchanged. It must be enabled *and saved* in the dashboard. Consider CAPTCHA before launch.
- **Custom error codes** (`raise exception … using errcode = 'FS001'`) arrive as `error.code` in supabase-js, which makes mapping errors to messages clean.
- **PostgREST embeds** (`select('role, Library(id, name, LibraryMember(count))')`) can replace several queries with one. When two foreign keys point at the same table, name the constraint so you can disambiguate.

---

## 8. Bugs we hit: symptom → cause → lesson

| Symptom | Root cause | Lesson |
|---|---|---|
| `permission denied for table LibraryMember` on the dashboard | Column-level SELECT grants (to hide `inviteToken`) broke PostgREST's count/embed queries | Don't hide columns from reads; move secrets into a separate private table. |
| "Next.js encountered `Date.now()` while prerendering" | The Supabase client reads the clock on construction, and Cache Components forbids that in prerender | Put `await io()` in the client factory once. When refactoring, keep the workarounds the old code had (`/owner` already had it). |
| "Guest access isn't turned on" | Anonymous sign-ins weren't enabled or saved in the Supabase dashboard | Config is part of the feature: verify it (`/auth/v1/settings`) and log the raw error, not just a friendly one. |
| A failed form submit wiped what the user typed | React 19 resets uncontrolled forms after an action | Return submitted values (`ActionState.fields`) and use them as `defaultValue`. |
| TypeScript couldn't narrow `if (name.error)` | Truthiness doesn't narrow non-literal unions | Use a discriminant: `{ ok: true } \| { ok: false }`. |
| Repo didn't match the live database | Migrations were stashed, not committed | Commit migrations with the code that needs them. |

The habit behind all of these: **reproduce, find the root cause, fix it in one place, then verify.** For example, I checked `has_table_privilege` before changing anything.

---

## 9. Reusable recipe: "shared resource with members" (for your next app)

Most multi-user ideas (family chores, team recipes, club inventories, shared trips) have this shape:

1. **Container** (`Library`) and **membership** (`LibraryMember`: container, user, role). Create the owner in the same transaction as the container.
2. **Helper functions:** `is_member(container)` and `is_owner(container)`, as `SECURITY DEFINER`.
3. **RLS on every table**, written straight from the permission table.
4. **Shared items** (`Book`) belong to the container; any member can change them (or only the owner, per the spec).
5. **Personal records** (`ReadingProgress`) belong to item + member, are unique per pair, and are written only through "my …" RPCs.
6. **Invites:** an unclaimed member row plus a hashed, rotatable link. Optionally allow guest access through anonymous auth.
7. **Invariants as triggers** (last owner), and **cascades** for cleanup.
8. **Server layer:** `requireUser`, then validate, call, map errors, revalidate. Return `ActionState`.
9. **UI:** the layout primitives and state checklist from §6.
10. **Tests:** one allowed and one denied test per permission row.

---

## 10. What to practice next, in order

1. **Write the RLS tests** (pgTAP) for phases 1–2. You'll understand every policy by trying to break it.
2. **Rebuild one feature from scratch without AI**, e.g. "leave library" or "clear my progress": migration → RPC → action → button → test.
3. **Add end-to-end tests** (Playwright) for the two-account flows in the verification lists.
4. **Add a small feature yourself**, e.g. "total pages" on a book with a progress bar. It touches every layer: schema, constraint, types, form, UI.
5. **Explain these out loud:** "RLS vs GRANT", "why progress uses member id", "why the link is in the fragment". If you can teach it, you own it.

### When working with an AI assistant next time
- Give it the **permission table and the data model** you designed. Let it implement, and **you review the migration line by line** before applying.
- Ask "what could go wrong / how would someone abuse this?" for every feature.
- Make it explain any SQL you don't understand *before* you apply it.
- Keep decisions it can't see (dashboard settings, stashes, other branches) in your own notes, like this log.
