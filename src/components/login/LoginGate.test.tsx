// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type AuthStatus } from "~/types/auth";

const replace = vi.fn();
const push = vi.fn();
const signIn = vi.fn<(data: unknown) => Promise<unknown>>();
const getIdToken = vi.fn<(force: boolean) => Promise<string>>();
const useAuth = vi.fn<() => AuthStatus>();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push }),
}));
vi.mock("~/context/authContext", () => ({ useAuth: () => useAuth() }));
vi.mock("~/lib/firebase/firebase", () => ({
  auth: { currentUser: { getIdToken: (force: boolean) => getIdToken(force) } },
}));
vi.mock("~/services/authService", () => ({
  authService: { signIn: (data: unknown) => signIn(data) },
}));

import { ID_TOKEN_COOKIE } from "~/lib/idTokenCookie";
import { LoginGate } from "./LoginGate";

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
const signedOut = { user: null, loading: false, error: null };
const loading = { user: null, loading: true, error: null };

const signInForm = () => screen.queryByPlaceholderText("メール");
const cookie = () =>
  document.cookie
    .split("; ")
    .find((c) => c.startsWith(`${ID_TOKEN_COOKIE}=`))
    ?.split("=")[1];

beforeEach(() => {
  replace.mockReset();
  push.mockReset();
  signIn.mockReset();
  getIdToken.mockReset();
  useAuth.mockReset();
  document.cookie = `${ID_TOKEN_COOKIE}=; Path=/; Max-Age=0`;
});
afterEach(cleanup);

describe("LoginGate", () => {
  it("sends a signed-in user back to next with a fresh cookie and never shows the form", async () => {
    getIdToken.mockResolvedValue("fresh-token");
    useAuth.mockReturnValue(loading);
    const { container, rerender } = render(<LoginGate next="/nav/admin" />);

    expect(signInForm()).toBeNull();
    expect(container.querySelector(".animate-spin")).not.toBeNull();

    useAuth.mockReturnValue(signedIn);
    rerender(<LoginGate next="/nav/admin" />);

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/nav/admin"));
    expect(getIdToken).toHaveBeenCalledWith(true);
    expect(cookie()).toBe("fresh-token");
    expect(signInForm()).toBeNull();
  });

  it("falls back to the home page when next points to another origin", async () => {
    getIdToken.mockResolvedValue("fresh-token");
    useAuth.mockReturnValue(signedIn);
    render(<LoginGate next="//evil.example" />);

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/"));
  });

  it("shows the sign-in form without redirecting when the token refresh fails", async () => {
    getIdToken.mockRejectedValue(new Error("auth/user-token-expired"));
    useAuth.mockReturnValue(signedIn);
    render(<LoginGate next="/nav/admin" />);

    await waitFor(() => expect(signInForm()).not.toBeNull());
    expect(replace).not.toHaveBeenCalled();
  });

  it("takes a user who signs in to next", async () => {
    signIn.mockResolvedValue(undefined);
    useAuth.mockReturnValue(signedOut);
    render(<LoginGate next="/nav/admin" />);

    fireEvent.change(screen.getByPlaceholderText("メール"), {
      target: { value: "a@example.com" },
    });
    fireEvent.change(screen.getByPlaceholderText("パスワード"), {
      target: { value: "password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "サインイン" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/nav/admin"));
  });
});
