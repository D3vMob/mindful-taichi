import { type User } from "firebase/auth";
import { updateProfile } from "firebase/auth";
import { authFetch } from "~/lib/authFetch";
import type { UserRole } from "~/types/auth";

export const updateUserPhoto = async (user: User, url: string) => {
  try {
    await updateProfile(user, {
      photoURL: url,
    });
  } catch (error) {
    console.error("Error updating user photo:", error);
  }
};

export const updateUserName = async (user: User, name: string) => {
  try {
    await updateProfile(user, {
      displayName: name,
    });
  } catch (error) {
    console.error("Error updating user name:", error);
  }
};

// client-side function to request setting custom claims
export type Result = {
  user: { uid: string; reset: string; verify: string };
};

export type CreateUserInput = {
  email: string;
  name?: string;
  surname?: string;
  section?: string;
  role: UserRole;
};

export async function handleCustomClaim(
  uid: string,
  claims: { role: UserRole },
): Promise<void> {
  await authFetch("/api/setCustomClaims", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ uid, claims }),
  });
}

export async function handleCreateUserFirebase(
  input: CreateUserInput,
): Promise<Result> {
  const response = await authFetch("/api/createUserFirebase", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });
  return (await response.json()) as Result;
}
