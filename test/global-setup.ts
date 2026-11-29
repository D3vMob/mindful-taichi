import { execSync } from "node:child_process";
import postgres from "postgres";

import { resolveTestStack } from "./test-database";

export default async function setup() {
  const stack = resolveTestStack();
  execSync("docker compose -f docker-compose.test.yml up -d --wait", {
    stdio: "inherit",
    env: {
      ...process.env,
      TEST_STACK_NAME: stack.projectName,
      TEST_POSTGRES_PORT: String(stack.postgresPort),
      TEST_NEON_PROXY_PORT: String(stack.proxyPort),
    },
  });

  // The stack outlives a run, so start every run from an empty schema:
  // push then creates schema.ts from scratch and never stops to ask about
  // renamed or dropped columns left over from an earlier run.
  const sql = postgres(stack.directUrl, { max: 1, onnotice: () => undefined });
  try {
    await sql.unsafe("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  } finally {
    await sql.end();
  }

  execSync("pnpm exec drizzle-kit push", {
    stdio: "inherit",
    env: {
      ...process.env,
      POSTGRES_URL: stack.directUrl,
      SKIP_ENV_VALIDATION: "1",
    },
  });
}
