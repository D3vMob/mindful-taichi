import { describe, expect, it } from "vitest";

import { resolveTestStack } from "./test-database";

describe("resolveTestStack", () => {
  it("uses default stack settings when no env vars are set", () => {
    expect(resolveTestStack({})).toEqual({
      projectName: "mindful-taichi-test",
      postgresPort: 54329,
      proxyPort: 4445,
      directUrl: "postgres://postgres:postgres@127.0.0.1:54329/mindful-taichi",
      appUrl:
        "postgres://postgres:postgres@db.localtest.me:54329/mindful-taichi",
    });
  });

  it("uses stack settings from env vars when set", () => {
    expect(
      resolveTestStack({
        TEST_STACK_NAME: "other-stack",
        TEST_POSTGRES_PORT: "55000",
        TEST_NEON_PROXY_PORT: "5555",
      }),
    ).toEqual({
      projectName: "other-stack",
      postgresPort: 55000,
      proxyPort: 5555,
      directUrl: "postgres://postgres:postgres@127.0.0.1:55000/mindful-taichi",
      appUrl:
        "postgres://postgres:postgres@db.localtest.me:55000/mindful-taichi",
    });
  });

  it("throws naming the variable when a port is not numeric", () => {
    expect(() => resolveTestStack({ TEST_POSTGRES_PORT: "abc" })).toThrow(
      /TEST_POSTGRES_PORT/,
    );
  });
});
