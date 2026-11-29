import { inspect } from "node:util";
import { describe, expect, it, vi } from "vitest";

import { getAuth, seedFirebaseUser, seedIdToken } from "../firebase-admin-mock";
import { postAs } from "../api-request";
import { getUserById } from "~/server/usersQueries";
import handler from "~/pages/api/createUserFirebase";

vi.mock("firebase-admin/app", () => import("../firebase-admin-mock"));
vi.mock("firebase-admin/auth", () => import("../firebase-admin-mock"));

const post = postAs(handler);

describe("POST /api/createUserFirebase", () => {
  it("answers 403 to a Participant and creates no Auth account", async () => {
    seedIdToken("p1-token", { uid: "p1", role: "user" });

    const result = await post("p1-token", {
      email: "new@example.com",
      role: "user",
    });

    const listed = await getAuth().listUsers();
    expect(result.status).toBe(403);
    expect(listed.users).toHaveLength(0);
  });

  it("lets an Admin create an Admin with its Auth account, role claim and User record", async () => {
    seedIdToken("a1-token", { uid: "a1", role: "admin" });

    const result = await post("a1-token", {
      email: "boss@example.com",
      name: "Ada",
      surname: "Lovelace",
      section: "qigong/taichi",
      role: "admin",
    });

    const uid = (result.body as { user: { uid: string } }).user.uid;
    const account = await getAuth().getUser(uid);
    const record = await getUserById(uid);
    expect({
      status: result.status,
      keys: Object.keys((result.body as { user: object }).user).sort(),
      email: account.email,
      claims: account.customClaims,
      record: {
        uuid: record?.uuid,
        email: record?.email,
        name: record?.name,
        surname: record?.surname,
        section: record?.section,
        role: record?.role,
      },
    }).toEqual({
      status: 200,
      keys: ["reset", "uid", "verify"],
      email: "boss@example.com",
      claims: { role: "admin" },
      record: {
        uuid: uid,
        email: "boss@example.com",
        name: "Ada",
        surname: "Lovelace",
        section: "qigong/taichi",
        role: "admin",
      },
    });
  });

  it("deletes the Auth account and reports a fixed message when the User record cannot be stored", async () => {
    seedIdToken("a2-token", { uid: "a2", role: "admin" });
    const errorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const tooLongEmail = `${"a".repeat(250)}@example.com`;

    const result = await post("a2-token", {
      email: tooLongEmail,
      role: "user",
    });

    const listed = await getAuth().listUsers();
    const logged = inspect(errorSpy.mock.calls, { depth: 6 });
    errorSpy.mockRestore();
    expect({
      status: result.status,
      error: (result.body as { error: string }).error,
      accounts: listed.users,
      leaked: /params:|Failed query|aaaaaaaaaa/.test(logged),
    }).toEqual({
      status: 500,
      error: "Failed to create user",
      accounts: [],
      leaked: false,
    });
  });

  it("deletes the Auth account and reports a fixed message when the password-reset link cannot be generated", async () => {
    seedIdToken("a5-token", { uid: "a5", role: "admin" });
    getAuth().generatePasswordResetLink.mockRejectedValueOnce(
      new Error("reset link quota exceeded"),
    );

    const result = await post("a5-token", {
      email: "linkfail@example.com",
      role: "user",
    });

    const listed = await getAuth().listUsers();
    expect({
      status: result.status,
      error: (result.body as { error: string }).error,
      accounts: listed.users,
    }).toEqual({
      status: 500,
      error: "Failed to create user",
      accounts: [],
    });
  });

  it("still reports a fixed message and logs the orphaned Auth account when it cannot be deleted after the User record fails", async () => {
    seedIdToken("a6-token", { uid: "a6", role: "admin" });
    const errorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    getAuth().deleteUser.mockRejectedValueOnce(
      new Error("delete backend down"),
    );

    const result = await post("a6-token", {
      email: `${"a".repeat(250)}@example.com`,
      role: "user",
    });

    const orphan = (await getAuth().listUsers()).users[0];
    const logged = errorSpy.mock.calls.flat().map(String).join("\n");
    errorSpy.mockRestore();
    expect({
      status: result.status,
      error: (result.body as { error: string }).error,
      logged,
    }).toEqual({
      status: 500,
      error: "Failed to create user",
      logged: expect.stringMatching(
        new RegExp(`Orphaned Auth account.*${orphan?.uid}`),
      ) as string,
    });
  });

  it("still reports a fixed message and logs the orphaned Auth account when it cannot be deleted", async () => {
    seedIdToken("a7-token", { uid: "a7", role: "admin" });
    const errorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    getAuth().generatePasswordResetLink.mockRejectedValueOnce(
      new Error("reset link quota exceeded"),
    );
    getAuth().deleteUser.mockRejectedValueOnce(
      new Error("delete backend down"),
    );

    const result = await post("a7-token", {
      email: "orphan@example.com",
      role: "user",
    });

    const orphan = (await getAuth().listUsers()).users[0];
    const logged = errorSpy.mock.calls.flat().map(String).join("\n");
    errorSpy.mockRestore();
    expect({
      status: result.status,
      error: (result.body as { error: string }).error,
      logged,
    }).toEqual({
      status: 500,
      error: "Failed to create user",
      logged: expect.stringMatching(
        new RegExp(`Orphaned Auth account.*${orphan?.uid}`),
      ) as string,
    });
  });

  it("answers 409 with Firebase's message when the email already has an Auth account, leaving it untouched", async () => {
    seedIdToken("a3-token", { uid: "a3", role: "admin" });
    seedFirebaseUser({ uid: "existing", email: "taken@example.com" });

    const result = await post("a3-token", {
      email: "taken@example.com",
      role: "user",
    });

    const survivor = await getAuth().getUser("existing");
    const record = await getUserById("existing");
    expect({
      status: result.status,
      error: (result.body as { error: string }).error,
      survivorEmail: survivor.email,
      record: record ?? null,
    }).toEqual({
      status: 409,
      error: expect.stringMatching(/already in use/i) as string,
      survivorEmail: "taken@example.com",
      record: null,
    });
  });

  it("gives every Auth account its own temporary password", async () => {
    seedIdToken("a4-token", { uid: "a4", role: "admin" });

    const first = await post("a4-token", {
      email: "one@example.com",
      role: "user",
    });
    const second = await post("a4-token", {
      email: "two@example.com",
      role: "user",
    });

    const firstUid = (first.body as { user: { uid: string } }).user.uid;
    const secondUid = (second.body as { user: { uid: string } }).user.uid;
    const firstPassword = (await getAuth().getUser(firstUid)).password;
    const secondPassword = (await getAuth().getUser(secondUid)).password;
    expect(firstPassword).toEqual(expect.any(String));
    expect(secondPassword).toEqual(expect.any(String));
    expect(firstPassword).not.toBe("");
    expect(firstPassword).not.toBe(secondPassword);
  });
});
