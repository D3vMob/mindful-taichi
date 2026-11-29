import { describe, expect, it, vi } from "vitest";

import { revokeIdToken, seedIdToken } from "../../../test/firebase-admin-mock";
import { ID_TOKEN_COOKIE } from "~/lib/idTokenCookie";
import { requireAdmin } from "./adminSession";

vi.mock(
  "firebase-admin/app",
  () => import("../../../test/firebase-admin-mock"),
);
vi.mock(
  "firebase-admin/auth",
  () => import("../../../test/firebase-admin-mock"),
);

const cookieJar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: () =>
    Promise.resolve({
      get: (name: string) => {
        const value = cookieJar.get(name);
        return value === undefined ? undefined : { name, value };
      },
    }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));

function withCookie(token: string) {
  cookieJar.clear();
  cookieJar.set(ID_TOKEN_COOKIE, token);
}

describe("requireAdmin", () => {
  it("redirects to /login when the request has no session cookie", async () => {
    cookieJar.clear();

    await expect(requireAdmin()).rejects.toThrow("REDIRECT:/login");
  });

  it("redirects to /login when the token has been revoked", async () => {
    seedIdToken("revoked", { uid: "u1", role: "admin" });
    revokeIdToken("revoked");
    withCookie("revoked");

    await expect(requireAdmin()).rejects.toThrow("REDIRECT:/login");
  });

  it("redirects to /unauthorized when the token belongs to a Participant", async () => {
    seedIdToken("participant", { uid: "u2" });
    withCookie("participant");

    await expect(requireAdmin()).rejects.toThrow("REDIRECT:/unauthorized");
  });

  it("returns the uid when the token belongs to an Admin", async () => {
    seedIdToken("admin", { uid: "u3", role: "admin" });
    withCookie("admin");

    await expect(requireAdmin()).resolves.toEqual({ uid: "u3" });
  });
});
