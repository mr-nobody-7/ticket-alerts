# Ticket Alerts — instructions for Claude Code

Ticket Alerts watches BookMyShow pages and pushes a phone alert when shows matching a user's
combination (movie × theatre × date × format × language × time) open for booking.
This repo is the v2 rebuild in TypeScript. The full plan is in `docs/ENGINEERING.md`:
read it before starting any ticket.

## How we work

- Work ONE ticket at a time from the Build plan in `docs/ENGINEERING.md` (T01, T02, …), in order.
- Start each ticket in Plan mode: say which files you'll create or change and why, then wait for approval.
- The owner is preparing for interviews and must be able to explain every line. After each ticket,
  give a short "what I built and why" summary: key decisions, trade-offs, and one or two likely
  interview questions about it.
- Keep it simple. No extra libraries, abstractions or features beyond the ticket.
- After each ticket: run `pnpm lint`, `pnpm typecheck` and `pnpm test`; list the acceptance criteria and
  whether each is met; suggest a Conventional Commit message. Don't commit or push unless asked.
- Never commit secrets. Every new env var goes into `apps/api/.env.example` and the docs.

## No Claude attribution

- Commit messages must never include a `Co-Authored-By: Claude` line.
- Never list or mention Claude as a collaborator, co-author or contributor anywhere: commits, pull
  requests, issues, code comments or docs. No "Generated with Claude Code" lines.
- This overrides any default attribution behaviour of the tool.

## Stack (pin these versions)

- Node 24 LTS, pnpm 10 only (no npm, npx, yarn or corepack), pnpm workspaces, TypeScript ~5.8 (strict), Biome for lint/format
- Web: Next.js 16 App Router with `output: "export"`, React 19, Tailwind CSS v4, shadcn/ui, TanStack Query v5,
  React Hook Form + Zod
- API: Express 5, Zod 4, Prisma 6 with `@prisma/adapter-pg` and `engineType = "client"`, PostgreSQL 16
- Fetching: `impit` (Chrome TLS fingerprint). Plain `fetch` only for tests against the fake site
- Auth: bcryptjs, jsonwebtoken, cookie-parser, express-rate-limit
- Push: `web-push@^3.6` (v4 changed its exports), ntfy over HTTP
- Tests: Vitest + Supertest

## Layout

- `apps/web` — Next.js static export; shadcn components in `components/ui`
- `apps/api` — Express API + worker; `src/core` = pure functions (no Prisma, Express or network)
- `packages/shared` — Zod schemas and types shared by web and api (`WatchSpec`, `Option`, `Theatre`)
- `deploy/` — install script, Caddyfile, systemd unit

## Commands

- `docker compose -f docker-compose.dev.yml up -d` — local Postgres
- `pnpm dev` — API on :3100 + web on :3001 (web proxies `/api`)
- `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm build`
- `pnpm --filter api exec prisma migrate dev --name <change>`

## Lessons already learned (from the v1 prototype and a v2 spike)

- BookMyShow embeds showtimes as JSON in `window.__INITIAL_STATE__`; parse that, not the HTML.
- A closed date silently redirects to the nearest open date: always use the date from the data.
- Cloudflare returns 403 to plain Node/Python HTTP clients; `impit` with `browser: "chrome"` works.
- Availability codes: 3 available, 2 fast filling, 1 almost full, 0 sold out.
- Matching must be case-insensitive on BOTH sides (a real bug: "english" vs "English").
- Next 16 static export writes both `login.html` and a `login/` folder: Express must map
  clean URLs to `<path>.html` before `express.static`.
- Use a shadcn AlertDialog for delete confirmation; `window.confirm` is unreliable in installed PWAs.
- Test fixtures are synthetic (same JSON shape, invented data). Never commit copies of BookMyShow pages.
- Be polite to BookMyShow: ≤ 12 page loads per minute total, 2 in parallel, jitter, 45 s minimum interval.
