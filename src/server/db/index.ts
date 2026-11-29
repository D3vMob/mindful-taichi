import { neon, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";

import { env } from "~/env";
import { localNeonFetchEndpoint } from "./neon-endpoint";
import * as schema from "./schema";

const endpoint = localNeonFetchEndpoint(
  env.POSTGRES_URL,
  env.NEON_LOCAL_PROXY_PORT,
);
if (endpoint) {
  neonConfig.fetchEndpoint = endpoint;
}

// Use this object to send drizzle queries to your DB
export const db = drizzle(neon(env.POSTGRES_URL), { schema });
