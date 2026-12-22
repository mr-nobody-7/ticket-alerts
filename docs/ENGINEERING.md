# Ticket Alerts — Engineering Docs

Dec 22, 2026 · @Vivekananda Godi

## Overview

Ticket Alerts v2 is a TypeScript rebuild of a working Python prototype: it watches BookMyShow pages and pushes a phone alert the moment shows matching a user’s combination of movie, theatre, date, format, language and time open for booking.

This doc is the plan to build v2 properly on a local machine in VS Code, section by section, before any code is written. Read it top to bottom once; afterwards use the Build plan as the working checklist.

| Version | Stack | Status |
| --- | --- | --- |
| v1 (prototype) | Python, FastAPI, SQLite, React (Vite) | Live on Oracle Cloud; watching real pages; source of the verified facts below |
| v2 (this doc) | Next.js + shadcn/ui, Express 5, Prisma, PostgreSQL, TypeScript | Not started; a throwaway spike proved the parts work together |

Facts carried over from v1, verified against live BookMyShow pages and an Oracle server in Hyderabad:

- Every BookMyShow theatre and movie page embeds its full showtime data as JSON in `window.__INITIAL_STATE__`.
- A date that isn’t open yet silently redirects to the nearest open date; the served date must be read from the data, not the URL.
- Cloudflare in front of BookMyShow returns HTTP 403 to plain HTTP clients (Python and Node) but accepts a request with Chrome’s TLS fingerprint. No headless browser is needed.
- Availability codes map to the colours users see: 3 available (green), 2 fast filling and 1 almost full (yellow), 0 sold out.

## Product requirements

The product succeeds if a user hears about a matching show within about 2 minutes of it opening, without false alarms and at ₹0 running cost.

### Problem

Popular releases sell out the best seats (Dolby, IMAX, PCX, evening shows) within minutes of booking opening. Booking sites only notify per city and per movie, not for a specific theatre, format, date and time window. People refresh pages by hand.

### Users

- **Primary:** the owner, booking for themselves and friends in Hyderabad.
- **Secondary:** a few invited friends with their own accounts and alerts.

### Goals and non-goals

| Goals (v2) | Non-goals (v2) |
| --- | --- |
| Alert on any combination of movie × theatre × date × format × language × time | Booking or paying for tickets |
| Watch dates that aren’t open yet; alert when they open | Seat-map level alerts (specific rows or seats) |
| Alert each show once; again only if a sold-out show frees up | Public sign-up at scale or a paid product |
| Email + password accounts; change and reset password | SMS or phone OTP login (not free in India) |
| Installable phone app (PWA) with alarm-style alerts | Native Android or iOS app |
| Runs on Oracle Cloud’s free tier; ₹0 per month | District support (planned for v2.1) |

### User stories

1. As a user, I paste a BookMyShow movie or theatre link and the app fills in the movie, theatre, city and open dates.
2. As a user, I pick dates, including dates that aren’t open yet.
3. As a user, I describe what counts as a match with one or more options, for example “Dolby Cinema after 6 PM at ALLU” or “PCX any time at Prasads”.
4. As a user, I preview what matches right now before I save.
5. As a user, I get a phone alert with a Book now button within about 2 minutes of a match appearing.
6. As a user, I get an alert when a watched date opens for booking.
7. As a user, I pause, resume, edit and delete watches.
8. As a user, I see alert history and whether each watched page is loading fine.
9. As a user, I sign up, log in, change my password and reset a forgotten password by email.
10. As a user, I get a warning if a page keeps failing, so alerts never stop silently.

### Functional requirements

| ID | Requirement |
| --- | --- |
| F1 | Parse BookMyShow theatre and movie links (with or without date and query string) |
| F2 | Read shows from theatre pages and movie pages into one normalised Show record |
| F3 | Detect open, closed and silently redirected dates |
| F4 | Match shows against a watch: dates, movie, theatres, then options (OR between options, AND inside one) |
| F5 | Option conditions: theatre, movie name, language, format any-of, must-have all-of, exclude, time window (may wrap midnight) |
| F6 | Minimum availability: “not sold out” or “plenty left” |
| F7 | Deduplicate alerts per watch and show; re-alert on sold out → available when enabled |
| F8 | Alert on a watched date changing from closed to open |
| F9 | Deliver alerts by ntfy (alarm-style) and Web Push; store every alert |
| F10 | Warn the owner once after N consecutive page failures; reset on recovery |
| F11 | Generic website watch: alert when page text contains / doesn’t contain words |
| F12 | Accounts with email + password, refresh sessions, change and reset password |

### Non-functional requirements

| Area | Target |
| --- | --- |
| Alert latency | Within 1 check interval (default 2 min, minimum 45 s) of a show appearing |
| Politeness | At most 12 page loads per minute across all users; 2 in parallel; ±15% jitter |
| Footprint | Fits a 1 GB Oracle micro server with Postgres; no headless browser |
| Cost | ₹0: Oracle Always Free, ntfy.sh, Brevo free tier, Let’s Encrypt via Caddy |
| Reliability | Restarts on crash (systemd); a failing page warns the owner |
| Security | bcrypt passwords, httpOnly cookies, rate-limited auth, every query scoped to the user |
| Phone UX | Installable PWA, usable one-handed, light and dark mode |

## Architecture

One Node process on one server serves the web app, the API and the polling worker, with PostgreSQL beside it and Caddy in front for HTTPS.

- **Web app** — Next.js static export (HTML, JS, CSS files). Express serves it from the same origin as the API, so cookies are simple and there is no CORS.
- **API** — Express 5 routes for auth, watches, link resolving, preview, settings and activity.
- **Worker** — a scheduler inside the same process. It turns watches into page targets, loads them politely, parses shows, matches them and sends alerts. It can be split into its own process later by setting `RUN_WORKER=false` on the API.
- **Database** — PostgreSQL 16 through Prisma.
- **Outside services** — BookMyShow (read only), ntfy.sh (phone alerts), the browser push service (Web Push), Brevo (reset emails).

### Key decisions

