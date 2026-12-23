# Ticket Alerts

[![ci](https://github.com/mr-nobody-7/ticket-alerts/actions/workflows/ci.yml/badge.svg)](https://github.com/mr-nobody-7/ticket-alerts/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

**Try the demo:** https://mr-nobody-7.github.io/ticket-alerts/ (the real screens on made-up showtimes,
in your browser, no account needed)

Get a phone alert the moment the shows you want open for booking on BookMyShow: a particular
movie, theatre, date, format, language and time, not just "tickets are live in your city".

![The landing page: choose a rule and see which showtimes would alert](docs/images/landing.jpg)

- Paste a movie or theatre link; pick dates, including ones that are not open yet.
- Describe what counts, for example "Dolby Cinema after 6 PM", and preview it before saving.
- Alerts arrive through [ntfy](https://ntfy.sh) (can ring through Do Not Disturb) and Web Push,
  with a Book now button. Each show is alerted once.
- Watch any other web page for words appearing or disappearing.

It is a personal tool for a few people. It only reads public showtime pages, never books anything,
and keeps to at most 12 page loads a minute.

## How it works

```mermaid
flowchart LR
  web[Next.js app<br/>static files] -->|/api| api[Express API]
  api --> db[(PostgreSQL)]
  worker[Worker: schedule, parse,<br/>match, de-duplicate] --> db
  worker -->|pages, rate limited| site[BookMyShow]
  worker --> ntfy[ntfy] & push[Web Push]
```

One Node process serves the API, the built web pages and the worker.

| Folder | Contents |
| --- | --- |
| `apps/api` | API and worker. `src/core` holds pure functions: parsing and planning |
| `apps/web` | Next.js static export with Tailwind and shadcn/ui |
| `packages/shared` | Zod schemas, types and the matching rules, used by both |
| `deploy` | Release bundle, install script, systemd unit, Caddy config |

The design, API and data model are described in [docs/ENGINEERING.md](docs/ENGINEERING.md).

## Try it

The [online demo](https://mr-nobody-7.github.io/ticket-alerts/) has no server: `apps/web/lib/demo`
answers the screens in the browser, using the same matching rules as the API.

To run everything, you need Node 24, pnpm 10 and Docker. `pnpm demo` runs the whole app against an invented booking site,
so nothing is sent to BookMyShow and alerts are printed in your terminal.

```bash
pnpm install
```

```bash
docker compose -f docker-compose.dev.yml up -d --wait
```

```bash
pnpm demo
```

Then open http://localhost:3100.

## Run it for real

After the first two steps above, copy the settings and put a random value in `JWT_SECRET`
(`openssl rand -hex 32`):

```bash
cp apps/api/.env.example apps/api/.env
```

```bash
pnpm --filter api exec prisma migrate deploy
```

```bash
pnpm dev
```

Open http://localhost:3001 and create an account; the first one can always sign up. The worker
checks real pages for your saved watches: set `RUN_WORKER=false` to stop it.

## Commands

| Command | Does |
| --- | --- |
| `pnpm dev` | API on :3100 and web on :3001 |
| `pnpm test` | All tests, against a fake booking site and a `ta_test` database |
| `pnpm lint` / `pnpm typecheck` | Biome and TypeScript |
| `pnpm build` | Compile the API and export the web app |
| `pnpm --filter api show-theatre <link> [date]` | Print the shows one theatre page lists |

## Settings

All settings are environment variables, listed with comments in
[`apps/api/.env.example`](apps/api/.env.example). Browser alerts need VAPID keys
(`pnpm --filter api exec web-push generate-vapid-keys`); password-reset email needs a Brevo key,
otherwise the reset link is printed to the server log.

## Deploy

Pushing a tag such as `v1.0.0` builds a release. On an Ubuntu 24.04 server, download `install.sh`,
`Caddyfile` and `ticket-alerts.service` from it into one folder, point your domain at the server
and run:

```bash
sudo DOMAIN=alerts.example.com bash install.sh v1.0.0
```

Later releases use `sudo bash install.sh v1.0.1`; `sudo bash install.sh --rollback` goes back.

## Testing approach

Test pages are synthetic: the same data shape as the real site with invented content. Parsing,
matching and planning are pure functions with table tests; the scheduler takes an injected clock;
an end-to-end test drives the whole alert path against a fake site.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems as described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE). This project is not affiliated with or endorsed by BookMyShow.
