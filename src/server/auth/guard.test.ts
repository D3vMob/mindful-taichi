import { describe, expect, it, vi } from "vitest";
import type { NextApiRequest, NextApiResponse } from "next";

import { revokeIdToken, seedIdToken } from "../../../test/firebase-admin-mock";
import { withAuth } from "./guard";

vi.mock(
  "firebase-admin/app",
  () => import("../../../test/firebase-admin-mock"),
);
vi.mock(
  "firebase-admin/auth",
  () => import("../../../test/firebase-admin-mock"),
);

async function call(
  wrapped: ReturnType<typeof withAuth>,
  authorization?: string,
) {
  const result: { status?: number; body?: unknown } = {};
  const res = {
    status(code: number) {
      result.status = code;
      return res;
    },
    json(body: unknown) {
      result.body = body;
      return res;
    },
  } as unknown as NextApiResponse;
  const req = {
    method: "GET",
    headers: authorization ? { authorization } : {},
  } as unknown as NextApiRequest;
  await wrapped(req, res);
  return result;
}

describe("withAuth", () => {
  it("answers 401 when the request has no Authorization header", async () => {
    const handler = vi.fn();

    const result = await call(withAuth(handler, { role: "any" }));

    expect(result.status).toBe(401);
    expect(result.body).toEqual({ error: expect.any(String) as string });
    expect(handler).not.toHaveBeenCalled();
  });

  it("answers 401 when the bearer token does not verify", async () => {
    const handler = vi.fn();

    const result = await call(
      withAuth(handler, { role: "any" }),
      "Bearer unknown-token",
    );

    expect(result.status).toBe(401);
    expect(result.body).toEqual({ error: expect.any(String) as string });
    expect(handler).not.toHaveBeenCalled();
  });

  it("answers 401 when the bearer token has been revoked", async () => {
    seedIdToken("a2-token", { uid: "a2", role: "admin" });
    revokeIdToken("a2-token");
    const handler = vi.fn();

    const result = await call(
      withAuth(handler, { role: "admin" }),
      "Bearer a2-token",
    );

    expect(result.status).toBe(401);
    expect(handler).not.toHaveBeenCalled();
  });

  it("answers 403 on an admin route for a caller without the admin role", async () => {
    seedIdToken("p1-token", { uid: "p1", role: "user" });
    const handler = vi.fn();

    const result = await call(
      withAuth(handler, { role: "admin" }),
      "Bearer p1-token",
    );

    expect(result.status).toBe(403);
    expect(result.body).toEqual({ error: expect.any(String) as string });
    expect(handler).not.toHaveBeenCalled();
  });

  it("lets an Admin reach an admin route with the caller identity", async () => {
    seedIdToken("a1-token", { uid: "a1", role: "admin" });
    const handler = vi.fn();

    await call(withAuth(handler, { role: "admin" }), "Bearer a1-token");

    expect(handler).toHaveBeenCalledWith(expect.anything(), expect.anything(), {
      uid: "a1",
      role: "admin",
    });
  });

  it.each([
    ["no role claim", { uid: "p2" }],
    ["a legacy guest role claim", { uid: "p2", role: "guest" }],
  ])("treats a token with %s as a Participant", async (_name, claims) => {
    seedIdToken("p2-token", claims);
    const handler = vi.fn();

    await call(withAuth(handler, { role: "any" }), "Bearer p2-token");

    expect(handler).toHaveBeenCalledWith(expect.anything(), expect.anything(), {
      uid: "p2",
      role: "user",
    });
  });
});
