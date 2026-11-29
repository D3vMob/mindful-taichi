import { describe, expect, it } from "vitest";
import { safeNextPath } from "./safeNextPath";

describe("safeNextPath", () => {
  it.each(["/nav/admin", "/nav/admin/42/user/7?tab=x"])(
    "keeps the same-origin relative path %s",
    (path) => {
      expect(safeNextPath(path)).toBe(path);
    },
  );

  it.each([
    null,
    undefined,
    "",
    "nav/admin",
    "//evil.example",
    "/\\evil.example",
    "https://evil.example/nav/admin",
    "javascript:alert(1)",
    "\n/nav/admin",
    "\t/nav/admin",
    " /nav/admin",
    "\u0000/nav/admin",
  ])("falls back to / for %j", (value) => {
    expect(safeNextPath(value)).toBe("/");
  });
});
