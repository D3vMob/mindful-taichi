import "server-only";

import { randomBytes } from "node:crypto";
import admin from "firebase-admin";
import { type ServiceAccount } from "firebase-admin";
import { env } from "~/env";
import { type UserRole } from "~/types/auth";

const serviceAccount: ServiceAccount = {
  projectId: env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  privateKey: env.FIREBASE_ADMIN_SDK_PRIVATE_KEY.replace(/\\n/g, "\n").replace(
    /"/g,
    "",
  ),
  clientEmail: env.FIREBASE_ADMIN_SDK_CLIENT_EMAIL,
};

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
  });
}

// Set custom user claims
export async function setCustomUserClaims(
  uid: string,
  claims: { role: UserRole },
) {
  await admin.app().auth().setCustomUserClaims(uid, claims);
}

export async function revokeRefreshTokens(uid: string) {
  await admin.app().auth().revokeRefreshTokens(uid);
}

export async function createUserFirebase(email: string) {
  const adminApp = admin.app();
  const user = await adminApp.auth().createUser({
    email,
    password: randomBytes(24).toString("base64url"),
    disabled: false,
    emailVerified: false,
  });
  let resetPasswordLink: string;
  let verifyEmailLink: string;
  try {
    resetPasswordLink = await adminApp.auth().generatePasswordResetLink(email);
    verifyEmailLink = await adminApp
      .auth()
      .generateEmailVerificationLink(email);
  } catch (error) {
    await discardAuthAccount(user.uid, error);
    throw error;
  }

  return { reset: resetPasswordLink, verify: verifyEmailLink, user: user };
}

// Removes an Auth account whose create failed part-way. If that removal fails
// too, the account is logged as orphaned so it can be removed by hand.
export async function discardAuthAccount(uid: string, cause: unknown) {
  if (!(await deleteFirebaseUser(uid))) {
    console.error(`Orphaned Auth account ${uid}: needs manual removal.`, cause);
  }
}

export async function deleteFirebaseUser(uid: string): Promise<boolean> {
  const adminApp = admin.app();
  try {
    await adminApp.auth().deleteUser(uid);
    return true;
  } catch (error) {
    console.error("Error deleting user:", error);
    return false;
  }
}

export async function getFirebaseUserPhoto(uid: string) {
  const adminApp = admin.app();
  try {
    const user = await adminApp.auth().getUser(uid);
    return user.photoURL;
  } catch (error) {
    console.error("Error getting user photo:", error);
    return null;
  }
}

export { admin };
