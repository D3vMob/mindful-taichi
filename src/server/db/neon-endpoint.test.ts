import { describe, expect, it } from "vitest";

import { localNeonFetchEndpoint } from "./neon-endpoint";

describe("localNeonFetchEndpoint", () => {
  it("uses the configured proxy port for a local host", () => {
    expect(
      localNeonFetchEndpoint("postgres://u:p@db.localtest.me:5432/app", 4445),
    ).toBe("http://db.localtest.me:4445/sql");
  });

  it("falls back to port 4444 for a local host without a configured port", () => {
    expect(localNeonFetchEndpoint("postgres://u:p@localhost:5432/app")).toBe(
      "http://localhost:4444/sql",
    );
  });

  it("gives production hosts no override", () => {
    expect(
      localNeonFetchEndpoint(
        "postgres://u:p@ep-x.us-east-2.aws.neon.tech/app",
        4445,
      ),
    ).toBeUndefined();
  });
});
