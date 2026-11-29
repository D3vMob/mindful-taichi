import { describe, expect, it } from "vitest";

import {
  createUser,
  deleteUser,
  getAllUsers,
  getUserByEmail,
  getUserById,
  updateUser,
} from "./usersQueries";

const makeUser = (uuid: string, email: string) => ({
  name: `Name ${uuid}`,
  surname: "Tester",
  role: "student",
  uuid,
  active: true,
  fav: [],
  email,
  section: "morning",
  createdAt: new Date("2024-01-01T00:00:00Z"),
  updatedAt: null,
});

describe("users queries", () => {
  it("a created user can be read back by uuid", async () => {
    await createUser({
      name: "Ada",
      surname: "Lovelace",
      role: "student",
      uuid: "firebase-uid-123",
      active: true,
      fav: [],
      email: "ada@example.com",
      section: "morning",
      createdAt: new Date("2024-01-01T00:00:00Z"),
      updatedAt: null,
    });

    const user = await getUserById("firebase-uid-123");

    expect(user).toMatchObject({
      name: "Ada",
      surname: "Lovelace",
      role: "student",
      uuid: "firebase-uid-123",
      active: true,
      email: "ada@example.com",
      section: "morning",
    });
  });

  it("lists only the current users, oldest first", async () => {
    const base = {
      surname: "Tester",
      role: "student",
      active: true,
      fav: [],
      section: "morning",
      updatedAt: null,
    };
    await createUser({ ...base, name: "Second", uuid: "uid-2", email: "2@example.com", createdAt: new Date("2024-02-01T00:00:00Z") });
    await createUser({ ...base, name: "Third", uuid: "uid-3", email: "3@example.com", createdAt: new Date("2024-03-01T00:00:00Z") });
    await createUser({ ...base, name: "First", uuid: "uid-1", email: "1@example.com", createdAt: new Date("2024-01-01T00:00:00Z") });

    const users = await getAllUsers();

    expect(users.map((u) => u.uuid)).toEqual(["uid-1", "uid-2", "uid-3"]);
  });

  it("finds a user by email", async () => {
    await createUser(makeUser("uid-a", "a@example.com"));
    await createUser(makeUser("uid-b", "b@example.com"));

    const found = await getUserByEmail("b@example.com");
    const missing = await getUserByEmail("nobody@example.com");

    expect(found?.uuid).toBe("uid-b");
    expect(missing).toBeUndefined();
  });

  it("updates a user and returns the new values", async () => {
    await createUser(makeUser("uid-a", "a@example.com"));
    const existing = await getUserById("uid-a");

    const updated = await updateUser(
      { ...existing!, name: "Renamed", section: "evening" },
      "uid-a",
    );
    const reread = await getUserById("uid-a");

    expect(updated).toHaveLength(1);
    expect(updated[0]).toMatchObject({ name: "Renamed", section: "evening" });
    expect(updated[0]!.updatedAt).not.toBeNull();
    expect(reread).toMatchObject({ name: "Renamed", section: "evening" });
  });

  it("deletes a user", async () => {
    await createUser(makeUser("uid-a", "a@example.com"));
    await createUser(makeUser("uid-b", "b@example.com"));

    await deleteUser("uid-a");

    expect(await getUserById("uid-a")).toBeUndefined();
    expect((await getAllUsers()).map((u) => u.uuid)).toEqual(["uid-b"]);
  });
});