| Decision | Chosen | Rejected | Why |
| --- | --- | --- | --- |
| Getting past Cloudflare | `impit`: HTTP client with Chrome’s TLS fingerprint | Headless Chromium (Playwright) | Same result at a fraction of the memory; verified from Oracle |
| Reading pages | Parse `__INITIAL_STATE__` JSON | CSS selectors on rendered HTML | Exact codes and dates; survives visual redesigns |
| Polling model | In-process scheduler with shared targets | Queue (BullMQ + Redis) | One small server; no Redis to run; a queue is the next step if it scales |
| Deduplication | `SeenShow` row per watch × show, `notified` flag | In-memory set | Survives restarts; idempotent alerts |
| Web hosting | Static export served by Express | Vercel + API on Oracle | Same origin = first-party cookies; no CORS; one deploy |
| ORM runtime | Prisma 6 with the `pg` driver adapter (no Rust engine) | Default Prisma engine | Lighter on 1 GB RAM; no engine binary download |
| Database host | Postgres on the Oracle server | Neon free tier | A 2-minute poller keeps Neon awake and burns its free compute |
| Phone alerts | ntfy + Web Push | SMS, WhatsApp | Free; ntfy can override Do Not Disturb |
| Auth | Email + password, JWT access + rotating refresh token | Sessions in Redis; OAuth only | Simple, stateless checks; reuse detection on refresh |

*Diagram: One small server runs everything; only the worker talks to BookMyShow (system architecture · 1 server, 4 outside services)*

Phone · Web app (PWA) · ntfy app · receives alerts\
Oracle server · Always Free\
Caddy · HTTPS via Let’s Encrypt\
Node process\
Express API · auth, watches · resolve, preview · serves web app\
Worker · planner · scheduler · matcher, notifier\
PostgreSQL 16 · users, watches, seen shows, alerts\
BookMyShow · theatre + movie pages\
ntfy.sh · alarm-style alerts\
Browser push service · Web Push (VAPID)\
Brevo · password-reset emails\
HTTPS\
polled, max 12 loads per minute

The phone only talks to Caddy; the worker is the only part that loads BookMyShow pages, and alerts leave through ntfy and Web Push.

## Tech stack and repository

The stack matches the resume: Next.js, TypeScript, shadcn/ui, TanStack Query, Express 5, Zod, Prisma and PostgreSQL, in a pnpm monorepo.

| Layer | Choice | Notes |
| --- | --- | --- |
| Language | TypeScript 5.8, strict | One language across web, API and shared code |
| Runtime | Node.js 24 LTS | Same version locally, in CI and on the server |
| Package manager | pnpm workspaces | One install, shared lockfile |
| Web | Next.js 16 (App Router, `output: "export"`), React 19 | Client components; no server rendering needed |
| UI | shadcn/ui on Tailwind CSS v4, lucide-react icons | Components copied into the repo and owned by us |
| Forms | React Hook Form + Zod resolver (shadcn Form) | Same Zod schemas as the API |
| Data fetching | TanStack Query v5 | Caching, polling every 15 s, mutations |
| API | Express 5 | Native async error handling |
| Validation | Zod 4 | Shared package `@ta/shared` |
| ORM | Prisma 6 + `@prisma/adapter-pg` | Migrations in `apps/api/prisma/migrations` |
| Database | PostgreSQL 16 | Docker locally, apt package on the server |
| HTTP fetch | `impit` (Chrome TLS fingerprint) | Plain `fetch` kept for tests against a fake site |
| Auth | `bcryptjs`, `jsonwebtoken`, `cookie-parser`, `express-rate-limit` | No native modules: installs cleanly on ARM and x86 |
| Push | `web-push` 3.6 (VAPID) | Pinned: v4 changed its export style |
| Tests | Vitest; Supertest for API routes | Synthetic page fixtures, no copies of BookMyShow pages |
| Lint + format | Biome | One tool, fast |
| CI | GitHub Actions | Lint, typecheck, test, build on every PR |
| Server | Oracle Cloud Always Free, Ubuntu 24.04, Caddy, systemd | HTTPS via Let’s Encrypt |

### Repository layout

```
ticket-alerts/
├─ apps/
│  ├─ web/                 Next.js app (static export)
│  │  ├─ app/              routes: /, /login, /forgot, /reset, /edit, /activity, /settings
│  │  ├─ components/ui/    shadcn components (generated, then owned)
│  │  ├─ components/       app components: watch-card, option-editor, chip-input…
│  │  ├─ lib/              api client, query hooks, push helpers
│  │  └─ public/           manifest, service worker, icons
│  └─ api/                 Express API + worker
│     ├─ prisma/           schema.prisma, migrations/
│     ├─ src/
│     │  ├─ auth/          tokens, routes, mail
│     │  ├─ routes/        watches, editor (resolve, preview), account
│     │  ├─ core/          adapters/, matcher, planner, fetcher, types (pure, unit-tested)
│     │  ├─ worker/        engine (scheduler), notify
│     │  ├─ app.ts         Express app factory (used by tests)
│     │  └─ index.ts       starts the server and the worker
│     └─ test/             unit + route tests, fixtures, fake BookMyShow server
├─ packages/
│  └─ shared/              Zod schemas + types used by web and api (WatchSpec, Option…)
├─ deploy/                install.sh, Caddyfile, ticket-alerts.service
├─ docs/                  this document, exported as Markdown
├─ docker-compose.dev.yml local Postgres
├─ .github/workflows/ci.yml
├─ biome.json
└─ pnpm-workspace.yaml
```

`core/` holds pure functions with no database or network access. That keeps the riskiest logic (parsing and matching) fast to test and easy to explain.

## Data model

Nine tables: a user owns watches, and the worker records which shows it has already alerted and which watched dates are open, so every alert fires exactly once.

| Table | Key | Purpose | Notable columns |
| --- | --- | --- | --- |
| `User` | `id` | Account | `email` (unique, lowercased), `passwordHash` (bcrypt, cost 12), `ntfyTopic` |
| `RefreshToken` | `id` | One row per login session | `tokenHash` (SHA-256, unique), `expiresAt`, `revokedAt` |
| `PasswordReset` | `id` | Reset links | `tokenHash`, `expiresAt` (30 min), `usedAt` |
| `Watch` | `id` | What to look for | `userId`, `name`, `enabled`, `spec` (JSONB, validated by Zod), `lastMatchAt` |
| `SeenShow` | (`watchId`, `showKey`) | Idempotent alerts | `avail`, `notified`, `firstSeen`, `lastSeen`, `data` (the Show as JSON) |
| `DateState` | (`watchId`, `scope`, `day`) | Date open/closed per page scope | `open` |
| `PageTarget` | `key` | Health of each polled page (shared by all users) | `lastCheck`, `lastOk`, `fails`, `lastError`, `shows`, `warned` |
| `Alert` | `id` | Alert history | `userId`, `watchId` (null if deleted), `kind`, `title`, `body`, `url`, `delivered` |
| `PushSubscription` | `id` | Browsers that receive Web Push | `endpoint` (unique), `p256dh`, `auth` |

### Relations and deletes

