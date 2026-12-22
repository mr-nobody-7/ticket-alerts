#!/usr/bin/env bash
# Packs a built checkout into the file the server installs. Run `pnpm build` first.
# Usage: deploy/bundle.sh <output.tar.gz>
set -euo pipefail
out=$(realpath "$1")
cd "$(dirname "$0")/.."
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT

cp --parents -r \
  package.json pnpm-lock.yaml pnpm-workspace.yaml \
  apps/api/package.json apps/api/dist apps/api/prisma \
  apps/web/package.json apps/web/out \
  packages/shared/package.json packages/shared/dist \
  "$stage"
# `prepare` compiles the shared package with dev tools. It is already compiled here.
node -e '
  const fs = require("node:fs");
  const file = process.argv[1];
  const pkg = JSON.parse(fs.readFileSync(file, "utf8"));
  delete pkg.scripts.prepare;
  fs.writeFileSync(file, `${JSON.stringify(pkg, null, 2)}\n`);
' "$stage/package.json"
tar -czf "$out" -C "$stage" .
