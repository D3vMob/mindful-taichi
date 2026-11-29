// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Channels } from "~/server/db/schema";

vi.mock("~/lib/authFetch", () => ({
  authFetch: vi.fn(() =>
    Promise.resolve({
      json: () =>
        Promise.resolve({
          user: {
            uuid: "user-uuid-1",
            name: "Hanako",
            surname: "Yamada",
            email: "hanako@example.com",
            role: "admin",
            section: "alpha/beta",
          },
        }),
    }),
  ),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("~/lib/actions", () => ({ refreshUsers: vi.fn() }));
vi.mock("~/lib/firebase/auth", () => ({ handleCreateUserFirebase: vi.fn() }));
vi.mock("~/lib/sendMail", () => ({ sendMail: vi.fn() }));

import { CreateUpdateUser } from "./createUpdateUser";

const selections = [
  { id: 1, shortName: "alpha" },
  { id: 2, shortName: "beta" },
] as Channels[];

const input = (placeholder: string) =>
  screen.getByPlaceholderText<HTMLInputElement>(placeholder);

afterEach(cleanup);

describe("CreateUpdateUser", () => {
  it("shows the existing user's details when editing", async () => {
    render(
      <CreateUpdateUser
        params={{ idSlug: "user-uuid-1" }}
        selections={selections}
      />,
    );

    await waitFor(() => expect(input("姓を入力").value).toBe("Yamada"));
    // Let any follow-up render settle before asserting the rest.
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect({
      name: input("チャンネル名を入力").value,
      surname: input("姓を入力").value,
      email: input("メールアドレスを入力").value,
      role: screen.getAllByRole("combobox")[0]?.textContent,
      channels: screen.getAllByText(/^(alpha|beta)$/, { selector: "div" }).map((e) => e.textContent),
    }).toEqual({
      name: "Hanako",
      surname: "Yamada",
      email: "hanako@example.com",
      role: "管理者",
      channels: ["alpha", "beta"],
    });
  });

  it("starts with empty fields when creating a user", () => {
    render(<CreateUpdateUser params={{ idSlug: "0" }} selections={selections} />);

    expect([
      input("チャンネル名を入力").value,
      input("姓を入力").value,
      input("メールアドレスを入力").value,
    ]).toEqual(["", "", ""]);
  });
});
