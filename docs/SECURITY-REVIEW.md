# Security review

A self-review of the code against the [OWASP Top 10:2025](https://owasp.org/Top10/2025/), made on
23 December 2026. The Top 10 is a list of common risks, not a certification, and this is neither an
independent audit nor a penetration test.

| Risk | What the app does | Still open |
| --- | --- | --- |
| A01 Broken access control | Every watch, alert, page and device query is filtered by the user id from the token; tests show one user cannot reach another's watch. Changes asked for by other websites are refused. Pages typed by users cannot reach private addresses, checked again at connection time, on every redirect | An access token stays valid for up to 15 minutes after a password change |
| A02 Security misconfiguration | Content-Security-Policy, no framing, no sniffing, no referrer, HSTS in production; listens on localhost by default; secrets validated at start and kept in a root-only file; errors show no internals | The policy still allows inline scripts, which the static export needs |
| A03 Supply chain failures | Exact versions and a lockfile; install scripts blocked unless listed; `pnpm audit` clean on the review date; weekly update pull requests | GitHub Actions are pinned to a major version, not a commit |
| A04 Cryptographic failures | bcrypt cost 12; random 256-bit refresh and reset tokens stored only as SHA-256; HS256 pinned; `HttpOnly`, `Secure`, `SameSite=Lax` cookies; HTTPS by Caddy | ntfy topics are only as private as their name |
| A05 Injection | Prisma parameterises every query; every body is validated by Zod; parts of a fetched address allow only plain path characters; React escapes all text | |
| A06 Insecure design | One load budget shared by everything; per-account limits on lookups, checks and test alerts; at most 30 watches; closed sign-up by default | No limit on the number of accounts when sign-up is open |
| A07 Authentication failures | Rate limits on sign-up, login, reset and account deletion; same answer and timing for unknown email and wrong password; refresh tokens rotate and reuse ends all sessions | No multi-factor login; no check against leaked passwords |
| A08 Software or data integrity failures | The server install verifies the release against its published checksum; migrations run from the release itself | The checksum comes from the same place as the release; releases are not signed |
| A09 Logging and alerting failures | Failed logins and reused tokens are logged with the client address; failing pages warn their owner | Logs stay on the server; nothing alerts on attack patterns |
| A10 Mishandling of exceptional conditions | One error handler; a failed page, watch or delivery does not stop the others; undelivered alerts are retried; clean shutdown | |

## Running it safely

- Keep the app behind one reverse proxy and leave `HOST` at `127.0.0.1`. The rate limits trust the
  client address that proxy reports.
- Leave `ALLOW_SIGNUP=false` once your people have accounts. While it is open, `MAX_USERS` caps the number.
- Run `pnpm audit` before each release.

To report a problem, see [SECURITY.md](../SECURITY.md).
