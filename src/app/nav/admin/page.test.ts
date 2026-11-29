import { describe, expect, it, vi } from "vitest";

import { getAllUsers } from "~/server/usersQueries";
import { getAllPlaylists } from "~/server/channelsQueries";
import AdminPage from "./page";

vi.mock(
  "firebase-admin/app",
  () => import("../../../../test/firebase-admin-mock"),
);
vi.mock(
  "firebase-admin/auth",
  () => import("../../../../test/firebase-admin-mock"),
);
vi.mock("next/headers", () => ({
  cookies: () => Promise.resolve({ get: () => undefined }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
vi.mock("~/components/ProtectedRoute", () => ({
  ProtectedRoute: ({ children }: { children: unknown }) => children,
}));
vi.mock("~/server/usersQueries", () => ({
  getAllUsers: vi.fn(() => Promise.resolve([])),
}));
vi.mock("~/server/channelsQueries", () => ({
  getAllPlaylists: vi.fn(() => Promise.resolve([])),
}));

describe("admin list page", () => {
  it("redirects an anonymous request to /login without reading any data", async () => {
    await expect(AdminPage()).rejects.toThrow(
      "REDIRECT:/login?next=%2Fnav%2Fadmin",
    );

    expect(getAllUsers).not.toHaveBeenCalled();
    expect(getAllPlaylists).not.toHaveBeenCalled();
  });
});
