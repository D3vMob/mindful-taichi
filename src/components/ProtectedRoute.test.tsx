// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type AuthStatus } from "~/types/auth";

const push = vi.fn();
const useAuth = vi.fn<() => AuthStatus>();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn() }),
}));
vi.mock("~/context/authContext", () => ({ useAuth: () => useAuth() }));

import { ProtectedRoute } from "./ProtectedRoute";

const signedIn: AuthStatus = {
  user: {
    uid: "u1",
    email: "admin@example.com",
    displayName: null,
    photoURL: null,
    role: "admin",
    permissions: [],
  },
  loading: false,
  error: null,
};
const signedOut: AuthStatus = { user: null, loading: false, error: null };

describe("ProtectedRoute", () => {
  beforeEach(() => {
    push.mockReset();
  });
  afterEach(() => {
    cleanup();
  });

  it("sends a signed-out visitor to the login page with their current path and query as next", () => {
    window.history.pushState({}, "", "/nav/favourites?tab=a&x=1");
    useAuth.mockReturnValue(signedOut);

    render(
      <ProtectedRoute>
        <p>secret</p>
      </ProtectedRoute>,
    );

    expect(push).toHaveBeenCalledWith(
      "/login?next=%2Fnav%2Ffavourites%3Ftab%3Da%26x%3D1",
    );
    expect(screen.queryByText("secret")).toBeNull();
  });

  it("shows the children to a signed-in user without redirecting", () => {
    useAuth.mockReturnValue(signedIn);

    render(
      <ProtectedRoute>
        <p>secret</p>
      </ProtectedRoute>,
    );

    expect(screen.getByText("secret")).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
  });
});
