import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fakeAuth = vi.hoisted(() => ({
  currentUser: null as { getIdToken: () => Promise<string> } | null,
}));

vi.mock("~/lib/firebase/firebase", () => ({ auth: fakeAuth }));

import { ApiError, authFetch } from "~/lib/authFetch";

describe("authFetch", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fakeAuth.currentUser = { getIdToken: async () => "id-token-1" };
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends the signed-in user's ID token and the caller's headers to the given URL", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));

    await authFetch("/api/thing", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/thing");
    expect(Object.fromEntries(new Headers(init.headers))).toEqual({
      authorization: "Bearer id-token-1",
      "content-type": "application/json",
    });
  });

  it("rejects with an ApiError carrying the status and the server's error message on a non-ok response", async () => {
    fetchMock.mockImplementation(
      async () =>
        new Response(JSON.stringify({ error: "Forbidden" }), { status: 403 }),
    );

    await expect(authFetch("/api/thing")).rejects.toMatchObject({
      name: "ApiError",
      status: 403,
      message: "Forbidden",
    });
    await expect(authFetch("/api/thing")).rejects.toSatisfy(
      (error) =>
        error instanceof ApiError &&
        error.status === 403 &&
        error.message === "Forbidden",
    );
  });

  it("rejects with a 401 ApiError without calling fetch when nobody is signed in", async () => {
    fakeAuth.currentUser = null;

    await expect(authFetch("/api/thing")).rejects.toMatchObject({
      status: 401,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("falls back to a generic message when the error body is not JSON", async () => {
    fetchMock.mockResolvedValue(
      new Response("<html>boom</html>", { status: 500 }),
    );

    await expect(authFetch("/api/thing")).rejects.toMatchObject({
      status: 500,
      message: "Request failed with status 500",
    });
  });
});
