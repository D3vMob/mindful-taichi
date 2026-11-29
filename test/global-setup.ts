import { execSync } from "node:child_process";

import { resolveTestStack } from "./test-database";

export default function setup() {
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
  execSync("pnpm exec drizzle-kit push", {
    stdio: "inherit",
    env: {
      ...process.env,
      POSTGRES_URL: stack.directUrl,
      SKIP_ENV_VALIDATION: "1",
    },
  });
}
