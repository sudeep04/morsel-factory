# Coding standards

The rules every change to Morsel follows. The implementer builds to them and
the reviewer checks against them, citing each rule by its heading. They
describe how the code is already written; a rule that's missing goes in the
reviewer's "rules this review wanted" list rather than being made up.

## Read the Next.js docs that ship with the app

This is Next.js 16 and it differs from older versions. Before using a Next.js
API, read its guide in `node_modules/next/dist/docs/`, and heed deprecations.

## Dates are calendar strings in the user's timezone

A day is a `"yyyy-mm-dd"` string in the user's timezone, and entries store a
precomputed `loggedDate`. Use the helpers in `src/lib/dates.ts` (`todayIn`,
`dateIn`, `addDays`, …) instead of doing date maths on `Date` objects. Compare
two dates as strings.

## Every read and write is scoped to the signed-in user

- Server actions live in `src/lib/actions/`, start with `"use server"`, and
  call `requireUserId()` before touching the database.
- API routes call `auth()` first and answer `401` with
  `{ "error": "Unauthorized" }` when there's no user.
- Every query filters by that user's id. No query reads another user's rows.

## Check input at the edge

Validate what arrives from the browser before using it: zod schemas
(`src/lib/schemas.ts`) in server actions, explicit checks in API routes. A bad
request gets a `400` with `{ "error": "<a sentence a person can act on>" }`.

## Use the theme's colour tokens

Style with Tailwind classes built on the theme tokens in
`src/app/globals.css` (`text-ink`, `text-ink-dim`, `bg-surface`,
`text-danger`, …). No raw hex colours and no `dark:` variants in components:
the tokens already switch between the light and dark themes.

## Phone first

Morsel is used on a phone. Every screen has to work at iPhone width (390 px)
with touch targets big enough to tap.

## Errors are told to the person

Don't fail silently. When something the user did can't work, say so next to
the control, in plain words, and say what to do about it. Form errors use
`role="alert"`, and the field gets `aria-invalid` and `aria-describedby`.

## Comments say why

Comment the reason a piece of code is the way it is, not what it does. Match
the comments already around the code you change.

## Keep to the ticket

Change what the ticket needs and nothing else: no drive-by refactors, no new
dependencies, and no database schema changes. A schema change needs a
migration in `drizzle/` and is a human's call.
