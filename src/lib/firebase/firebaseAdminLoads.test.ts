import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

describe("firebase-admin", () => {
  it("auth loads on a Node runtime that cannot require() ES modules", () => {
    const result = spawnSync(
      process.execPath,
      [
        "--no-experimental-require-module",
        "-e",
        "require('firebase-admin/auth')",
      ],
      { cwd: process.cwd(), encoding: "utf8" },
    );

    expect({ status: result.status, stderr: result.stderr.slice(0, 300) }).toEqual({
      status: 0,
      stderr: "",
    });
  });
});
