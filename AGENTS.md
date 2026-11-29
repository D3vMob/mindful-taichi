# AGENTS.md

## Agent commands

Runs on Node 26.x (`engines.node` in package.json, `.nvmrc`). Run from the
repo root. Tests need Docker: Vitest starts a disposable Postgres
plus Neon HTTP proxy test stack with docker compose.

- test-one: `pnpm vitest run {file}`
- test-all: `pnpm test`
- smoke (admin users): `pnpm smoke:admin-users` — runs `next build` and
  `next start` against its own disposable stack (`mindful-taichi-smoke`,
  ports 54339/4455) and checks a newly inserted User is listed on
  `/nav/admin`. It also starts the Firebase Auth emulator through
  `pnpm dlx firebase-tools` (network access needed on the first run) and signs
  in a throwaway Admin. Needs Docker, takes a few minutes.
- role drift report: `pnpm report:role-drift` — read-only; lists Role mirror/claim
  mismatches and Auth account/User record orphans. Needs production
  `POSTGRES_URL` plus the Firebase admin env vars.

To give a checkout its own test stack, set `TEST_STACK_NAME`,
`TEST_POSTGRES_PORT` and `TEST_NEON_PROXY_PORT` (defaults `mindful-taichi-test`,
54329, 4445).
