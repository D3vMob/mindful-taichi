import "server-only";

import { randomBytes } from "node:crypto";
import {
  cert,
  getApps,
  initializeApp,
  type ServiceAccount,
} from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { env } from "~/env";
import { resolveRole } from "~/lib/roles";
import { type UserRole } from "~/types/auth";

const serviceAccount: ServiceAccount = {
  projectId: env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  privateKey: env.FIREBASE_ADMIN_SDK_PRIVATE_KEY.replace(/\\n/g, "\n").replace(
    /"/g,
    "",
  ),
  clientEmail: env.FIREBASE_ADMIN_SDK_CLIENT_EMAIL,
};

if (!getApps().length) {
  initializeApp({
    credential: cert(serviceAccount),
  });
}

export function getAdminAuth() {
  return getAuth();
}

// Set custom user claims
export async function setCustomUserClaims(
  uid: string,
  claims: { role: UserRole },
) {
  await getAdminAuth().setCustomUserClaims(uid, claims);
}

export async function revokeRefreshTokens(uid: string) {
  await getAdminAuth().revokeRefreshTokens(uid);
}

/** Number of Admins, counted from Auth account claims (never the User record mirror). */
export async function countAdmins(): Promise<number> {
  let count = 0;
  let pageToken: string | undefined;
  do {
    const page = await getAdminAuth().listUsers(1000, pageToken);
    count += page.users.filter(
      (u) => resolveRole(u.customClaims) === "admin",
    ).length;
    pageToken = page.pageToken;
  } while (pageToken);
  return count;
}

export async function createUserFirebase(email: string) {
  const user = await getAdminAuth().createUser({
    email,
    password: randomBytes(24).toString("base64url"),
    disabled: false,
    emailVerified: false,
  });
  let resetPasswordLink: string;
  let verifyEmailLink: string;
  try {
    resetPasswordLink = await getAdminAuth().generatePasswordResetLink(email);
    verifyEmailLink = await getAdminAuth().generateEmailVerificationLink(email);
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
  try {
    await getAdminAuth().deleteUser(uid);
    return true;
  } catch (error) {
    console.error("Error deleting user:", error);
    return false;
  }
}

export async function getFirebaseUserPhoto(uid: string) {
  try {
    const user = await getAdminAuth().getUser(uid);
    return user.photoURL;
  } catch (error) {
    console.error("Error getting user photo:", error);
    return null;
  }
}
