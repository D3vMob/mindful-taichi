import { neon, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";

import { env } from "~/env";
import * as schema from "./schema";

const LOCAL_HOSTS = new Set(["db.localtest.me", "localhost", "127.0.0.1"]);
const LOCAL_PROXY_PORT = 4444;

// Locally, queries go through Neon's HTTP proxy container in front of Postgres.
const { hostname } = new URL(env.POSTGRES_URL);
if (LOCAL_HOSTS.has(hostname)) {
  neonConfig.fetchEndpoint = `http://${hostname}:${LOCAL_PROXY_PORT}/sql`;
}

// Use this object to send drizzle queries to your DB
export const db = drizzle(neon(env.POSTGRES_URL), { schema });
