import { getAuth } from "firebase-admin/auth";
import { describe, expect, it, vi } from "vitest";

import {
  createUserFirebase,
  deleteFirebaseUser,
  getFirebaseUserPhoto,
} from "./firebaseAdmin";

vi.mock(
  "firebase-admin/app",
  () => import("../../../test/firebase-admin-mock"),
);
vi.mock(
  "firebase-admin/auth",
  () => import("../../../test/firebase-admin-mock"),
);

describe("firebase admin", () => {
  it("creates and deletes an Auth account without a Firebase project", async () => {
    const created = await createUserFirebase("new@example.com");

    expect(created?.user.email).toBe("new@example.com");
    expect(created?.reset).toContain("reset");
    expect(created?.verify).toContain("verify");

    const uid = created.user.uid;
    expect(await getFirebaseUserPhoto(uid)).toBeNull();

    await deleteFirebaseUser(uid);

    await expect(getAuth().getUser(uid)).rejects.toMatchObject({
      code: "auth/user-not-found",
    });
  });
});
