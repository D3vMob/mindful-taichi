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
    seedIdToken("p1-token", { uid: "p1", role: "user" });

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
});