- Deleting a user cascades to everything they own.
- Deleting a watch cascades to its `SeenShow` and `DateState` rows; its `Alert` rows stay with `watchId` set to null, so history survives.
- `PageTarget` has no owner. Targets are recomputed from active watches on every scheduler tick; a stale row is harmless.

### Why the watch spec is JSONB

A watch is a nested document: movie, theatres, dates and a list of options, each with list-valued conditions. It is always read and written whole and never queried by its inside fields. Storing it as JSONB, validated by one Zod schema shared by web and API, avoids five join tables. The trade-off: database constraints can’t check it, so the Zod schema is the single source of truth.

### Keys that make alerts idempotent

- **Show key** = `site | venueCode | eventCode | YYYYMMDD | HH:MM`, for example `bookmyshow|ALUC|ET00526401|20261226|19:30`. `eventCode` already encodes the movie, language and format.
- **Page key** = `bms | venue or movie | code | date`, for example `bms|venue|ALUC|2026-12-26`. Two watches needing the same page share one load.
- **Scope** = `venue:<code>` or `movie:<eventCode>`. A date counts as open for a watch if any of its scopes reports it open.

## API specification

All endpoints live under `/api`, take and return JSON, and authenticate with httpOnly cookies; every watch query is scoped to the logged-in user.

### Auth (`/api/auth`)

| Method | Path | Body | Success | Notes |
| --- | --- | --- | --- | --- |
| GET | `/config` | — | `{ signupOpen }` | Sign-up open if `ALLOW_SIGNUP=true` or no users yet |
| POST | `/signup` | `{ email, password }` | 201 `{ user }` + cookies | Password ≥ 8 chars; 409 if the email exists; rate-limited |
| POST | `/login` | `{ email, password }` | 200 `{ user }` + cookies | Same 401 for unknown email and wrong password; rate-limited |
| POST | `/refresh` | — (refresh cookie) | 200 + new cookies | Rotates the refresh token; reuse of an old one revokes all sessions |
| POST | `/logout` | — | 200 | Revokes this session’s refresh token, clears cookies |
| GET | `/me` | — | `{ user }` | 401 when not logged in |
| POST | `/change-password` | `{ current, next }` | 200 | Signs out other devices, keeps this one |
| POST | `/forgot` | `{ email }` | 200 always | Emails a 30-minute link; same answer whether or not the email exists |
| POST | `/reset` | `{ token, password }` | 200 + cookies | Single use; revokes all other sessions |

Cookies: `ta_at` access JWT, 15 minutes, path `/`; `ta_rt` refresh token, 30 days, path `/api/auth`. Both `HttpOnly`, `SameSite=Lax`, `Secure` in production. Rate limit: 20 requests per 15 minutes per IP on sign-up, login, forgot and reset.

### Watches (`/api/watches`)

| Method | Path | Body | Success |
| --- | --- | --- | --- |
| GET | `/` | — | `Watch[]` with `status` |
| POST | `/` | `WatchSpec` | 201 `Watch`; its pages become due immediately |
| GET | `/:id` | — | `Watch` |
| PUT | `/:id` | `WatchSpec` | `Watch` |
| PATCH | `/:id/enabled` | `{ enabled }` | `Watch` |
| POST | `/:id/check` | — | `{ ok }`: pages due now |
| POST | `/:id/reset` | — | `{ ok }`: forget alerted shows and date states |
| DELETE | `/:id` | — | 204 |

`status` = `{ state, lastCheck, openDays[], pages, alertedShows, errors[] }`, where `state` is one of `waiting` (no watched date open yet), `checking`, `matched`, `error` (a page failed 3+ times), `paused`, `finished` (all dates past).

### Editor helpers

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| POST | `/api/resolve` | `{ url }` | Movie link: `{ kind: "movie", movie, theatres[], dates[], suggestions }`. Theatre link: `{ kind: "venue", theatre, moviesNow[], dates[], suggestions }`. Any other site: `{ kind: "generic", url }` |
| POST | `/api/preview` | `WatchSpec` | `{ pages[], shows[] (with matched + reason), matched, skippedPages, suggestions }`; up to 8 pages, cached 3 min |

### Account (`/api/me`)

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| GET | `/settings` | — | `{ email, name, ntfyTopic, push: { available, publicKey, devices } }` |
| PUT | `/settings` | `{ name?, ntfyTopic? }` | `{ ok }`; topic is letters, digits, `-`, `_` |
| POST | `/test-alert` | — | `{ delivered: "ntfy,push" }`; 400 if no channel is set up |
| POST | `/push/subscribe` | `PushSubscription.toJSON()` | 201 |
| POST | `/push/unsubscribe` | `{ endpoint }` | `{ ok }` |
| GET | `/alerts` | — | Last 100 alerts with `watchName` |
| GET | `/pages` | — | Pages polled for this user’s watches, with health and `nextIn` seconds |

### WatchSpec (shared Zod schema)

```ts
{
  name: string;                       // 1–120 chars
  site: "bookmyshow" | "generic";
  city: string;                       // "hyderabad"
  movie: { title, group, eventCode, slug, formats[] } | null;
  theatres: { code, name, slug }[];   // up to 15
  dates: string[];                    // "YYYY-MM-DD", up to 14
  options: {                          // 1–8; any option can match
    label: string;
    theatres: string[]; movies: string[]; languages: string[];
    formats: string[]; mustHave: string[]; exclude: string[];
    timeFrom: "HH:MM" | null; timeTo: "HH:MM" | null;
  }[];
  minAvailability: 0 | 1 | 2 | 3;     // 1 = not sold out, 3 = only "available"
  alertDateOpen: boolean;
  alertReopen: boolean;
  interval: number;                   // seconds, 45–3600
  generic: { url, anyOf[], allOf[], noneOf[] } | null;
}
```

### Errors

Every error is `{ "error": "<message a person can read>" }`. Zod failures return 400 with the issue messages joined; unknown routes 404; unexpected failures 500 with the details only in the server log.

## Core engine

The engine is five small parts with one job each: adapters read pages into shows, the matcher judges shows, the planner chooses pages, the scheduler paces loads, and the notifier delivers alerts.

### Adapters (`core/adapters`)

Every adapter turns a page into one `PageResult`: the requested date, the date actually served, a map of dates to open/closed, and a list of `Show` records.

| Adapter | Reads | Gives |
| --- | --- | --- |
| BookMyShow theatre page `/cinemas/<city>/<slug>/buytickets/<CODE>/<YYYYMMDD>` | `venueShowtimesFunctionalApi` query in `__INITIAL_STATE__` | All movies, formats and showtimes at one theatre on one date; `ShowDatesArray` with `isDisabled` |
| BookMyShow movie page `/movies/<city>/<slug>/buytickets/<ET code>/<YYYYMMDD>` | `showtimesFunctionalApi` query | All theatres for one movie and format; the date strip; the other formats from the format selector |
| Generic website | Visible page text | Matched yes/no, the words found, a short excerpt |

