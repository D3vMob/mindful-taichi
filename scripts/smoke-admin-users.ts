// Smoke test against a real `next build && next start`: a User record
// inserted after the server is up must be listed on the Admin page.
// Vitest cannot see production caching, so this runs the production server.
import { execSync, spawn, type ChildProcess } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { createServer } from "node:net";
import postgres from "postgres";

import { resetSchema } from "../test/reset-schema.ts";
import { resolveTestStack } from "../test/test-database.ts";

const stack = resolveTestStack({
  TEST_STACK_NAME: "mindful-taichi-smoke",
  TEST_POSTGRES_PORT: "54339",
  TEST_NEON_PROXY_PORT: "4455",
  ...Object.fromEntries(
    Object.entries(process.env).filter(([k]) => k.startsWith("TEST_")),
  ),
});

const composeEnv = {
  ...process.env,
  TEST_STACK_NAME: stack.projectName,
  TEST_POSTGRES_PORT: String(stack.postgresPort),
  TEST_NEON_PROXY_PORT: String(stack.proxyPort),
};

function compose(args: string) {
  execSync(`docker compose -f docker-compose.test.yml ${args}`, {
    stdio: "inherit",
    env: composeEnv,
  });
}

function throwawayPrivateKey() {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  return privateKey.export({ type: "pkcs8", format: "pem" }).toString();
}

function appEnv(): NodeJS.ProcessEnv {
  return {
    ...process.env,
    NODE_ENV: "production",
    POSTGRES_URL: stack.appUrl,
    NEON_LOCAL_PROXY_PORT: String(stack.proxyPort),
    AWS_ACCESS_KEY_ID: "smoke",
    AWS_SECRET_ACCESS_KEY: "smoke",
    FIREBASE_ADMIN_SDK_PRIVATE_KEY: throwawayPrivateKey(),
    FIREBASE_ADMIN_SDK_CLIENT_EMAIL:
      "smoke@smoke-project.iam.gserviceaccount.com",
    SMTP_SERVER_HOST: "localhost",
    SMTP_EMAIL: "smoke@example.com",
    SMTP_PASSWORD: "smoke",
    NEXT_PUBLIC_YOUTUBE_API_KEY: "smoke",
    NEXT_PUBLIC_FIREBASE_API_KEY: "smoke",
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "smoke.example.com",
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: "smoke-project",
    NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: "smoke-bucket",
    NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: "1",
    NEXT_PUBLIC_FIREBASE_APP_ID: "1:1:web:smoke",
    NEXT_PUBLIC_AWS_S3_BUCKET: "smoke-bucket",
  };
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as { port: number };
      server.close(() => resolve(port));
    });
  });
}

async function waitForServer(baseUrl: string) {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    try {
      await fetch(baseUrl);
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  throw new Error(`Server did not respond at ${baseUrl}`);
}

async function getAdminPage(baseUrl: string) {
  const res = await fetch(`${baseUrl}/nav/admin`);
  return { status: res.status, html: await res.text() };
}

async function insertUser(email: string) {
  const sql = postgres(stack.directUrl, { max: 1, onnotice: () => undefined });
  try {
    await sql`INSERT INTO "mindful-taichi_users" (name, surname, role, uuid, email, active)
      VALUES ('Smoke', 'Tester', 'user', ${`smoke-${Date.now()}`}, ${email}, true)`;
  } finally {
    await sql.end();
  }
}

async function run(state: { server?: ChildProcess }): Promise<boolean> {
  compose("up -d --wait");
  await resetSchema(stack.directUrl);

  const env = appEnv();
  execSync("pnpm exec next build", { stdio: "inherit", env });

  const port = await freePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  state.server = spawn("pnpm", ["exec", "next", "start", "-p", String(port)], {
    stdio: "inherit",
    env,
  });
  await waitForServer(baseUrl);

  const before = await getAdminPage(baseUrl); // warm any cache
  console.log(`Warm-up GET /nav/admin -> ${before.status}`);

  const email = `smoke-${Date.now()}@example.com`;
  await insertUser(email);

  const after = await getAdminPage(baseUrl);
  console.log(`GET /nav/admin after insert -> ${after.status}`);
  if (after.status !== 200) {
    console.log(`FAIL: /nav/admin returned HTTP ${after.status}`);
    return false;
  }
  if (!after.html.includes(email)) {
    console.log(
      `FAIL: newly inserted User ${email} is not listed on /nav/admin`,
    );
    return false;
  }
  console.log(`PASS: newly inserted User ${email} is listed on /nav/admin`);
  return true;
}

function cleanup(state: { server?: ChildProcess }) {
  state.server?.kill("SIGTERM");
  try {
    compose("down -v");
  } catch (error) {
    console.error("docker compose down failed", error);
  }
}

async function main() {
  const state: { server?: ChildProcess } = {};
  process.on("SIGINT", () => {
    cleanup(state);
    process.exit(130);
  });
  let passed = false;
  try {
    passed = await run(state);
  } catch (error) {
    console.error("Smoke harness error:", error);
  } finally {
    cleanup(state);
  }
  process.exit(passed ? 0 : 1);
}

await main();
