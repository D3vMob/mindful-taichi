// Connection strings for the disposable Postgres in docker-compose.test.yml.

// Direct Postgres connection, for schema push and table resets.
export const TEST_DATABASE_DIRECT_URL =
  "postgres://postgres:postgres@127.0.0.1:54329/mindful-taichi";

// What the app's `db` sees: db.localtest.me resolves to 127.0.0.1 and routes
// queries through the local Neon HTTP proxy.
export const TEST_DATABASE_APP_URL =
  "postgres://postgres:postgres@db.localtest.me:54329/mindful-taichi";
