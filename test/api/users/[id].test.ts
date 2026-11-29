import { type NextApiRequest, type NextApiResponse } from "next";
import { describe, expect, it, vi } from "vitest";

import {
  getAuth,
  seedFirebaseUser,
  seedIdToken,
} from "../../firebase-admin-mock";
import { createUser, getUserById } from "~/server/usersQueries";

import handler from "~/pages/api/users/[id]";

vi.mock("firebase-admin/app", () => import("../../firebase-admin-mock"));
vi.mock("firebase-admin/auth", () => import("../../firebase-admin-mock"));

type Reply = {
  status: number;
  body: unknown;
  headers: Record<string, unknown>;
};

async function call(
  method: string,
  id: string,
  token?: string,
  body?: Record<string, unknown>,
): Promise<Reply> {
  const reply: Reply = { status: 200, body: undefined, headers: {} };
  const res = {
    setHeader(name: string, value: unknown) {
      reply.headers[name] = value;
      return res;
    },
    status(code: number) {
      reply.status = code;
      return res;
    },
    json(payload: unknown) {
      reply.body = payload;
      return res;
    },
    end(payload?: unknown) {
      reply.body = payload;
      return res;
    },
  };
  await handler(
    {
      method,
      query: { id },
      body,
      headers: token ? { authorization: `Bearer ${token}` } : {},
    } as unknown as NextApiRequest,
    res as unknown as NextApiResponse,
  );
  return reply;
}

const seedUser = (uuid: string) =>
  createUser({
    name: "Name",
    surname: "Tester",
    role: "student",
    uuid,
    active: true,
    fav: [],
    email: `${uuid}@example.com`,
    section: "qigong/tai/taichi",
    createdAt: new Date("2024-01-01T00:00:00Z"),
    updatedAt: null,
  });

