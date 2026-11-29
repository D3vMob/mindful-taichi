// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";

import { syncIdTokenCookie } from "./idTokenCookie";

afterEach(() => {
  syncIdTokenCookie(null);
});

describe("syncIdTokenCookie", () => {
  it("stores the ID token in the session cookie", () => {
    syncIdTokenCookie("abc.def");

    expect(document.cookie).toContain("__session=abc.def");
  });

  it("clears the session cookie when the token is null", () => {
    syncIdTokenCookie("abc.def");

    syncIdTokenCookie(null);

    expect(document.cookie).not.toContain("__session");
  });
});
