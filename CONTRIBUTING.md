# Contributing

Thanks for helping. This is a small project; small, focused changes are the easiest to accept.

## Set up

Follow [Try it](README.md#try-it). `pnpm demo` runs the whole app against an invented booking site,
so you never need to load BookMyShow to work on it.

## Before you open a pull request

```bash
pnpm lint
```

```bash
pnpm typecheck
```

```bash
pnpm test
```

- One change per pull request, with a [Conventional Commit](https://www.conventionalcommits.org)
  title such as `fix: ...` or `feat(web): ...`.
- Add or update a test when behaviour changes.
- Check screens at phone width, in light and dark mode.
- A new setting goes into `apps/api/.env.example` and [docs/ENGINEERING.md](docs/ENGINEERING.md).

## Rules that are not negotiable

- **Be polite to booking sites.** Changes that raise the request rate, get past logins or captchas,
  or automate booking will not be merged.
- **No copies of real pages** in tests or issues. Test pages are built with invented data in
  `apps/api/test/fixtures.ts`.
- **No secrets** in commits, issues or logs.

## When BookMyShow changes its pages

Change the fixture builder to the new shape, add a failing test, then fix the adapter in
`apps/api/src/core/adapters`.
