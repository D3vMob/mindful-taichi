# AGENTS.md

## Agent commands

Runs on Node 26.x (`engines.node` in package.json, `.nvmrc`). Run from the
repo root. Tests need Docker: Vitest starts a disposable Postgres
plus Neon HTTP proxy test stack with docker compose.

- test-one: `pnpm vitest run {file}`
- test-all: `pnpm test`

To give a checkout its own test stack, set `TEST_STACK_NAME`,
`TEST_POSTGRES_PORT` and `TEST_NEON_PROXY_PORT` (defaults `mindful-taichi-test`,
54329, 4445).
