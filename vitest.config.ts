import path from "node:path";
import { configDefaults, defineConfig } from "vitest/config";

import { resolveTestStack } from "./test/test-database";

const stack = resolveTestStack();

export default defineConfig({
  resolve: {
    alias: {
      "~": path.resolve(__dirname, "./src"),
      "server-only": path.resolve(__dirname, "./test/server-only-stub.ts"),
    },
  },
  test: {
    environment: "node",
    // `next build` compiles test files under src/pages/api into .next; never collect them.
    exclude: [...configDefaults.exclude, ".next/**"],
    globalSetup: ["./test/global-setup.ts"],
    setupFiles: ["./test/setup.ts"],
    fileParallelism: false,
    env: {
      POSTGRES_URL: stack.appUrl,
      NEON_LOCAL_PROXY_PORT: String(stack.proxyPort),
      SKIP_ENV_VALIDATION: "1",
      NEXT_PUBLIC_FIREBASE_PROJECT_ID: "test-project",
      FIREBASE_ADMIN_SDK_PRIVATE_KEY: "test-private-key",
      FIREBASE_ADMIN_SDK_CLIENT_EMAIL:
        "test@test-project.iam.gserviceaccount.com",
    },
  },
});