`Show` = `{ site, venueCode, venueName, movie, language, format, attributes, screen, date, time, timeLabel, avail, eventCode, group, url }`. `group` (BookMyShow’s EventGroup) ties all formats of one movie together.

When the page has no `__INITIAL_STATE__`, the adapter throws `ParseError("…bot-check page or layout change")`. That counts as a failed load, so a redesign raises a health warning instead of silently matching nothing.

### Matching rules (`core/matcher`)

A show matches a watch when all of the following hold, checked in this order (the first failing check is the reason shown in Preview):

1. Its date is one of the watch’s dates.
2. It is the watch’s movie: same `group` when both have one, otherwise the movie title contains the watch’s title.
3. Its theatre is one of the watch’s theatres (when any are set).
4. At least one option matches. Inside an option, every non-empty condition must hold:
   - theatres: code equals, or name contains, any entry
   - movies, languages, formats: contains any entry
   - mustHave: contains every entry
   - exclude: contains none (checked against format text and movie name)
   - time window: `timeFrom ≤ time ≤ timeTo`; when `timeFrom > timeTo` the window wraps midnight

“Contains” is case-insensitive after collapsing spaces. Format text = language + format + attributes + screen, for example `English DOLBY CINEMA 2D DOLBY CINEMA SCREEN 1`. A matching show alerts only if `avail ≥ minAvailability`.

### Planner (`core/planner`)

The planner picks the fewest page loads that cover a watch:

- **Watch has theatres** → one theatre page per theatre per future date (one load covers every movie and format there).
- **Watch has only a movie** → one movie page per format per future date (one load covers every theatre). Formats come from the resolved link, or are discovered on the first load.
- **Generic** → its one URL.

Targets from all watches are merged by page key; a shared target uses the fastest interval among its watches. Past dates are dropped, so a watch with only past dates polls nothing.

### Scheduler and processing (`worker/engine`)

Every 2 seconds the scheduler recomputes targets and starts the due ones:

1. A new target is first due after a random 1–30 s, so a restart doesn’t load everything at once.
2. A due target runs if it isn’t already running; its next run = now + interval × random 0.85–1.15.
3. Before each load, a sliding one-minute budget (`MAX_LOADS_PER_MIN`, default 12) waits if full; at most 2 loads run in parallel.
4. The page is fetched with `impit` and parsed. Success resets the target’s failure count; failure increments it, and at `FAIL_ALERT_AFTER` (default 5) the owners get one warning.
5. For each watch on the target:
   - **Dates:** upsert `DateState` for each future watched date. If the date had state rows, none were open, and now one is → “Bookings opened” alert (when enabled). The first sighting is recorded silently.
   - **Shows:** match every show. For each match, load its `SeenShow` row. Alert if it qualifies and (no row, or not yet notified, or it was below the availability bar and re-alerts are on). Upsert all rows in one transaction.
   - **Notify:** one combined alert per watch per page with up to 10 lines, then `lastMatchAt` is set.

“Check now”, create and edit set a watch’s targets due immediately. Preview and link resolving reuse cached page results up to 2–3 minutes old, so editing doesn’t add load.

### Notifier (`worker/notify`)

- **ntfy:** POST JSON to `NTFY_SERVER` with the user’s topic. Priority 5 for show and date alerts (can ring through Do Not Disturb), 3 for health warnings. A “Book now” action opens the booking page.
- **Web Push:** `web-push` with VAPID keys to every saved subscription; 404 or 410 deletes the dead subscription. The service worker shows the notification and opens the URL on tap.
- Every attempt is stored in `Alert` with the channels that succeeded, so “not delivered” is visible in Activity.

## Local development in VS Code

One command (`pnpm dev`) runs the API with hot reload on port 3100 and the Next.js app on port 3001; Postgres runs in Docker.

### Prerequisites (all free)

| Tool | Version | Install |
| --- | --- | --- |
| Git | any recent | git-scm.com |
| Node.js | 24 LTS | fnm or nvm, then `nvm install 24` (or `fnm install 24`) |
| pnpm | 10 | `curl -fsSL https://get.pnpm.io/install.sh \| env PNPM_VERSION=10.32.1 sh -` |
| Docker Desktop | any recent | Free for personal use; runs Postgres. Alternative: install PostgreSQL 16 directly |
| VS Code | any recent | code.visualstudio.com |
| ntfy app | Play Store | To receive test alerts on your phone |

### VS Code extensions

- **Biome** (biomejs.biome): lint and format on save
- **Prisma** (Prisma.prisma): schema highlighting and formatting
- **Tailwind CSS IntelliSense** (bradlc.vscode-tailwindcss): class autocomplete
- **Vitest** (vitest.explorer): run tests from the sidebar
- **Docker** (ms-azuretools.vscode-docker)
- **Error Lens** (usernamehw.errorlens): optional, shows errors inline

Commit `.vscode/extensions.json` with these as recommendations, and `.vscode/settings.json` with `"editor.formatOnSave": true` and `"editor.defaultFormatter": "biomejs.biome"`.

### First-time setup

1. Create the repo on GitHub (`ticket-alerts`, private until you’re ready to show it), clone it, open the folder in VS Code.
2. Create the workspace: root `package.json`, `pnpm-workspace.yaml` (`apps/*`, `packages/*`), `biome.json`, `.gitignore`, `.nvmrc` with `24`.
3. Start Postgres:

   ```
   docker compose -f docker-compose.dev.yml up -d
   ```

   The compose file runs `postgres:16` on port 5432 with user `ta`, password `ta`, database `ticket_alerts`, and a named volume.
4. Create `apps/api/.env` (never committed; `apps/api/.env.example` is committed):

   ```
   DATABASE_URL=postgresql://ta:ta@localhost:5432/ticket_alerts
   JWT_SECRET=<run: openssl rand -hex 32>
   PORT=3100
   APP_URL=http://localhost:3001
   ALLOW_SIGNUP=true
   RUN_WORKER=true
   BMS_BASE=https://in.bookmyshow.com
   FETCH_MODE=impit
   MAX_LOADS_PER_MIN=6
   NTFY_SERVER=https://ntfy.sh
   VAPID_PUBLIC_KEY=<from: pnpm dlx web-push generate-vapid-keys>
   VAPID_PRIVATE_KEY=<same command>
   VAPID_SUBJECT=mailto:you@example.com
   # optional: BREVO_API_KEY=, MAIL_FROM=
   ```
