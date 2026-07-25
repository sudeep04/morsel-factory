# Morsel — Food & Training PWA

A personal food and training companion, installable on iPhone straight from
Safari (no App Store). Log food by typing ("chicken 200gm") or by photo —
Gemini estimates the macros, you confirm/edit, it's saved. Repeated meals
surface as one-tap "Usuals". Weekly analytics show your rhythm against
TDEE-based targets. The Train tab tracks your gym's daily WOD: scores,
benchmarks/1RMs, and a nightly Gemini-written strategy brief you can chat
with (WODs arrive via webhook from the coach's scheduler app).

## Screens

| Today — food tracking | Add — describe, reuse, or snap a meal | Weeks — analytics |
|:---:|:---:|:---:|
| <img src="docs/screenshots/home.png" width="270" alt="Food tracking home"> | <img src="docs/screenshots/add-food.png" width="270" alt="Add food by text or photo"> | <img src="docs/screenshots/analytics.png" width="270" alt="Weekly analytics"> |

| Train — the day's WOD | Coach's brief — written by Gemini | Coach chat — auto-logs your result |
|:---:|:---:|:---:|
| <img src="docs/screenshots/wod-card.png" width="270" alt="The day's WOD"> | <img src="docs/screenshots/coach-brief.png" width="270" alt="Gemini coach's brief"> | <img src="docs/screenshots/coach-chat.png" width="270" alt="Coach chat that logs scores"> |

| Benchmarks & 1RMs | Settings |
|:---:|:---:|
| <img src="docs/screenshots/benchmarks.png" width="270" alt="Benchmarks and 1RMs"> | <img src="docs/screenshots/settings.png" width="270" alt="Settings"> |

## Stack

- **Next.js 16** (App Router, Turbopack) + **Tailwind v4**, deployed on **Vercel**
- **Neon Postgres** (prod) / **PGlite** embedded Postgres (local dev, `./.pglite`) via **Drizzle ORM**
- **Auth.js v5** — Google sign-in, gated by an `ALLOWED_EMAILS` allowlist
- **Gemini** (`@google/genai`, Interactions API, structured JSON output) for text + photo macro estimation

## Local development

```bash
npm install
cp .env.example .env.local   # fill in values (see below)
npx drizzle-kit migrate      # creates the local PGlite database
npm run dev
```

With `AUTH_DEV_LOGIN=true` in `.env.local` you get a "Dev login" button on the
login screen that signs you in as the first `ALLOWED_EMAILS` address — no
Google credentials needed locally. This is hard-disabled on Vercel.

Useful scripts:

- `node scripts/icons.mjs` — regenerate PWA icons from the inline SVG mark
- `node scripts/seed.mjs <userId>` — seed two weeks of demo meals (stop the dev server first; PGlite is single-process)
- `node scripts/shots.mjs` — Playwright iPhone screenshots of every screen (server must be running)

## Environment variables

See `.env.example`. Summary:

| Var | Notes |
|---|---|
| `DATABASE_URL` | Neon pooled connection string. Unset locally → PGlite. |
| `AUTH_SECRET` | `npx auth secret` — use a different value in prod. |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | Google OAuth web client. |
| `ALLOWED_EMAILS` | Comma-separated Google emails allowed to sign in. |
| `GEMINI_API_KEY` | Google AI Studio key. |
| `GEMINI_MODEL` | Briefs & import parsing. Defaults to `gemini-3.5-flash`. |
| `GEMINI_CHAT_MODEL` | Coach chat turns (frequent, cheaper). Defaults to `gemini-3-flash-preview`. |
| `AUTH_DEV_LOGIN` | `true` locally for the dev login button. Never set on Vercel. |
| `WOD_INGEST_SECRET` | Bearer secret the WOD scheduler app uses to POST `/api/wod/ingest`. `openssl rand -hex 32`; same value in the scheduler's env. |
| `CRON_SECRET` | Vercel sends it as `Authorization: Bearer …` on cron calls. `openssl rand -hex 24`. |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` | Web push. `npx web-push generate-vapid-keys`; subject is a `mailto:`. |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Same value as `VAPID_PUBLIC_KEY`. Baked at **build** time — must exist in Vercel before the deploy that ships push. |

Note: this repo gitignores `.env*` including `.env.example`, so the table
above is the canonical committed reference for required vars.

## Deploying to Vercel

1. **Push to GitHub** and import the repo in Vercel (or `npx vercel link` + `npx vercel`).
2. **Neon**: Vercel dashboard → project → Storage → Create Database → **Neon**.
   This injects `DATABASE_URL` automatically.
3. **Google OAuth**: [Google Cloud Console](https://console.cloud.google.com) →
   APIs & Services → Credentials → OAuth client (Web application):
   - JS origins: `http://localhost:3000`, `https://<app>.vercel.app`
   - Redirect URIs: `http://localhost:3000/api/auth/callback/google`,
     `https://<app>.vercel.app/api/auth/callback/google`
4. **Env vars** in Vercel (Production + Preview): `AUTH_SECRET`,
   `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, `ALLOWED_EMAILS`, `GEMINI_API_KEY`,
   `GEMINI_MODEL`, `WOD_INGEST_SECRET`, `CRON_SECRET`, `VAPID_PUBLIC_KEY`,
   `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`.
   Do **not** set `AUTH_DEV_LOGIN`.
5. **Migrate the prod DB** (once per schema change), from your machine:
   ```bash
   DATABASE_URL="<neon-connection-string>" npx drizzle-kit migrate
   ```
   **Migrate BEFORE deploying a build that adds columns** — the deployed code
   `SELECT *`s `profiles`, so new code + old schema breaks every page that
   loads a profile (old code + new columns is safe).
6. **Compute check**: two routes set `maxDuration = 300` (`/api/cron/strategies`,
   `/api/workout-import`); on the Hobby plan that requires **Fluid compute**
   (Project → Settings → Functions). If Fluid is off, either enable it or drop
   both to 60 (a large history import parse measures ~90s and would be killed).
7. Deploy. On iPhone: open the app in Safari → Share → **Add to Home Screen**.
   Then in the installed app: Settings → Workouts → enable notifications
   (first post-deploy check for web push).

## Architecture notes

- **Timezone-correct days**: every entry stores UTC `logged_at` *and* a
  `logged_date` string computed from the profile timezone at insert time, so
  "today" and weekly aggregates are simple indexed `GROUP BY` queries.
- **Usuals are derived, not stored**: identical (name, quantity, macros) rows
  from the last 30 days are grouped and ranked by frequency — history *is* the
  favorites list.
- **Targets**: Mifflin-St Jeor BMR × activity multiplier, 30P/40C/30F split
  (`src/lib/nutrition.ts`). Manual overrides win; blank = follow suggestion.
- **Auth in layouts, not middleware**: the `(app)` layout redirects
  unauthenticated users; API routes check the session themselves. (Next 16
  renamed middleware to proxy; this app simply doesn't need either.)
- **Gemini calls are server-only** (`src/lib/gemini.ts`), with a hand-written
  JSON Schema for the response and zod validation on parse.
