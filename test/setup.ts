import postgres from "postgres";
import { beforeEach } from "vitest";

import { resetFirebaseAdminMock } from "./firebase-admin-mock";
import { resolveTestStack } from "./test-database";

beforeEach(async () => {
  resetFirebaseAdminMock();
  const sql = postgres(resolveTestStack().directUrl, { max: 1 });
  try {
    const tables = await sql<{ tablename: string }[]>`
      select tablename from pg_tables
      where schemaname = 'public' and tablename like 'mindful-taichi\_%'`;
    if (tables.length > 0) {
      const list = tables.map((t) => `"${t.tablename}"`).join(", ");
      await sql.unsafe(`TRUNCATE ${list} RESTART IDENTITY CASCADE`);
    }
  } finally {
    await sql.end();
  }
});
