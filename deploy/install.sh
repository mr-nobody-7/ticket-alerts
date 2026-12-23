#!/usr/bin/env bash
# Installs a release on an Ubuntu 24.04 server, or goes back to the previous one.
#   sudo DOMAIN=alerts.example.com bash install.sh v1.0.0    first install
#   sudo bash install.sh v1.0.1                              update
#   sudo bash install.sh --rollback
set -euo pipefail

REPO=${REPO:-mr-nobody-7/ticket-alerts}
ROOT=/opt/ticket-alerts
ENV_FILE=/etc/ticket-alerts.env
PNPM_VERSION=10.32.1
here=$(cd "$(dirname "$0")" && pwd)

die() { echo "error: $*" >&2; exit 1; }
[[ $EUID -eq 0 ]] || die "run with sudo"
[[ $# -eq 1 ]] || die "usage: install.sh <tag> | --rollback"

healthy() {
  for _ in $(seq 1 30); do
    curl -fsS http://127.0.0.1:3000/api/health >/dev/null 2>&1 && return 0
    sleep 1
  done
  return 1
}

activate() {
  ln -sfn "$1" "$ROOT/current"
  systemctl restart ticket-alerts
  healthy
}

if [[ $1 == --rollback ]]; then
  [[ -L $ROOT/previous ]] || die "there is no earlier release"
  before=$(readlink -f "$ROOT/current")
  activate "$(readlink -f "$ROOT/previous")" || die "the earlier release is not healthy either"
  ln -sfn "$before" "$ROOT/previous"
  echo "rolled back to $(basename "$(readlink -f "$ROOT/current")")"
  exit 0
fi

tag=$1
[[ $tag =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "a release tag looks like v1.0.0"

add_repo() { # name, key url, apt line
  install -d -m 755 /etc/apt/keyrings
  curl -fsSL "$2" | gpg --dearmor --yes -o "/etc/apt/keyrings/$1.gpg"
  echo "deb [signed-by=/etc/apt/keyrings/$1.gpg] $3" >"/etc/apt/sources.list.d/$1.list"
}

first_run() {
  [[ -n ${DOMAIN:-} ]] || die "first install needs DOMAIN=your.domain"
  [[ -f $here/Caddyfile && -f $here/ticket-alerts.service ]] ||
    die "put Caddyfile and ticket-alerts.service next to install.sh"
  apt-get update
  apt-get install -y ca-certificates curl gpg openssl
  add_repo nodesource https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key \
    "https://deb.nodesource.com/node_24.x nodistro main"
  add_repo caddy https://dl.cloudsmith.io/public/caddy/stable/gpg.key \
    "https://dl.cloudsmith.io/public/caddy/stable/deb/debian any-version main"
  apt-get update
  apt-get install -y nodejs postgresql-16 caddy
  # Some images install PostgreSQL without starting it.
  systemctl enable --now postgresql
  local arch=x64
  [[ $(uname -m) == aarch64 ]] && arch=arm64
  curl -fsSL -o /usr/local/bin/pnpm \
    "https://github.com/pnpm/pnpm/releases/download/v$PNPM_VERSION/pnpm-linux-$arch"
  chmod 755 /usr/local/bin/pnpm

  id ticket-alerts >/dev/null 2>&1 || useradd --system --home "$ROOT" ticket-alerts
  install -d -m 755 "$ROOT/releases"

  # Every step is safe to repeat, so a first install that failed partway can simply be rerun.
  if [[ -f $ENV_FILE ]]; then
    grep -q '^JWT_SECRET=' "$ENV_FILE" || die "$ENV_FILE is from something else; move it away first"
  else
    local db_password role_sql
    db_password=$(openssl rand -hex 24)
    role_sql="CREATE ROLE ticket_alerts LOGIN PASSWORD '$db_password'"
    if sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='ticket_alerts'" | grep -q 1; then
      role_sql="ALTER ROLE ticket_alerts PASSWORD '$db_password'"
    fi
    sudo -u postgres psql -v ON_ERROR_STOP=1 -c "$role_sql"
    sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='ticket_alerts'" | grep -q 1 ||
      sudo -u postgres createdb -O ticket_alerts ticket_alerts

    (
      umask 077
      cat >"$ENV_FILE" <<ENV
NODE_ENV=production
HOST=127.0.0.1
PORT=3000
APP_URL=https://$DOMAIN
DATABASE_URL=postgresql://ticket_alerts:$db_password@localhost:5432/ticket_alerts
JWT_SECRET=$(openssl rand -hex 32)
ALLOW_SIGNUP=false
MAX_USERS=10
WEB_DIR=$ROOT/current/apps/web/out
NTFY_SERVER=https://ntfy.sh
VAPID_SUBJECT=mailto:${ADMIN_EMAIL:-admin@$DOMAIN}
ENV
    )
  fi

  sed "s/__DOMAIN__/$DOMAIN/" "$here/Caddyfile" >/etc/caddy/Caddyfile
  if ! systemctl reload caddy; then
    ss -ltnp '( sport = :80 or sport = :443 )' >&2 || true
    die "Caddy could not start: is something else using port 80 or 443? See: journalctl -u caddy -n 50"
  fi
  cp "$here/ticket-alerts.service" /etc/systemd/system/
  systemctl daemon-reload
  systemctl enable ticket-alerts

  install -d -o postgres -m 700 /var/backups/ticket-alerts
  cat >/etc/cron.d/ticket-alerts-backup <<'CRON'
0 3 * * * postgres pg_dump -Fc ticket_alerts > /var/backups/ticket-alerts/$(date +\%F).dump && find /var/backups/ticket-alerts -name '*.dump' -mtime +6 -delete
CRON
  # Written last: only now is the setup complete.
  touch "$ROOT/.installed"
}

[[ -f $ROOT/.installed ]] || first_run

release=$ROOT/releases/$tag
if [[ ! -d $release ]]; then
  work=$(mktemp -d)
  trap 'rm -rf "$work"' EXIT
  base=${RELEASE_URL:-https://github.com/$REPO/releases/download/$tag}
  curl -fsSL -o "$work/ticket-alerts-$tag.tar.gz" "$base/ticket-alerts-$tag.tar.gz"
  curl -fsSL -o "$work/SHA256SUMS" "$base/SHA256SUMS"
  (cd "$work" && sha256sum --check --strict SHA256SUMS) || die "the download does not match its checksum"
  install -d -m 755 "$work/app"
  tar -xzf "$work/ticket-alerts-$tag.tar.gz" -C "$work/app"
  (cd "$work/app" && pnpm install --prod --frozen-lockfile --filter 'api...')
  mv "$work/app" "$release"
  chmod 755 "$release"
fi

set -a
# shellcheck source=/dev/null
. "$ENV_FILE"
set +a
# Browser-alert keys are made once, after the first install of the packages.
if ! grep -q '^VAPID_PUBLIC_KEY=' "$ENV_FILE"; then
  (cd "$release/apps/api" && node -e '
    const keys = require("web-push").generateVAPIDKeys();
    console.log(`VAPID_PUBLIC_KEY=${keys.publicKey}\nVAPID_PRIVATE_KEY=${keys.privateKey}`);
  ') >>"$ENV_FILE"
fi
(cd "$release/apps/api" && ./node_modules/.bin/prisma migrate deploy)

previous=
if [[ -L $ROOT/current ]]; then previous=$(readlink -f "$ROOT/current"); fi
if activate "$release"; then
  if [[ -n $previous && $previous != "$release" ]]; then ln -sfn "$previous" "$ROOT/previous"; fi
  echo "installed $tag"
else
  if [[ -n $previous && -d $previous ]]; then activate "$previous" || true; fi
  die "$tag did not become healthy; see: journalctl -u ticket-alerts -n 100"
fi
