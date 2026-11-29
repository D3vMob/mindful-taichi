import { getAuth } from "firebase-admin/auth";
import { sql } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";

import { seedFirebaseUser } from "../../test/firebase-admin-mock";
import { db } from "~/server/db";
import { users } from "~/server/db/schema";

import { collectRoleDrift, formatRoleDriftReport } from "./report";

vi.mock("firebase-admin/app", () => import("../../test/firebase-admin-mock"));
vi.mock("firebase-admin/auth", () => import("../../test/firebase-admin-mock"));

/* eslint-disable @typescript-eslint/unbound-method -- asserting on and re-mocking methods of the mocked firebase-admin auth object */
describe("role drift report", () => {
  it("reports a User whose Role mirror differs from their Role claim", async () => {
    seedFirebaseUser({
      uid: "uid-drifted",
      email: "drifted@example.com",
      customClaims: { role: "admin" },
    });
    seedFirebaseUser({
      uid: "uid-matching",
      email: "matching@example.com",
      customClaims: { role: "admin" },
    });
    await db.insert(users).values([
      { uuid: "uid-drifted", email: "drifted@example.com", role: "user" },
      { uuid: "uid-matching", email: "matching@example.com", role: "admin" },
    ]);

    const report = await collectRoleDrift({ db, auth: getAuth() });

    expect(report.roleMismatches).toEqual([
      {
        uid: "uid-drifted",
        email: "drifted@example.com",
        mirror: "user",
        claimRole: "admin",
      },
    ]);
  });

  it("treats an Auth account with no Role claim as a Participant", async () => {
    seedFirebaseUser({ uid: "uid-no-claim-admin", email: "a@example.com" });
    seedFirebaseUser({ uid: "uid-no-claim-user", email: "u@example.com" });
    await db.insert(users).values([
      { uuid: "uid-no-claim-admin", email: "a@example.com", role: "admin" },
      { uuid: "uid-no-claim-user", email: "u@example.com", role: "user" },
    ]);

    const report = await collectRoleDrift({ db, auth: getAuth() });

    expect(report.roleMismatches).toEqual([
      {
        uid: "uid-no-claim-admin",
        email: "a@example.com",
        mirror: "admin",
        claimRole: "user",
      },
    ]);
  });

  it("lists Auth accounts with no User record", async () => {
    seedFirebaseUser({
      uid: "uid-orphan-auth",
      email: "orphan@example.com",
      customClaims: { role: "admin" },
    });

    const report = await collectRoleDrift({ db, auth: getAuth() });

    expect(report.authWithoutRecord).toEqual([
      { uid: "uid-orphan-auth", email: "orphan@example.com" },
    ]);
    expect(report.roleMismatches).toEqual([]);
  });

  it("lists User records with no Auth account", async () => {
    await db.insert(users).values([
      {
        uuid: "uid-orphan-record",
        email: "record@example.com",
        role: "user",
      },
    ]);

    const report = await collectRoleDrift({ db, auth: getAuth() });

    expect(report.recordsWithoutAuth).toEqual([
      { uuid: "uid-orphan-record", email: "record@example.com" },
    ]);
  });

  it("lists a User record with no uuid as having no Auth account", async () => {
    await db
      .insert(users)
      .values([{ uuid: null, email: "no-uuid@example.com", role: "user" }]);

    const report = await collectRoleDrift({ db, auth: getAuth() });

    expect(report.recordsWithoutAuth).toEqual([
      { uuid: null, email: "no-uuid@example.com" },
    ]);
  });

  it("compares every User record that points at the same Auth account, even before the unique indexes exist", async () => {
    seedFirebaseUser({
      uid: "uid-duplicated",
      email: "dup@example.com",
      customClaims: { role: "admin" },
    });
    // Production can hold duplicates until the unique indexes are deployed.
    await db.execute(sql`DROP INDEX "users_uuid_unique", "users_email_unique"`);
    let report;
    try {
      await db.insert(users).values([
        { uuid: "uid-duplicated", email: "dup@example.com", role: "user" },
        { uuid: "uid-duplicated", email: "dup@example.com", role: "admin" },
      ]);

      report = await collectRoleDrift({ db, auth: getAuth() });
    } finally {
      await db.execute(sql`DELETE FROM "mindful-taichi_users"`);
      await db.execute(
        sql`CREATE UNIQUE INDEX "users_uuid_unique" ON "mindful-taichi_users" ("uuid")`,
      );
      await db.execute(
        sql`CREATE UNIQUE INDEX "users_email_unique" ON "mindful-taichi_users" ("email")`,
      );
    }

    expect(report.roleMismatches).toEqual([
      {
        uid: "uid-duplicated",
        email: "dup@example.com",
        mirror: "user",
        claimRole: "admin",
      },
    ]);
    expect(report.authWithoutRecord).toEqual([]);
  });

  it("reads every page of Auth accounts", async () => {
    await db
      .insert(users)
      .values([
        { uuid: "uid-page-2-known", email: "known@example.com", role: "user" },
      ]);
    const auth = getAuth();
    vi.mocked(auth.listUsers).mockImplementation((async (
      _maxResults?: number,
      pageToken?: string,
    ) =>
      pageToken === "page-2"
        ? {
            users: [
              { uid: "uid-page-2-known", email: "known@example.com" },
              { uid: "uid-page-2-orphan", email: "orphan2@example.com" },
            ],
            pageToken: undefined,
          }
        : {
            users: [{ uid: "uid-page-1-orphan", email: "orphan1@example.com" }],
            pageToken: "page-2",
          }) as never);

    const report = await collectRoleDrift({ db, auth });

    expect(report.authWithoutRecord).toEqual([
      { uid: "uid-page-1-orphan", email: "orphan1@example.com" },
      { uid: "uid-page-2-orphan", email: "orphan2@example.com" },
    ]);
    expect(report.recordsWithoutAuth).toEqual([]);
  });

  it("never writes to the database or Auth", async () => {
    seedFirebaseUser({
      uid: "uid-drifted",
      email: "drifted@example.com",
      customClaims: { role: "admin" },
    });
    seedFirebaseUser({ uid: "uid-orphan-auth", email: "orphan@example.com" });
    await db.insert(users).values([
      { uuid: "uid-drifted", email: "drifted@example.com", role: "user" },
      { uuid: "uid-orphan-record", email: "record@example.com", role: "user" },
    ]);
    const auth = getAuth();
    const before = await db.select().from(users);

    await collectRoleDrift({ db, auth });

    expect(await db.select().from(users)).toEqual(before);
    expect(auth.setCustomUserClaims).not.toHaveBeenCalled();
    expect(auth.createUser).not.toHaveBeenCalled();
    expect(auth.deleteUser).not.toHaveBeenCalled();
    expect(auth.revokeRefreshTokens).not.toHaveBeenCalled();
  });

  it("prints the three sections with each mismatch", () => {
    const text = formatRoleDriftReport({
      roleMismatches: [
        {
          uid: "uid-1",
          email: "one@example.com",
          mirror: "user",
          claimRole: "admin",
        },
        {
          uid: "uid-2",
          email: "two@example.com",
          mirror: null,
          claimRole: "user",
        },
      ],
      authWithoutRecord: [{ uid: "uid-3", email: "three@example.com" }],
      recordsWithoutAuth: [
        { uuid: "uuid-4", email: "four@example.com" },
        { uuid: null, email: "five@example.com" },
      ],
    });

    expect(text).toBe(
      [
        "Role mirror differs from Role claim (2)",
        "  uid-1  one@example.com  mirror: user, claim: admin",
        "  uid-2  two@example.com  mirror: (none), claim: user",
        "",
        "Auth accounts with no User record (1)",
        "  uid-3  three@example.com",
        "",
        "User records with no Auth account (2)",
        "  uuid-4  four@example.com",
        "  (none)  five@example.com",
        "",
      ].join("\n"),
    );
  });

  it("prints 'None' under an empty section", () => {
    const text = formatRoleDriftReport({
      roleMismatches: [],
      authWithoutRecord: [],
      recordsWithoutAuth: [],
    });

    expect(text).toBe(
      [
        "Role mirror differs from Role claim (0)",
        "  None",
        "",
        "Auth accounts with no User record (0)",
        "  None",
        "",
        "User records with no Auth account (0)",
        "  None",
        "",
      ].join("\n"),
    );
  });

  it("renders control characters in record fields visibly so they cannot forge lines or recolor the terminal", () => {
    const text = formatRoleDriftReport({
      roleMismatches: [
        {
          uid: "uid-1\nforged line",
          email: "a\x1b[31m@example.com",
          mirror: "ad\rmin\x85",
          claimRole: "user",
        },
      ],
      authWithoutRecord: [{ uid: "uid-2", email: "山田太郎@example.com" }],
      recordsWithoutAuth: [{ uuid: "uuid-\x07", email: "tab\there" }],
    });

    expect(text).toBe(
      [
        "Role mirror differs from Role claim (1)",
        "  uid-1\\nforged line  a\\u001b[31m@example.com  mirror: ad\\rmin\\u0085, claim: user",
        "",
        "Auth accounts with no User record (1)",
        "  uid-2  山田太郎@example.com",
        "",
        "User records with no Auth account (1)",
        "  uuid-\\u0007  tab\\there",
        "",
      ].join("\n"),
    );
  });
});
