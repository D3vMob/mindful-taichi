import { describe, expect, it, vi } from "vitest";

import admin, {
  seedFirebaseUser,
  seedIdToken,
} from "../../../test/firebase-admin-mock";
import { postAs } from "../../../test/api-request";
import handler from "./setCustomClaims";

vi.mock("firebase-admin", () => import("../../../test/firebase-admin-mock"));

const post = postAs(handler);

describe("POST /api/setCustomClaims", () => {
  it("answers 403 to a Participant and leaves the target's claims unchanged", async () => {
    seedIdToken("p1-token", { uid: "p1", role: "user" });
    seedFirebaseUser({ uid: "target" });

    const result = await post("p1-token", {
      uid: "target",
      claims: { role: "admin" },
    });

    const target = await admin.auth().getUser("target");
    expect(result.status).toBe(403);
    expect(target.customClaims).toBeUndefined();
  });

  it("lets an Admin set the target's role and revokes its refresh tokens", async () => {
    seedIdToken("a1-token", { uid: "a1", role: "admin" });
    seedFirebaseUser({ uid: "target" });

    const result = await post("a1-token", {
      uid: "target",
      claims: { role: "admin" },
    });

    const target = await admin.auth().getUser("target");
    expect(result.status).toBe(200);
    expect(target.customClaims).toEqual({ role: "admin" });
    expect(target.tokensValidAfterTime).toBeDefined();
  });

  it("answers 400 to an Admin sending an unknown role and leaves the claims unchanged", async () => {
    seedIdToken("a1-token", { uid: "a1", role: "admin" });
    seedFirebaseUser({ uid: "target" });

    const result = await post("a1-token", {
      uid: "target",
      claims: { role: "guest" },
    });

    const target = await admin.auth().getUser("target");
    expect(result.status).toBe(400);
    expect(result.body).toEqual({ error: expect.any(String) });
    expect(target.customClaims).toBeUndefined();
  });
});
