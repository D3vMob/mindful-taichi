// Settings for the disposable Postgres and Neon HTTP proxy in
// docker-compose.test.yml, configurable per checkout through env vars.

type StackEnv = Record<string, string | undefined>;

function readPort(env: StackEnv, name: string, fallback: number) {
  const raw = env[name];
  if (raw === undefined || raw === "") return fallback;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(
      `${name} must be a port number between 1 and 65535, got "${raw}"`,
    );
  }
  return port;
}

export function resolveTestStack(env: StackEnv = process.env) {
  const postgresPort = readPort(env, "TEST_POSTGRES_PORT", 54329);
  const proxyPort = readPort(env, "TEST_NEON_PROXY_PORT", 4445);
  return {
    // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing -- an empty stack name must fall back to the default
    projectName: env.TEST_STACK_NAME || "mindful-taichi-test",
    postgresPort,
    proxyPort,
    // Direct Postgres connection, for schema push and table resets.
    directUrl: `postgres://postgres:postgres@127.0.0.1:${postgresPort}/mindful-taichi`,
    // What the app's `db` sees: db.localtest.me resolves to 127.0.0.1 and
    // routes queries through the local Neon HTTP proxy.
    appUrl: `postgres://postgres:postgres@db.localtest.me:${postgresPort}/mindful-taichi`,
  };
}
