import { describe, expect, it, vi } from "vitest";
import type { NextApiRequest, NextApiResponse } from "next";

import admin, {
  seedFirebaseUser,
  seedIdToken,
} from "../../../test/firebase-admin-mock";
import { getUserById } from "~/server/usersQueries";
import handler from "./createUserFirebase";

vi.mock("firebase-admin", () => import("../../../test/firebase-admin-mock"));

async function post(token: string, body: unknown) {
  const result: { status?: number; body?: unknown } = {};
  const res = {
    status(code: number) {
      result.status = code;
      return res;
    },
    json(payload: unknown) {
      result.body = payload;
      return res;
    },
  } as unknown as NextApiResponse;
  const req = {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body,
  } as unknown as NextApiRequest;
  await handler(req, res);
  return result;
}

describe("POST /api/createUserFirebase", () => {
  it("answers 403 to a Participant and creates no Auth account", async () => {
    seedIdToken("p1-token", { uid: "p1", role: "user" });

    const result = await post("p1-token", {
      email: "new@example.com",
      role: "user",
    });

    const listed = await admin.auth().listUsers();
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
    const account = await admin.auth().getUser(uid);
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

  it("deletes the Auth account and reports the cause when the User record cannot be stored", async () => {
    seedIdToken("a2-token", { uid: "a2", role: "admin" });
    const tooLongEmail = `${"a".repeat(250)}@example.com`;

    const result = await post("a2-token", {
      email: tooLongEmail,
      role: "user",
    });

    const listed = await admin.auth().listUsers();
    expect({
      status: result.status,
      error: (result.body as { error: string }).error,
      accounts: listed.users,
    }).toEqual({
      status: 500,
      error: expect.stringMatching(/^Failed to create user: .*value too long/i),
      accounts: [],
    });
  });

  it("answers 409 with Firebase's message when the email already has an Auth account, leaving it untouched", async () => {
    seedIdToken("a3-token", { uid: "a3", role: "admin" });
    seedFirebaseUser({ uid: "existing", email: "taken@example.com" });

    const result = await post("a3-token", {
      email: "taken@example.com",
      role: "user",
    });

    const survivor = await admin.auth().getUser("existing");
    const record = await getUserById("existing");
    expect({
      status: result.status,
      error: (result.body as { error: string }).error,
      survivorEmail: survivor.email,
      record: record ?? null,
    }).toEqual({
      status: 409,
      error: expect.stringMatching(/already in use/i),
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
    const firstPassword = (await admin.auth().getUser(firstUid)).password;
    const secondPassword = (await admin.auth().getUser(secondUid)).password;
    expect(firstPassword).toEqual(expect.any(String));
    expect(secondPassword).toEqual(expect.any(String));
    expect(firstPassword).not.toBe("");
    expect(firstPassword).not.toBe(secondPassword);
  });
});
