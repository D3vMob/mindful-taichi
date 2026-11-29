import { execSync } from "node:child_process";
import postgres from "postgres";

// A test stack outlives a run, so start every run from an empty schema:
// push then creates schema.ts from scratch and never stops to ask about
// renamed or dropped columns left over from an earlier run.
export async function resetSchema(directUrl: string) {
  const sql = postgres(directUrl, { max: 1, onnotice: () => undefined });
  try {
    await sql.unsafe("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  } finally {
    await sql.end();
  }

  execSync("pnpm exec drizzle-kit push", {
    stdio: "inherit",
    env: {
      ...process.env,
      POSTGRES_URL: directUrl,
      SKIP_ENV_VALIDATION: "1",
    },
  });
}
