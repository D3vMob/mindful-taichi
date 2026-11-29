import { isValidElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { seedIdToken } from "../../../../../../../test/firebase-admin-mock";
import { ID_TOKEN_COOKIE } from "~/lib/idTokenCookie";
import { deleteUser } from "~/server/usersQueries";
import UserDetailsPage from "./page";

vi.mock(
  "firebase-admin/app",
  () => import("../../../../../../../test/firebase-admin-mock"),
);
vi.mock(
  "firebase-admin/auth",
  () => import("../../../../../../../test/firebase-admin-mock"),
);

const cookieJar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: () =>
    Promise.resolve({
      get: (name: string) => {
        const value = cookieJar.get(name);
        return value === undefined ? undefined : { name, value };
      },
    }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
vi.mock("~/server/usersQueries", () => ({
  getUserById: vi.fn(() => Promise.resolve(undefined)),
  deleteUser: vi.fn(() => Promise.resolve()),
}));

/** Finds the `action` of the first <form> in a rendered element tree. */
function findFormAction(node: ReactNode): (() => Promise<void>) | undefined {
  if (!isValidElement(node)) return undefined;
  const props = node.props as {
    action?: () => Promise<void>;
    children?: ReactNode;
  };
  if (node.type === "form") return props.action;
  const children = Array.isArray(props.children)
    ? (props.children as ReactNode[])
    : [props.children];
  for (const child of children) {
    const found = findFormAction(child);
    if (found) return found;
  }
  return undefined;
}

describe("user details page delete action", () => {
  it("refuses to delete a user once the Admin session is gone", async () => {
    seedIdToken("admin", { uid: "a1", role: "admin" });
    cookieJar.set(ID_TOKEN_COOKIE, "admin");
    const page = await UserDetailsPage({
      params: Promise.resolve({ adminSlug: "42", nameSlug: "7" }),
    });
    const action = findFormAction(page);
    cookieJar.clear();

    await expect(action?.()).rejects.toThrow(
      "REDIRECT:/login?next=%2Fnav%2Fadmin%2F42%2Fuser%2F7",
    );
    expect(deleteUser).not.toHaveBeenCalled();
  });
});
