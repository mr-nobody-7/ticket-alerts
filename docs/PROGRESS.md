# Progress

## T01 — Monorepo and tooling (2026-12-22)

**Done:** pnpm workspace (`apps/web`, `apps/api`, `packages/shared`), strict tsconfig per package,
Biome, `.vscode` settings, `.gitignore`, `.nvmrc`. `pnpm lint` and `pnpm typecheck` pass.

**Decisions**
- Node 24 LTS instead of 22: already installed, and supported for longer.
- pnpm 10.32.1 only (no npm, npx, yarn or corepack).
- Biome skips Markdown, so it doesn't rewrite the docs.
- `api` and `shared` use `NodeNext` resolution; `web` uses `bundler`.

**Follow-ups**
- T02: the CI workflow in `ENGINEERING.md` runs Prisma, tests and build, which don't exist until T03/T04.
- T02: branch protection may not be available on a private repo with a free GitHub plan.
- T18: `create-next-app` may refuse the non-empty `apps/web`.
- T24: the release bundle in `ENGINEERING.md` leaves out `packages/shared`, which the API will need.
