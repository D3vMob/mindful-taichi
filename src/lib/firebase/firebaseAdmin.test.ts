import { getAuth } from "firebase-admin/auth";
import { afterEach, describe, expect, it, vi } from "vitest";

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

describe("firebase admin initialization", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  async function loadFresh() {
    vi.resetModules();
    const fake = await import("firebase-admin/app");
    await import("./firebaseAdmin");
    return fake;
  }

  it("initializes the app once with a credential built from the env, restoring newlines and dropping quotes in the private key", async () => {
    vi.stubEnv("FIREBASE_ADMIN_SDK_PRIVATE_KEY", '"line1\\nline2"');

    const fake = await loadFresh();

    expect(fake.initializeApp).toHaveBeenCalledTimes(1);
    expect(fake.cert).toHaveBeenCalledWith({
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_ADMIN_SDK_CLIENT_EMAIL,
      privateKey: "line1\nline2",
    });
  });

  it("does not initialize a second app when one already exists", async () => {
    vi.resetModules();
    const fake = await import("firebase-admin/app");
    fake.initializeApp({});
    vi.mocked(fake.initializeApp).mockClear();

    await import("./firebaseAdmin");

    expect(vi.mocked(fake.initializeApp)).not.toHaveBeenCalled();
  });
});