describe("users/[id] api route", () => {
  it("answers 401 to a request without an Authorization header", async () => {
    await seedUser("p1");

    const reply = await call("GET", "p1");

    expect(reply.status).toBe(401);
  });

  it("lets a Participant read their own User record", async () => {
    await seedUser("p1");
    seedIdToken("p1-token", { uid: "p1", role: "user" });

    const reply = await call("GET", "p1", "p1-token");

    expect({
      status: reply.status,
      email: (reply.body as { user: { email: string } }).user.email,
    }).toEqual({ status: 200, email: "p1@example.com" });
  });

  it("lets a Participant change their own fav, name and surname and leaves email, Channel access and Role as they were", async () => {
    await seedUser("p1");
    seedIdToken("p1-token", { uid: "p1", role: "user" });
    const before = await getUserById("p1");

    const reply = await call("PUT", "p1", "p1-token", {
      fav: ["v1"],
      name: "New",
      surname: "Name",
    });

    const after = await getUserById("p1");
    expect({
      status: reply.status,
      fav: after?.fav,
      name: after?.name,
      surname: after?.surname,
      email: after?.email,
      section: after?.section,
      role: after?.role,
    }).toEqual({
      status: 200,
      fav: ["v1"],
      name: "New",
      surname: "Name",
      email: before?.email,
      section: before?.section,
      role: before?.role,
    });
  });

  it.each([
    ["role", "admin"],
    ["section", "other/section"],
    ["email", "new@example.com"],
  ])(
    "answers 403 to a Participant sending %s on their own User record and saves nothing",
    async (key, value) => {
      await seedUser("p1");
      seedIdToken("p1-token", { uid: "p1", role: "user" });
      const before = await getUserById("p1");

      const reply = await call("PUT", "p1", "p1-token", {
        name: "Changed",
        [key]: value,
      });

      const after = await getUserById("p1");
      expect({
        status: reply.status,
        hasError: typeof (reply.body as { error?: unknown }).error,
        record: after,
      }).toEqual({ status: 403, hasError: "string", record: before });
    },
  );

  it("deletes the Participant's own User record and Auth account from the path id and leaves the User named in the body untouched", async () => {
    await seedUser("p1");
    await seedUser("other");
    seedFirebaseUser({ uid: "p1" });
    seedFirebaseUser({ uid: "other" });
    seedIdToken("p1-token", { uid: "p1", role: "user" });

    const reply = await call("DELETE", "p1", "p1-token", { uuid: "other" });

    const ownRecord = await getUserById("p1");
    const otherRecord = await getUserById("other");
    const ownAuthGone = await getAuth()
      .getUser("p1")
      .then(() => false)
      .catch(() => true);
    const otherAuth = await getAuth().getUser("other");
    expect({
      status: reply.status,
      ownRecord,
      ownAuthGone,
      otherRecordUuid: otherRecord?.uuid,
      otherAuthUid: otherAuth.uid,
    }).toEqual({
      status: 200,
      ownRecord: undefined,
      ownAuthGone: true,
      otherRecordUuid: "other",
      otherAuthUid: "other",
    });
  });

  it.each(["GET", "PUT", "DELETE"])(
    "answers 403 to a Participant calling %s on another User's record and leaves it and its Auth account in place",
    async (method) => {
      await seedUser("p1");
      await seedUser("other");
      seedFirebaseUser({ uid: "other" });
      seedIdToken("p1-token", { uid: "p1", role: "user" });
      const before = await getUserById("other");

      const reply = await call(method, "other", "p1-token", {
        uuid: "other",
        name: "Changed",
      });

      const after = await getUserById("other");
      const authAccount = await getAuth().getUser("other");
      expect({
        status: reply.status,
        record: after,
        authUid: authAccount.uid,
      }).toEqual({ status: 403, record: before, authUid: "other" });
    },
  );
  it("lets an Admin promote a Participant to Admin: the User record, Auth account claim and token validity all change", async () => {
    await seedUser("a1");
    await seedUser("p1");
    seedFirebaseUser({ uid: "a1", customClaims: { role: "admin" } });
    seedFirebaseUser({ uid: "p1" });
    seedIdToken("a1-token", { uid: "a1", role: "admin" });

    const reply = await call("PUT", "p1", "a1-token", { role: "admin" });

    const record = await getUserById("p1");
    const auth = await getAuth().getUser("p1");
    expect({
      status: reply.status,
      role: record?.role,
      claims: auth.customClaims,
      revoked: auth.tokensValidAfterTime !== undefined,
    }).toEqual({
      status: 200,
      role: "admin",
      claims: { role: "admin" },
      revoked: true,
    });
  });
  it("lets an Admin demote another Admin to Participant while two Admins exist: the User record, Auth account claim and token validity all change", async () => {
    await seedUser("a1");
    await seedUser("a2");
    seedFirebaseUser({ uid: "a1", customClaims: { role: "admin" } });
    seedFirebaseUser({ uid: "a2", customClaims: { role: "admin" } });
    seedIdToken("a1-token", { uid: "a1", role: "admin" });

    const reply = await call("PUT", "a2", "a1-token", { role: "user" });

    const record = await getUserById("a2");
    const auth = await getAuth().getUser("a2");
    expect({
      status: reply.status,
      role: record?.role,
      claims: auth.customClaims,
      revoked: auth.tokensValidAfterTime !== undefined,
    }).toEqual({
      status: 200,
      role: "user",
      claims: { role: "user" },
      revoked: true,
    });
  });
  it("answers 409 when the last Admin demotes themselves and leaves their User record, Auth account claim and tokens as they were", async () => {
    await seedUser("a1");
    seedFirebaseUser({ uid: "a1", customClaims: { role: "admin" } });
    seedIdToken("a1-token", { uid: "a1", role: "admin" });
    const before = await getUserById("a1");

    const reply = await call("PUT", "a1", "a1-token", {
      role: "user",
      name: "Changed",
    });

    const after = await getUserById("a1");
    const auth = await getAuth().getUser("a1");
    expect({
      status: reply.status,
      error: (reply.body as { error: string }).error,
      record: after,
      claims: auth.customClaims,
      revoked: auth.tokensValidAfterTime !== undefined,
    }).toEqual({
      status: 409,
      error: expect.stringContaining("no Admin") as string,
      record: before,
      claims: { role: "admin" },
      revoked: false,
    });
  });
  it("answers 409 when the last Admin deletes themselves and keeps their User record and Auth account", async () => {
    await seedUser("a1");
    seedFirebaseUser({ uid: "a1", customClaims: { role: "admin" } });
    seedIdToken("a1-token", { uid: "a1", role: "admin" });

    const reply = await call("DELETE", "a1", "a1-token");

    const record = await getUserById("a1");
    const auth = await getAuth().getUser("a1");
    expect({
      status: reply.status,
      recordUuid: record?.uuid,
      authUid: auth.uid,
    }).toEqual({ status: 409, recordUuid: "a1", authUid: "a1" });
  });

  it("lets an Admin delete another Admin while two Admins exist", async () => {
    await seedUser("a1");
    await seedUser("a2");
    seedFirebaseUser({ uid: "a1", customClaims: { role: "admin" } });
    seedFirebaseUser({ uid: "a2", customClaims: { role: "admin" } });
    seedIdToken("a1-token", { uid: "a1", role: "admin" });

    const reply = await call("DELETE", "a2", "a1-token");

    const record = await getUserById("a2");
    const authGone = await getAuth()
      .getUser("a2")
      .then(() => false)
      .catch(() => true);
    expect({ status: reply.status, record, authGone }).toEqual({
      status: 200,
      record: undefined,
      authGone: true,
    });
  });
  it("lets an Admin delete an orphan User record that has no Auth account", async () => {
    await seedUser("a1");
    await seedUser("orphan");
    seedFirebaseUser({ uid: "a1", customClaims: { role: "admin" } });
    seedIdToken("a1-token", { uid: "a1", role: "admin" });

    const reply = await call("DELETE", "orphan", "a1-token");

    const record = await getUserById("orphan");
    expect({ status: reply.status, record }).toEqual({
      status: 200,
      record: undefined,
    });
  });

  it("lets an Admin save edits to an orphan User record that has no Auth account", async () => {
    await seedUser("a1");
    await seedUser("orphan");
    seedFirebaseUser({ uid: "a1", customClaims: { role: "admin" } });
    seedIdToken("a1-token", { uid: "a1", role: "admin" });

    const reply = await call("PUT", "orphan", "a1-token", {
      role: "user",
      name: "Renamed",
    });

    const record = await getUserById("orphan");
    expect({ status: reply.status, name: record?.name }).toEqual({
      status: 200,
      name: "Renamed",
    });
  });

  it("answers 400 when an Admin sends an unknown Role and changes nothing", async () => {
    await seedUser("a1");
    await seedUser("p1");
    seedFirebaseUser({ uid: "a1", customClaims: { role: "admin" } });
    seedFirebaseUser({ uid: "p1" });
    seedIdToken("a1-token", { uid: "a1", role: "admin" });
    const before = await getUserById("p1");

    const reply = await call("PUT", "p1", "a1-token", {
      role: "guest",
      name: "Changed",
    });

    const after = await getUserById("p1");
    const auth = await getAuth().getUser("p1");
    expect({
      status: reply.status,
      hasError: typeof (reply.body as { error?: unknown }).error,
      record: after,
      claims: auth.customClaims,
      revoked: auth.tokensValidAfterTime !== undefined,
    }).toEqual({
      status: 400,
      hasError: "string",
      record: before,
      claims: undefined,
      revoked: false,
    });
  });

  it("saves the other fields and revokes nothing when an Admin sends the Role a User already has", async () => {
    await seedUser("a1");
    await seedUser("p1");
    seedFirebaseUser({ uid: "a1", customClaims: { role: "admin" } });
    seedFirebaseUser({ uid: "p1" });
    seedIdToken("a1-token", { uid: "a1", role: "admin" });

    const reply = await call("PUT", "p1", "a1-token", {
      role: "user",
      name: "Renamed",
    });

    const record = await getUserById("p1");
    const auth = await getAuth().getUser("p1");
    expect({
      status: reply.status,
      name: record?.name,
      claims: auth.customClaims,
      revoked: auth.tokensValidAfterTime !== undefined,
    }).toEqual({
      status: 200,
      name: "Renamed",
      claims: undefined,
      revoked: false,
    });
  });

  it("answers 409 when an Admin changes a User's email to one another User already has", async () => {
    await seedUser("p1");
    await seedUser("other");
    seedFirebaseUser({ uid: "a1" });
    seedIdToken("a-token", { uid: "a1", role: "admin" });
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const reply = await call("PUT", "p1", "a-token", {
      email: "other@example.com",
    });

    logged.mockRestore();
    expect({
      reply: { status: reply.status, body: reply.body },
      email: (await getUserById("p1"))?.email,
    }).toEqual({
      reply: {
        status: 409,
        body: { error: "A User with this email or account already exists" },
      },
      email: "p1@example.com",
    });
  });
});
