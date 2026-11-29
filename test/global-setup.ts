import { execSync } from "node:child_process";

import { TEST_DATABASE_DIRECT_URL } from "./test-database";

export default function setup() {
  execSync("docker compose -f docker-compose.test.yml up -d --wait", {
    stdio: "inherit",
  });
  execSync("pnpm exec drizzle-kit push", {
    stdio: "inherit",
    env: {
      ...process.env,
      POSTGRES_URL: TEST_DATABASE_DIRECT_URL,
      SKIP_ENV_VALIDATION: "1",
    },
  });
}
