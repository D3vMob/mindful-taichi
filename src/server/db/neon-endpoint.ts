const LOCAL_HOSTS = new Set(["db.localtest.me", "localhost", "127.0.0.1"]);
const DEFAULT_LOCAL_PROXY_PORT = 4444;

// Locally, queries go through Neon's HTTP proxy container in front of Postgres.
// Returns the proxy's fetch endpoint for local hosts, undefined otherwise.
// The port may arrive as a string when env validation is skipped.
export function localNeonFetchEndpoint(
  postgresUrl: string,
  proxyPort?: number | string,
): string | undefined {
  const { hostname } = new URL(postgresUrl);
  if (!LOCAL_HOSTS.has(hostname)) return undefined;
  return `http://${hostname}:${proxyPort ?? DEFAULT_LOCAL_PROXY_PORT}/sql`;
}
