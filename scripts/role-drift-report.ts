// Read-only role drift report: compares the User records in Postgres with the
// Firebase Auth accounts and their role claims. Never writes anything.
import { neon, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

import { localNeonFetchEndpoint } from "../src/server/db/neon-endpoint.ts";
import * as schema from "../src/server/db/schema.ts";
import {
  collectRoleDrift,
  formatRoleDriftReport,
} from "./role-drift/report.ts";

try {
  process.loadEnvFile?.();
} catch {
  // No .env file: rely on the process environment.
}

const REQUIRED = [
  "POSTGRES_URL",
  "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
  "FIREBASE_ADMIN_SDK_PRIVATE_KEY",
  "FIREBASE_ADMIN_SDK_CLIENT_EMAIL",
] as const;

async function main() {
  const missing = REQUIRED.filter((name) => !process.env[name]);
  if (missing.length > 0) {
    console.error(`Missing required env: ${missing.join(", ")}`);
    process.exit(1);
  }
  const postgresUrl = process.env.POSTGRES_URL!;

  const endpoint = localNeonFetchEndpoint(
    postgresUrl,
    process.env.NEON_LOCAL_PROXY_PORT,
  );
  if (endpoint) {
    neonConfig.fetchEndpoint = endpoint;
  }
  const db = drizzle(neon(postgresUrl), { schema });

  initializeApp({
    credential: cert({
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID!,
      privateKey: process.env
        .FIREBASE_ADMIN_SDK_PRIVATE_KEY!.replace(/\\n/g, "\n")
        .replace(/"/g, ""),
      clientEmail: process.env.FIREBASE_ADMIN_SDK_CLIENT_EMAIL!,
    }),
  });

  console.log("Role drift report (read-only: nothing is written)\n");
  console.log(
    formatRoleDriftReport(await collectRoleDrift({ db, auth: getAuth() })),
  );
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
