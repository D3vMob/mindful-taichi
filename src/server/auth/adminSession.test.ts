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
  it("redirects to /login with the requested path when the request has no session cookie", async () => {
    cookieJar.clear();

    await expect(requireAdmin("/nav/admin/42/user/7")).rejects.toThrow(
      "REDIRECT:/login?next=%2Fnav%2Fadmin%2F42%2Fuser%2F7",
    );
  });

  it("redirects to /login with the requested path when the token has been revoked", async () => {
    seedIdToken("revoked", { uid: "u1", role: "admin" });
    revokeIdToken("revoked");
    withCookie("revoked");

    await expect(requireAdmin("/nav/admin/42/user/7")).rejects.toThrow(
      "REDIRECT:/login?next=%2Fnav%2Fadmin%2F42%2Fuser%2F7",
    );
  });

  it("redirects to /unauthorized when the token belongs to a Participant", async () => {
    seedIdToken("participant", { uid: "u2" });
    withCookie("participant");

    await expect(requireAdmin("/nav/admin")).rejects.toThrow(
      "REDIRECT:/unauthorized",
    );
  });

  it("returns the uid when the token belongs to an Admin", async () => {
    seedIdToken("admin", { uid: "u3", role: "admin" });
    withCookie("admin");

    await expect(requireAdmin("/nav/admin")).resolves.toEqual({ uid: "u3" });
  });
});
