import { users } from "../../src/server/db/schema.ts";
import { resolveRole } from "../../src/lib/roles.ts";

export interface RoleMismatch {
  uid: string;
  email: string | null;
  mirror: string | null;
  claimRole: string;
}

export interface RoleDriftReport {
  roleMismatches: RoleMismatch[];
  authWithoutRecord: { uid: string; email: string | null }[];
  recordsWithoutAuth: { uuid: string | null; email: string | null }[];
}

interface AuthLike {
  listUsers(
    maxResults?: number,
    pageToken?: string,
  ): Promise<{
    users: {
      uid: string;
      email?: string;
      customClaims?: Record<string, unknown>;
    }[];
    pageToken?: string;
  }>;
}

interface DbLike {
  select(fields: {
    uuid: typeof users.uuid;
    email: typeof users.email;
    role: typeof users.role;
  }): {
    from(
      table: typeof users,
    ): PromiseLike<
      { uuid: string | null; email: string | null; role: string | null }[]
    >;
  };
}

export async function collectRoleDrift({
  db,
  auth,
}: {
  db: DbLike;
  auth: AuthLike;
}): Promise<RoleDriftReport> {
  const rows = await db
    .select({ uuid: users.uuid, email: users.email, role: users.role })
    .from(users);
  // users.uuid is neither unique nor required: keep every row per Auth uid.
  const mirrors = new Map<string, (string | null)[]>();
  for (const row of rows) {
    if (row.uuid === null) continue;
    mirrors.set(row.uuid, [...(mirrors.get(row.uuid) ?? []), row.role]);
  }

  const authUids = new Set<string>();
  const roleMismatches: RoleMismatch[] = [];
  const authWithoutRecord: RoleDriftReport["authWithoutRecord"] = [];
  const accounts: Awaited<ReturnType<AuthLike["listUsers"]>>["users"] = [];
  let pageToken: string | undefined;
  do {
    const page = await auth.listUsers(undefined, pageToken);
    accounts.push(...page.users);
    pageToken = page.pageToken;
  } while (pageToken);
  for (const account of accounts) {
    authUids.add(account.uid);
    if (!mirrors.has(account.uid)) {
      authWithoutRecord.push({
        uid: account.uid,
        email: account.email ?? null,
      });
      continue;
    }
    const claimRole = resolveRole(account.customClaims);
    for (const mirror of mirrors.get(account.uid) ?? []) {
      if (mirror !== claimRole) {
        roleMismatches.push({
          uid: account.uid,
          email: account.email ?? null,
          mirror,
          claimRole,
        });
      }
    }
  }

  const recordsWithoutAuth: RoleDriftReport["recordsWithoutAuth"] = [];
  for (const row of rows) {
    if (row.uuid === null || !authUids.has(row.uuid)) {
      recordsWithoutAuth.push({ uuid: row.uuid, email: row.email });
    }
  }

  return { roleMismatches, authWithoutRecord, recordsWithoutAuth };
}

const NONE = "  None";

export function formatRoleDriftReport(report: RoleDriftReport): string {
  const mismatchLines = report.roleMismatches.map(
    (m) =>
      `  ${m.uid}  ${m.email ?? "(none)"}  mirror: ${m.mirror ?? "(none)"}, claim: ${m.claimRole}`,
  );
  const authLines = report.authWithoutRecord.map(
    (a) => `  ${a.uid}  ${a.email ?? "(none)"}`,
  );
  const recordLines = report.recordsWithoutAuth.map(
    (r) => `  ${r.uuid ?? "(none)"}  ${r.email ?? "(none)"}`,
  );
  return [
    `Role mirror differs from Role claim (${mismatchLines.length})`,
    ...(mismatchLines.length ? mismatchLines : [NONE]),
    "",
    `Auth accounts with no User record (${authLines.length})`,
    ...(authLines.length ? authLines : [NONE]),
    "",
    `User records with no Auth account (${recordLines.length})`,
    ...(recordLines.length ? recordLines : [NONE]),
    "",
  ].join("\n");
}