5. Install and migrate:

   ```
   pnpm install
   pnpm --filter api exec prisma migrate dev
   ```
6. Run everything: `pnpm dev`, then open http://localhost:3001. `next dev` rewrites `/api/*` to `http://localhost:3100`, so the browser sees one origin and cookies work exactly as in production.

### Setting up shadcn/ui

Run these inside `apps/web` after creating the Next.js app with Tailwind v4:

```
pnpm dlx shadcn@latest init
pnpm dlx shadcn@latest add button input label card badge form select switch toggle-group checkbox \
  dialog alert-dialog dropdown-menu sheet popover command calendar separator skeleton sonner tabs
```

- Choose the **New York** style and **neutral** base colour, then set the brand colour in `app/globals.css`: `--primary` violet `#5b3df5`, plus a coral accent `#ff6a4d` for the logo gradient. Dark mode follows the phone’s setting.
- shadcn copies component source into `components/ui/`. Treat it as your code: restyle freely, but keep app-specific components in `components/`.
- Static export works with every component above; none needs a server.

Where each component is used:

| Screen | shadcn components |
| --- | --- |
| Login, sign-up, forgot, reset | Card, Form, Input, Label, Button, Tabs (login / create account) |
| Watches list | Card, Badge (status), DropdownMenu (edit, pause, forget, delete), AlertDialog (delete confirm), Skeleton |
| Watch editor | Form, Input, Command + Popover (theatre search), Calendar + Popover (date picker), ToggleGroup (dates, seat rule, interval), Switch, Badge as chips, Separator |
| Preview | Card, Badge (open / not open, availability) |
| Activity | Card, Badge, Separator |
| Settings | Card, Form, Input, Switch (browser alerts), Button, Sonner toasts |

### shadcn MCP server for the AI assistant

The shadcn MCP server lets the coding assistant in VS Code (GitHub Copilot) or Claude Code browse, search and install shadcn components by plain request, so it adds the real component source instead of guessing it. It is free and needs no account; the default shadcn registry needs no configuration.

**VS Code (GitHub Copilot):** commit `.vscode/mcp.json` (the top-level key is `servers`, not `mcpServers`), then open the file and click **Start** next to `shadcn`:

```json
{
  "servers": {
    "shadcn": {
      "command": "pnpm",
      "args": ["dlx", "shadcn@latest", "mcp"]
    }
  }
}
```

**Claude Code:** run `pnpm dlx shadcn@latest mcp init --client claude` in `apps/web` (it writes `.mcp.json`), restart Claude Code, and check `/mcp` shows `Connected`.

Prompts that fit this project:

- “Add the button, card, badge, dialog and alert-dialog components”
- “Show me the shadcn components for a searchable multi-select” (the theatre picker)
- “Add the calendar and popover components for a date picker”

Review every diff the assistant makes, as with any generated code: the components land in `components/ui/` and become your code.

