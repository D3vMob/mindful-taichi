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
type FakeUser = {
  uid: string;
  getIdToken: (force: boolean) => Promise<string>;
};
const makeCurrentUser = (): FakeUser => ({
  uid: "u1",
  getIdToken: (force: boolean) => getIdToken(force),
});
let currentUser: FakeUser | null = makeCurrentUser();
vi.mock("~/lib/firebase/firebase", () => ({
  auth: {
    get currentUser() {
      return currentUser;
    },
  },
}));
vi.mock("~/services/authService", () => ({
  authService: { signIn: (data: unknown) => signIn(data) },
}));

import { ID_TOKEN_COOKIE } from "~/lib/idTokenCookie";
import { type LoginGate as LoginGateComponent } from "./LoginGate";

// Re-imported per test: LoginGate keeps its auto-return marker in a module
// variable, which would otherwise leak from one test into the next.
let LoginGate: typeof LoginGateComponent;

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

beforeEach(async () => {
  vi.resetModules();
  ({ LoginGate } = await import("./LoginGate"));
  replace.mockReset();
  push.mockReset();
  signIn.mockReset();
  getIdToken.mockReset();
  useAuth.mockReset();
  currentUser = makeCurrentUser();
  sessionStorage.clear();
  document.cookie = `${ID_TOKEN_COOKIE}=; Path=/; Max-Age=0`;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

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
    expect(getIdToken).toHaveBeenCalledWith(true);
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

  it("does not return or write a cookie when a user signs up from the gate", async () => {
    getIdToken.mockResolvedValue("fresh-token");
    useAuth.mockReturnValue(signedOut);
    const { rerender } = render(<LoginGate next="/nav/admin" />);

    useAuth.mockReturnValue(signedIn);
    rerender(<LoginGate next="/nav/admin" />);
    useAuth.mockReturnValue(signedOut);
    rerender(<LoginGate next="/nav/admin" />);

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(replace).not.toHaveBeenCalled();
    expect(cookie()).toBeUndefined();
    expect(signInForm()).not.toBeNull();
  });

  it("shows the form without a cookie or redirect when the user signs out during the refresh", async () => {
    let resolveToken: (token: string) => void = () => undefined;
    getIdToken.mockReturnValue(
      new Promise<string>((resolve) => {
        resolveToken = resolve;
      }),
    );
    useAuth.mockReturnValue(signedIn);
    render(<LoginGate next="/nav/admin" />);

    currentUser = null;
    resolveToken("fresh-token");

    await waitFor(() => expect(signInForm()).not.toBeNull());
    expect(replace).not.toHaveBeenCalled();
    expect(cookie()).toBeUndefined();
  });

  it("does not return or write a cookie when a different user signs in after the refresh failed", async () => {
    getIdToken.mockRejectedValue(new Error("auth/user-token-expired"));
    useAuth.mockReturnValue(signedIn);
    const { rerender } = render(<LoginGate next="/nav/admin" />);
    await waitFor(() => expect(signInForm()).not.toBeNull());
    expect(getIdToken).toHaveBeenCalledWith(true);

    getIdToken.mockResolvedValue("u2-token");
    currentUser = { ...makeCurrentUser(), uid: "u2" };
    useAuth.mockReturnValue({
      ...signedIn,
      user: { ...signedIn.user!, uid: "u2" },
    });
    rerender(<LoginGate next="/nav/admin" />);

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(replace).not.toHaveBeenCalled();
    expect(cookie()).toBeUndefined();
  });

  describe("when the gate returns to the same next again", () => {
    const returnOnce = async (next: string) => {
      getIdToken.mockResolvedValue("fresh-token");
      useAuth.mockReturnValue(signedIn);
      render(<LoginGate next={next} />);
      await waitFor(() => expect(replace).toHaveBeenCalledWith(next));
      cleanup();
      replace.mockReset();
      getIdToken.mockReset();
    };

    it("shows the sign-in form with an error instead of returning again to the same next", async () => {
      await returnOnce("/nav/admin");
      getIdToken.mockResolvedValue("fresh-token");
      render(<LoginGate next="/nav/admin" />);

      await waitFor(() => expect(signInForm()).not.toBeNull());
      expect(screen.getByRole("alert").textContent).toBe(
        "セッションを確認できませんでした。もう一度サインインしてください。",
      );
      expect(replace).not.toHaveBeenCalled();
      expect(getIdToken).not.toHaveBeenCalled();
    });

    it("returns on the first arrival and shows the error on the second when sessionStorage is unavailable", async () => {
      const unavailable = () => {
        throw new Error("sessionStorage is unavailable");
      };
      vi.spyOn(Storage.prototype, "getItem").mockImplementation(unavailable);
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(unavailable);

      await returnOnce("/nav/storage-unavailable");
      expect(cookie()).toBe("fresh-token");

      getIdToken.mockResolvedValue("fresh-token");
      render(<LoginGate next="/nav/storage-unavailable" />);

      await waitFor(() => expect(signInForm()).not.toBeNull());
      expect(screen.getByRole("alert").textContent).toBe(
        "セッションを確認できませんでした。もう一度サインインしてください。",
      );
      expect(replace).not.toHaveBeenCalled();
    });

    it("returns on the first arrival and shows the error on the second when sessionStorage reads work but writes fail", async () => {
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new Error("QuotaExceededError");
      });

      await returnOnce("/nav/write-blocked");
      expect(cookie()).toBe("fresh-token");

      getIdToken.mockResolvedValue("fresh-token");
      render(<LoginGate next="/nav/write-blocked" />);

      await waitFor(() => expect(signInForm()).not.toBeNull());
      expect(screen.getByRole("alert").textContent).toBe(
        "セッションを確認できませんでした。もう一度サインインしてください。",
      );
      expect(replace).not.toHaveBeenCalled();
    });

    it("still returns to a different next", async () => {
      await returnOnce("/nav/admin");
      getIdToken.mockResolvedValue("fresh-token");
      render(<LoginGate next="/nav/admin/x" />);

      await waitFor(() => expect(replace).toHaveBeenCalledWith("/nav/admin/x"));
    });

    it("returns again once the window has passed", async () => {
      const now = vi.spyOn(Date, "now");
      now.mockReturnValue(1_000_000);
      await returnOnce("/nav/admin");
      now.mockReturnValue(1_000_000 + 31_000);
      getIdToken.mockResolvedValue("fresh-token");
      render(<LoginGate next="/nav/admin" />);

      await waitFor(() => expect(replace).toHaveBeenCalledWith("/nav/admin"));
    });
  });
});
