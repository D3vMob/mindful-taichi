import { describe, expect, it } from "vitest";

import { errorReason } from "./error-reason";

describe("errorReason", () => {
  it("returns the database's message, not the wrapping query error's SQL and params", () => {
    const dbError = new Error("value too long for type character varying(256)");
    const wrapped = new Error(
      'Failed query: insert into "mindful-taichi_users" ("email") values ($1)\nparams: someone@example.com',
      { cause: dbError },
    );

    const reason = errorReason(wrapped);

    expect(reason).toBe("value too long for type character varying(256)");
    expect(reason).not.toMatch(/Failed query|insert into|someone@example\.com/);
  });

  it("returns an unwrapped error's own message", () => {
    expect(errorReason(new Error("reset link quota exceeded"))).toBe(
      "reset link quota exceeded",
    );
  });

  it("stringifies a thrown value that is not an Error", () => {
    expect(errorReason("boom")).toBe("boom");
  });
});