Source: [shadcn MCP server docs](https://ui.shadcn.com/docs/mcp), [MCP for registries](https://ui.shadcn.com/docs/registry/mcp).

### Useful scripts

| Command | Does |
| --- | --- |
| `pnpm dev` | API (tsx watch) + web (next dev) together |
| `pnpm test` | Vitest unit and route tests |
| `pnpm lint` / `pnpm format` | Biome check / fix |
| `pnpm typecheck` | `tsc --noEmit` in every package |
| `pnpm build` | Web static export to `apps/web/out`, then API compile to `apps/api/dist` |
| `pnpm --filter api exec prisma studio` | Browse the database in the browser |
| `pnpm --filter api exec prisma migrate dev --name <change>` | Create a migration after editing the schema |

### Debugging

Add a VS Code launch configuration that runs `apps/api/src/index.ts` through `tsx` with `--inspect` and the `.env` file, so breakpoints work in routes and the worker. For the web app, use the browser’s DevTools; TanStack Query Devtools can be added in development only.

### Working against BookMyShow from home

Keep `MAX_LOADS_PER_MIN=6` and the 2-minute interval while developing. For tests and offline work, set `BMS_BASE` to the fake BookMyShow server in `apps/api/test/fake-bms.ts` and `FETCH_MODE=fetch`.

## Development process

Work happens in small branches, one ticket each, merged into `main` through a pull request that CI must pass; `main` is always deployable.

### Git workflow

1. Pick the next ticket from the Build plan and open a GitHub issue for it (title = ticket ID + name, body = its acceptance criteria as a checklist).
2. Branch from `main`: `feat/T07-watch-crud`, `fix/T21-chip-select`, `docs/…`, `chore/…`.
3. Commit in small steps with Conventional Commits:
   - `feat(api): add watch CRUD routes`
   - `test(core): cover midnight-wrapping time windows`
   - `fix(web): select a format chip on first tap`
4. Push and open a PR that links the issue (`Closes #12`). The PR template asks: what changed, how it was tested, screenshots for UI changes.
5. CI runs lint, typecheck, tests and build. Review your own diff in the PR view before merging; it catches more than reading in the editor.
6. Squash-merge, delete the branch, tick the ticket in this doc.
7. Tag releases `v2.0.0`, `v2.1.0`; the deploy script installs a tag, not a random commit.

Protect `main` in GitHub settings: require a PR and a passing CI check.

### Coding conventions

| Area | Convention |
| --- | --- |
| Types | `strict` TypeScript; no `any` except where parsing the site’s untyped JSON (named `J`, kept inside adapters) |
| Validation | Every request body goes through a Zod schema; shared schemas live in `@ta/shared` |
| Errors | Throw; the Express error handler turns `ZodError` into 400 and everything else into 500. No `try/catch` just to log |
| Async | Express 5 handles rejected promises; never `res.send` after `next(err)` |
| Layers | Routes → services/engine → Prisma. `core/` never imports Prisma, Express or `fetch` |
| Data access | Every watch query includes `userId` from the token, never from the request body |
| Dates | Plain `"YYYY-MM-DD"` strings in IST for show dates; `Date` only for timestamps |
| Config | Read env once in `config.ts`, validated with Zod at startup; the app refuses to start on bad config |
| Naming | Files kebab-case; React components PascalCase; DB models PascalCase singular |
| UI | shadcn components first; Tailwind utility classes; no inline styles; mobile-first, then `sm:` |
| Data fetching | TanStack Query hooks in `lib/queries.ts` (`useWatches`, `useWatch`, `useSaveWatch`…); query keys as constants |
| Comments | Explain why, not what; each module starts with a one-paragraph header |
| Secrets | Only in `.env` files that git ignores; `.env.example` lists every key |

### Definition of done (every ticket)

- [ ] Acceptance criteria met and checked by hand
- [ ] Tests added or updated for logic changes
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` pass locally and in CI
- [ ] UI checked at 390 px wide, in light and dark mode
- [ ] No new env var without an entry in `.env.example` and this doc

## Build plan

V2 ships in six milestones and 25 tickets, built in order: each milestone leaves something runnable, and the riskiest logic (parsing and matching) is built and tested first, before any UI.

1. **M0 Foundations:** repo, tooling, CI, database
2. **M1 Core engine:** pure, unit-tested parsing, matching and planning
3. **M2 API and auth:** Express routes with route tests
4. **M3 Worker and alerts:** polling, dedup, ntfy and Web Push
5. **M4 Web app:** Next.js and shadcn/ui screens
6. **M5 Ship:** deploy to Oracle, replace v1, write the README

Size: S ≈ half a day, M ≈ 1 day, L ≈ 2 days of evening work.

### M0 Foundations

| ID | Ticket | Acceptance criteria | Size | Status |
| --- | --- | --- | --- | --- |
| T01 | Monorepo and tooling | pnpm workspace with `apps/web`, `apps/api`, `packages/shared`; strict tsconfig per package; Biome; `.vscode` settings; `pnpm lint` and `pnpm typecheck` pass on an empty project | S | Done |
| T02 | CI pipeline | GitHub Actions on every PR: install, lint, typecheck; a PR shows a green check; `main` protected | S | In progress |
| T03 | Database and schema | `docker-compose.dev.yml`; Prisma schema with the 9 tables; first migration; `prisma migrate dev` creates them; Prisma Studio opens; CI gains a Postgres service and migration checks | S | Not started |
| T04 | Shared schemas | `@ta/shared` exports `WatchSpec`, `Option`, `Theatre` Zod schemas and types; defaults filled; invalid watches rejected with readable messages; unit tests; CI runs `pnpm test` | S | Not started |

### M1 Core engine

| ID | Ticket | Acceptance criteria | Size | Status |
| --- | --- | --- | --- | --- |
| T05 | Theatre page adapter | Synthetic fixture builder; parses shows with all fields; open/closed dates; detects a redirected date; throws `ParseError` when the page has no data | M | Not started |
| T06 | Movie page adapter and link parser | Parses theatres, shows, date strip and other formats; parses movie and theatre links with or without date and query string; unit tests | M | Not started |
| T07 | Matcher | Tests for every condition: movie group, theatres, language, format any-of, must-have, exclude, time window incl. midnight wrap, OR between options | M | Not started |
| T08 | Planner | Tests: theatres → page per theatre per date; movie only → page per format per date; past dates skipped; two watches share one target with the faster interval | S | Not started |
| T09 | Fetcher | `impit` with Chrome fingerprint; block-page detection; 2 parallel loads max; a manual script loads a live theatre page and prints its shows | S | Not started |

### M2 API and auth

| ID | Ticket | Acceptance criteria | Size | Status |
| --- | --- | --- | --- | --- |
| T10 | Express skeleton | Zod-validated config (bad env = refuses to start); error handler; `/api/health`; app factory used by Supertest; CI runs `pnpm build` | S | Not started |
| T11 | Sign-up, login, sessions | Bcrypt; access + refresh cookies; refresh rotation; reusing a revoked refresh token revokes all sessions; 429 after 20 attempts; route tests | L | Not started |
| T12 | Change and reset password | Change keeps this session, signs out others; reset link single-use, 30 min; Brevo or server log; route tests | M | Not started |
| T13 | Watch CRUD and status | All routes in the API spec; user B gets 404 for user A’s watch; delete cascades seen shows and date states; route tests | M | Not started |
| T14 | Resolve and preview | Resolve returns movie / theatre / generic shapes; preview marks matched shows with reasons; uses the page cache | M | Not started |

### M3 Worker and alerts

| ID | Ticket | Acceptance criteria | Size | Status |
| --- | --- | --- | --- | --- |
| T15 | Scheduler and health | Jittered next-run; load budget per minute; failure counter; one warning at the threshold, reset on recovery; test against the fake site | M | Not started |
| T16 | Date-open and idempotent alerts | End-to-end test on the fake site: watch waits → date opens → one “Bookings opened” + one shows alert → recheck sends nothing → sold-out show freed sends one more | L | Not started |
| T17 | Notifier | ntfy priority 5 with Book now action; Web Push with VAPID; dead subscriptions removed; every alert stored with its channels; test alert reaches a real phone | M | Not started |

### M4 Web app

| ID | Ticket | Acceptance criteria | Size | Status |
| --- | --- | --- | --- | --- |
| T18 | Next.js, shadcn and PWA | Static export builds; shadcn installed with the brand theme; manifest, icons and service worker; installs on Android from Chrome | M | Not started |
| T19 | Auth screens and API client | Login / create account, forgot, reset; client refreshes the session once on 401 and retries; redirect to login when logged out | M | Not started |
| T20 | Watches list | Cards with status badge, dates (open ones highlighted), options summary; menu: edit, pause/resume, forget alerted, delete with AlertDialog; refreshes every 15 s | M | Not started |
| T21 | Watch editor | Paste links; theatre picker with search; date strip + calendar for future dates; options with chips that select on first tap and de-duplicate case-insensitively; alert settings; validation messages | L | Not started |
| T22 | Preview | Pages with open / not open / error; matched shows; non-matching shows with the reason | S | Not started |
| T23 | Activity and settings | Alert history with delivery channels; page health with next check; ntfy topic with random generator; browser push on/off; test alert; change password; log out | M | Not started |

### M5 Ship

| ID | Ticket | Acceptance criteria | Size | Status |
| --- | --- | --- | --- | --- |
| T24 | Deploy and cut over | `deploy/install.sh` sets up Node, Postgres, Caddy and systemd on the Oracle server; HTTPS works; v1 stopped; real watches recreated and alerting | M | Not started |
| T25 | README and portfolio | README with screenshots, architecture diagram, local setup in under 15 minutes; this doc exported to `docs/` | S | Not started |

### Later (v2.1)

| ID | Ticket | Acceptance criteria | Size | Status |
| --- | --- | --- | --- | --- |
| T26 | District adapter | Theatre and movie pages from District parsed into the same `Show` records; same matching and alerts | L | Not started |
| T27 | Share to app | Web Share Target: sharing a BookMyShow or District link from their app opens a new watch with the link filled in | S | Not started |
| T28 | Price and seat-category filters | Option conditions on category name (e.g. Recliner) and maximum price, read from theatre pages | M | Not started |

## Testing and CI

Most tests target the pure engine, where the bugs that matter live; a smaller set of route tests and one end-to-end test against a fake BookMyShow prove the pieces work together.

| Level | Tool | Covers | Runs |
| --- | --- | --- | --- |
| Unit | Vitest | Adapters, matcher, planner, link parser, Zod schemas, alert text | Every save (Vitest watch) and in CI; under 1 s |
| Route | Vitest + Supertest + test Postgres | Auth flows, user isolation, watch CRUD, validation errors | In CI against the Postgres service |
| End-to-end | Vitest + fake BookMyShow server | Watch waits → date opens → alerts → no duplicates → re-alert after sold out; health warning after N failures | In CI |
| Manual | Phone + live site | Real alert on the phone; install as an app; Do Not Disturb override | Before each release |

### Fixtures without BookMyShow’s pages

Tests use a fixture builder (`test/fixtures.ts`) that produces pages with the same `__INITIAL_STATE__` shape but invented theatres, movies and showtimes. The repository never contains copies of BookMyShow pages. When the live layout changes, update the builder to the new shape and add a failing test first.

### Bugs the tests must keep fixed

- Language and theatre names compared case-sensitively (“english” vs “English”): v1 shipped this bug; the matcher tests cover every condition with mixed case.
- A closed date’s redirected shows counted for the requested date.
- The same show alerting twice on consecutive checks.

### CI workflow (`.github/workflows/ci.yml`)

```yaml
# Checks every pull request and every push to main, so main stays deployable.
# Database, test and build steps are added by the tickets that introduce them (T03, T04, T10).
name: ci
on:
  pull_request:
  push:
    branches: [main]
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      # pnpm comes first: setup-node needs it to find the cache. Version: package.json.
      - uses: pnpm/action-setup@v6
      - uses: actions/setup-node@v7
        with:
          node-version-file: .nvmrc
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - run: pnpm lint
      - run: pnpm typecheck
```

The workflow grows with the code. These are added by the ticket named:

- **T03:** a `postgres:16` service (user `ta`, password `ta`, database `ta_test`), `DATABASE_URL`, and after install:
  - `pnpm --filter api exec prisma migrate deploy`
  - `pnpm --filter api exec prisma migrate diff --from-migrations prisma/migrations --to-schema-datamodel prisma/schema.prisma --shadow-database-url "$DATABASE_URL" --exit-code`
- **T04:** `pnpm test`
- **T10:** `JWT_SECRET` (a dummy CI value) and `pnpm build`

The `migrate diff --exit-code` step fails the build if someone edits `schema.prisma` without creating a migration.

## Deployment

V2 replaces v1 on the existing Oracle server: GitHub Actions builds a release bundle for each version tag, and the server installs it into its own folder, so rolling back is switching one link.

### The server today

| Item | Value |
| --- | --- |
| Shape | `VM.Standard.E2.1.Micro` (Always Free, 1 GB RAM, 2 GB swap), Ubuntu 24.04 x86, region Hyderabad |
| Address | `129.203.54.214` → `https://129-203-54-214.sslip.io` |
| Open ports | 22, 80, 443 (VCN security list and the server’s iptables) |
| Running now | v1: systemd service `ticket-alerts` (Python, port 8000) behind Caddy |
| Upgrade path | An Ampere A1 server (up to 4 cores, 24 GB, also free) when capacity frees up; Pay As You Go avoids idle reclaim at ₹0 |

### Release flow

1. Merge to `main`, then tag: `git tag v2.0.0 && git push --tags`.
2. A `release.yml` workflow builds the web export and the API, and attaches `ticket-alerts-v2.0.0.tar.gz` to a GitHub Release: `apps/web/out`, `apps/api/dist`, `apps/api/prisma`, `package.json` files and `pnpm-lock.yaml`. Building in CI avoids running a Next.js build on a 1 GB server.
3. On the server: `sudo deploy/install.sh v2.0.0`.

### What `install.sh` does

- **First run only:** installs Node 24 (NodeSource), pnpm, PostgreSQL 16 and Caddy; creates database `ticket_alerts` with its own user and a random password; writes `/etc/ticket-alerts.env` (mode 600) with `DATABASE_URL`, a random `JWT_SECRET`, fresh VAPID keys, `APP_URL`, `NODE_ENV=production`, `WEB_DIR`; adds a nightly backup cron.
- **Every run:**
  1. Downloads the release into `/opt/ticket-alerts/releases/<tag>` and runs `pnpm install --prod --frozen-lockfile`.
  2. Runs `prisma migrate deploy` (only new migrations apply; existing data stays).
  3. Points `/opt/ticket-alerts/current` at the new release.
  4. Restarts the systemd unit `ticket-alerts` (`node dist/index.js`, `Restart=always`, `MemoryMax=600M`).
  5. Checks `/api/health`; if it fails, points `current` back to the previous release and restarts it.
- The Caddyfile proxies the domain to `127.0.0.1:3000` with automatic HTTPS.

### Cutting over from v1

1. Note your v1 watches (a screenshot of the Watches screen is enough).
2. Stop v1: `sudo systemctl disable --now ticket-alerts`, then rename its unit file so the v2 unit can take the name. Keep the v1 folder for a week.
3. Run `install.sh` for v2, open the site, create your account (the first account can always sign up), and set `ALLOW_SIGNUP=false` afterwards if only invited friends should join.
4. Set your ntfy topic in Settings (the same topic keeps your phone subscription working), send a test alert, and recreate your watches.

### Rollback

`sudo deploy/install.sh --rollback` points `current` at the previous release and restarts. Migrations are written to be additive (new columns nullable or with defaults), so the older code still runs against the newer schema.

### Operations

| Need | Command or place |
| --- | --- |
| Is it running? | `systemctl status ticket-alerts`; `curl -s localhost:3000/api/health` |
| Live logs | `journalctl -u ticket-alerts -f` |
| Pages failing? | Activity screen → Pages being checked; owners also get a warning alert |
| Backups | `pg_dump` nightly to `/var/backups/ticket-alerts`, 7 kept; copy one off the server monthly |
| Restore | `pg_restore -d ticket_alerts <file>` after stopping the service |
| Server stopped by Oracle | Start it from the Oracle console; the service and Caddy start on boot |
| Certificate issues | `journalctl -u caddy -n 50`; ports 80 and 443 must be open in both firewalls |

## Security, privacy and etiquette

The app holds little sensitive data (emails, password hashes, ntfy topics), but it is on the public internet, so every item below is a release requirement.

### Security checklist

- [ ] Passwords hashed with bcrypt, cost 12; minimum 8 characters
- [ ] Login returns the same error and similar timing for unknown email and wrong password
- [ ] Access JWT 15 min; refresh token 30 days, stored only as a SHA-256 hash, rotated on use; reuse revokes all sessions
- [ ] Cookies `HttpOnly`, `SameSite=Lax`, `Secure` in production; no tokens in localStorage
- [ ] Rate limits on sign-up, login, forgot and reset (20 per 15 min per IP); `trust proxy` set so Caddy’s client IP is used
- [ ] Forgot-password answers the same whether or not the email exists; reset links single-use, 30 min
- [ ] Every watch, alert and setting query filtered by the user id from the token; route tests prove user B can’t read user A’s data
- [ ] All input validated by Zod; request bodies capped at 200 KB
- [ ] Secrets only in `/etc/ticket-alerts.env` (mode 600) and local `.env`; `.env.example` has no real values
- [ ] Sign-up closed (`ALLOW_SIGNUP=false`) after the owner and invited friends have accounts
- [ ] Postgres listens on localhost only; only ports 22, 80, 443 open
- [ ] Ubuntu security updates applied monthly (`sudo apt upgrade`)
- [ ] `pnpm audit` reviewed before each release

### Privacy

- Stored per user: email, optional name, password hash, ntfy topic, push endpoints, watches and alert history. Nothing else.
- An ntfy topic on the public ntfy.sh server is readable by anyone who knows its name; the app generates long random topics and says so in Settings.
- Deleting the account (a future ticket) deletes everything by cascade.

### Scraping etiquette

- It is a personal tool for a few people, never a public scraping service.
- At most 12 page loads per minute in total, 2 at a time, 45-second minimum interval, with jitter.
- Pages are shared across watches and users, so ten watches on one theatre cost one load.
- Only public showtime pages are read; no logins, seat maps, or booking flows.
- If BookMyShow starts blocking or asks the app to stop, it stops.

## Interview guide

This project’s strongest story is backend systems depth: a real problem, a polite polling worker, idempotent alerts, and an anti-bot obstacle diagnosed and solved, shipped for ₹0.

### 30-second pitch

“I kept missing Dolby and IMAX seats because booking opens without warning. I built Ticket Alerts: you paste a BookMyShow link, pick dates, theatres and formats, and a worker checks the pages every couple of minutes and rings your phone the moment a matching show opens. It’s Next.js with shadcn on the front, Express, Prisma and Postgres behind it, running on Oracle’s free tier. The interesting parts were reading the site’s embedded data, making alerts fire exactly once, and getting past Cloudflare without a headless browser.”

### Talking points

| Topic | What to say |
| --- | --- |
| Reading pages | The site server-renders its data as JSON in `__INITIAL_STATE__`; parsing that beats CSS selectors: exact availability codes, survives redesigns |
| Silent redirects | Unopened dates redirect to the nearest open date; I read the date the data says, so today’s shows never count as next Saturday’s |
| Anti-bot | Plain HTTP got 403 from the server but worked with a Chrome TLS fingerprint, so the block was the fingerprint, not the IP. I used an impersonating client instead of Playwright: same result, far less memory |
| Idempotency | A `SeenShow` row per watch and show with a `notified` flag; alert only on first qualifying sighting or a sold-out → available change |
| Efficiency | The planner merges watches into shared page targets; ten watches on one theatre = one request |
| Politeness | Global per-minute budget, 2 parallel loads, ±15% jitter, staggered start |
| Reliability | Consecutive failure counter per page; one warning to the owner, reset on recovery; systemd restarts |
| Auth | Short JWT in an httpOnly cookie + rotating refresh token stored as a hash; reuse revokes all sessions |
| Testing | Pure core functions; synthetic fixtures; end-to-end test against a fake site; a real case-sensitivity bug caught by testing against live data |
| Trade-offs | No queue (one small server); JSONB spec instead of five tables; static export served by Express for same-origin cookies |

### Likely questions

**Why poll instead of using webhooks?** The site offers no API or webhooks. Polling at a gentle rate with shared targets is the only option; the design keeps the request count independent of the number of users per page.

**How would you scale to 10,000 users?** Split the worker from the API. Move targets into a queue (BullMQ on Redis) with workers pulling due jobs, keyed by page so one load fans out to all watchers. Shard by city. Add per-host rate limits and proxy rotation only within the site’s terms. Store show snapshots so diffing replaces re-matching every watch.

**What if the site changes its layout?** The adapter throws a `ParseError` when the data is missing, which counts as a failure and warns the owner. Fixture tests pin the shape, so a fix starts as a failing test.

**How do you avoid duplicate alerts after a restart?** The dedup state is in Postgres, not memory; the first sighting of a date is recorded silently; the show key includes venue, event code, date and time.

**Why JWT plus refresh tokens instead of server sessions?** Access checks stay stateless and cheap; refresh tokens are stored hashed so they can be revoked; rotation with reuse detection limits a stolen token’s life.

**Why Postgres and not MongoDB?** Relations (users → watches → seen shows), cascades, unique composite keys for idempotency, and transactions for the batch upsert. The one nested document, the watch spec, sits in JSONB.

**What was the hardest bug?** Language matching was silently case-sensitive, so “English” never matched. Tests passed because they only used format and time conditions. A run against live data showed 3 matches where there should have been 44; I fixed it and added a test for every condition.

**Did you use AI tools?** Answer honestly: say what you designed, what you reviewed and changed, and that you can walk through any file. Interviewers mostly check that you understand the code.

### Resume entry (fill in real numbers once v2 runs)

> **Ticket Alerts — Real-time Movie Booking Notifier** · Next.js · TypeScript · shadcn/ui · Express 5 · Prisma · PostgreSQL · Web Push
>
> - Built a self-hosted alerting app that watches BookMyShow and notifies the phone within about 2 minutes of matching shows opening, with combination rules across theatre, date, format, language and time window.
> - Designed a polling worker with shared page targets, a global rate budget and idempotent per-show deduplication, so N watches on one page cost one request.
> - Parsed the site’s embedded page state into typed records, detected silent date redirects, and replaced a headless browser with TLS-fingerprint impersonation to pass Cloudflare at a fraction of the memory.
> - Shipped on Oracle Cloud’s free tier with Caddy HTTPS, GitHub Actions CI, rotating refresh-token auth and fixture-based tests; \[N\] users, \[N\] alerts sent.

### Before an interview

- [ ] Walk through one alert end to end: link → spec → planner → fetch → parse → match → dedup → notify
- [ ] Draw the architecture from memory
- [ ] Explain the refresh-token rotation and reuse detection
- [ ] Know the numbers: interval, budget, parallelism, table count, test count
- [ ] Have the live app and the repo open on your phone
