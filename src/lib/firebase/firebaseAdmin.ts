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
  const resetPasswordLink = await adminApp
    .auth()
    .generatePasswordResetLink(email);
  const verifyEmailLink = await adminApp
    .auth()
    .generateEmailVerificationLink(email);

  return { reset: resetPasswordLink, verify: verifyEmailLink, user: user };
}

export async function deleteFirebaseUser(uid: string) {
  const adminApp = admin.app();
  try {
    await adminApp.auth().deleteUser(uid);
  } catch (error) {
    console.error("Error deleting user:", error);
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
