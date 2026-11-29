import { inspect } from "node:util";
import { describe, expect, it, vi } from "vitest";

import { seedIdToken } from "../firebase-admin-mock";
import { postAs } from "../api-request";
import { getUserById } from "~/server/usersQueries";
import handler from "~/pages/api/users";

vi.mock("firebase-admin/app", () => import("../firebase-admin-mock"));
vi.mock("firebase-admin/auth", () => import("../firebase-admin-mock"));

const post = postAs(handler);

describe("POST /api/users", () => {
  it("lets a Participant create their own User record with the role forced to user", async () => {
    seedIdToken("p1-token", {
      uid: "p1",
      role: "user",
      email: "p1@example.com",
    });

    const result = await post("p1-token", {
      uuid: "p1",
      email: "p1@example.com",
      name: "Pat",
      role: "admin",
    });

    const stored = await getUserById("p1");
    expect(result.status).toBe(200);
    expect({ role: stored?.role, email: stored?.email }).toEqual({
      role: "user",
      email: "p1@example.com",
    });
  });

  it("rejects a Participant creating a User record for someone else with 403 and stores nothing", async () => {
    seedIdToken("p1-token", { uid: "p1", role: "user" });

    const result = await post("p1-token", {
      uuid: "someone-else",
      email: "x@example.com",
      role: "user",
    });

    const stored = await getUserById("someone-else");
    expect({ status: result.status, stored }).toEqual({
      status: 403,
      stored: undefined,
    });
  });

  it("answers a database failure with a fixed 500 message and keeps database text and query params out of the response and the logs", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    seedIdToken("admin-token", { uid: "admin1", role: "admin" });
    const offending = "role-longer-than-seven";

    const result = await post("admin-token", {
      uuid: "u-fail",
      email: "leak-me@example.com",
      role: offending,
    });

    const logs = inspect(logged.mock.calls, { depth: 6 });
    logged.mockRestore();
    expect(result).toEqual({
      status: 500,
      body: { error: "Failed to create user" },
    });
    expect(logs).not.toMatch(/leak-me@example\.com|params:|Failed query/);
  });

  it("stores a Participant's own record with the email from their verified token, ignoring the body's email", async () => {
    seedIdToken("p2-token", {
      uid: "p2",
      role: "user",
      email: "real@example.com",
    });

    const result = await post("p2-token", {
      uuid: "p2",
      email: "attacker@example.com",
      role: "user",
    });

    const stored = await getUserById("p2");
    expect({ status: result.status, email: stored?.email }).toEqual({
      status: 200,
      email: "real@example.com",
    });
  });

  it("rejects a Participant whose token has no email with 400 and stores nothing", async () => {
    seedIdToken("p3-token", { uid: "p3", role: "user" });

    const result = await post("p3-token", {
      uuid: "p3",
      email: "attacker@example.com",
      role: "user",
    });

    expect({
      result,
      stored: await getUserById("p3"),
    }).toEqual({
      result: {
        status: 400,
        body: { error: "Your account has no email address" },
      },
      stored: undefined,
    });
  });

  it("lets an Admin set the email from the body", async () => {
    seedIdToken("a-token", {
      uid: "a1",
      role: "admin",
      email: "admin@example.com",
    });

    const result = await post("a-token", {
      uuid: "someone",
      email: "chosen@example.com",
      role: "user",
    });

    const stored = await getUserById("someone");
    expect({ status: result.status, email: stored?.email }).toEqual({
      status: 200,
      email: "chosen@example.com",
    });
  });

  it.each([
    ["uuid", { uuid: "first", email: "other@example.com" }],
    ["email", { uuid: "second", email: "first@example.com" }],
  ])(
    "answers 409 and stores nothing when the %s already belongs to a User",
    async (_field, duplicate) => {
      seedIdToken("a-token", { uid: "a1", role: "admin" });
      await post("a-token", {
        uuid: "first",
        email: "first@example.com",
        role: "user",
      });
      const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);

      const result = await post("a-token", { ...duplicate, role: "user" });

      logged.mockRestore();
      const stored = await Promise.all(
        ["first", "second"].map((uuid) => getUserById(uuid)),
      );
      expect({ result, stored: stored.filter(Boolean).length }).toEqual({
        result: {
          status: 409,
          body: { error: "A User with this email or account already exists" },
        },
        stored: 1,
      });
    },
  );
});
