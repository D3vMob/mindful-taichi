import "server-only";

import { db } from "~/server/db";
import { errorReason, isUniqueViolation } from "~/server/db/error-reason";

import { type NextApiRequest, type NextApiResponse } from "next";
import { eq } from "drizzle-orm";
import { type Users, users } from "~/server/db/schema";
import {
  getAdminAuth,
  countAdmins,
  revokeRefreshTokens,
  setCustomUserClaims,
} from "~/lib/firebase/firebaseAdmin";
import { resolveRole } from "~/lib/roles";
import type { UserRole } from "~/types/auth";
import type { Caller } from "~/server/auth/guard";

const ALREADY_EXISTS = "A User with this email or account already exists";


const PARTICIPANT_EDITABLE = new Set(["fav", "name", "surname"]);

const NO_ADMIN_LEFT = "This change would leave the site with no Admin";

/** True when a User with this Role is the site's last Admin, so they must keep the Role. */
const isOnlyAdmin = async (role: UserRole) =>
  role === "admin" && (await countAdmins()) <= 1;

const isAuthUserNotFound = (error: unknown) =>
  (error as { code?: string } | null)?.code === "auth/user-not-found";

/** The User's Auth account, or undefined for an orphan User record that has none. */
const findAuthAccount = (uid: string) =>
  getAdminAuth()
    .getUser(uid)
    .catch((error: unknown) => {
      if (isAuthUserNotFound(error)) return undefined;
      throw error;
    });

export const createUser = async (
  req: NextApiRequest,
  res: NextApiResponse,
  caller: Caller,
) => {
  const {
    name,
    surname,
    email: bodyEmail,
    section,
    uuid,
    role: bodyRole,
  } = req.body as Users;
  const isAdmin = caller.role === "admin";
  const role = isAdmin ? bodyRole : "user";
  const email = isAdmin ? bodyEmail : caller.email;

  if (!isAdmin && uuid && uuid !== caller.uid) {
    return res.status(403).json({ error: "Forbidden" });
  }

  if (!isAdmin && !email) {
    return res.status(400).json({ error: "Your account has no email address" });
  }

  if (!email || !uuid || !role) {
    return res.status(400).json({ error: "All fields are required" });
  }

  try {
    const result = await db
      .insert(users)
      .values({
        name: name ?? null,
        surname: surname ?? null,
        email,
        section: section ?? null,
        uuid,
        role,
      })
      .returning();
    res.status(200).json({ message: "User created successfully", result });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return res.status(409).json({ error: ALREADY_EXISTS });
    }
    console.error("Failed to create user:", errorReason(error));
    res.status(500).json({ error: "Failed to create user" });
  }
};

export const getUsers = async (req: NextApiRequest, res: NextApiResponse) => {
  try {
    const users = await db.query.users.findMany();
    res.status(200).json({ users });
  } catch (error) {
    console.error("Error fetching users:", errorReason(error));
    res.status(500).json({ error: "Internal Server Error" });
  }
};

export const getUserById = async (
  req: NextApiRequest,
  res: NextApiResponse,
) => {
  const { id } = req.query;

  if (!id || typeof id !== "string") {
    return res.status(400).json({ error: "Valid user ID is required" });
  }

  try {
    const user = await db.query.users.findFirst({
      where: eq(users.uuid, id),
    });

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    res.status(200).json({ user });
  } catch (error) {
    console.error("Error fetching user by ID:", errorReason(error));
    res.status(500).json({ error: "Internal Server Error" });
  }
};

export const updateUser = async (
  req: NextApiRequest,
  res: NextApiResponse,
  caller: Caller,
) => {
  if (caller.role !== "admin") {
    const body = (req.body ?? {}) as Record<string, unknown>;
    if (Object.keys(body).some((key) => !PARTICIPANT_EDITABLE.has(key))) {
      return res
        .status(403)
        .json({ error: "Participants may only change fav, name and surname" });
    }
  }
  const { id } = req.query;
  const { fav, name, surname, email, section, role } = req.body as Users;

  if (!id || typeof id !== "string") {
    return res.status(400).json({ error: "Valid user ID is required" });
  }

  if (role !== undefined && role !== "admin" && role !== "user") {
    return res.status(400).json({ error: "Role must be admin or user" });
  }

  try {
    const user = await db.query.users.findFirst({
      where: eq(users.uuid, id),
    });

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    let roleChanged = false;
    if (caller.role === "admin" && role) {
      const target = await findAuthAccount(id);
      if (target) {
        const currentRole = resolveRole(target.customClaims);
        roleChanged = role !== currentRole;
        if (roleChanged && (await isOnlyAdmin(currentRole))) {
          return res.status(409).json({ error: NO_ADMIN_LEFT });
        }
      }
    }

    const result = await db
      .update(users)
      .set({ fav, name, surname, email, section, role })
      .where(eq(users.uuid, id))
      .returning();

    if (roleChanged && role) {
      await setCustomUserClaims(id, { role });
      await revokeRefreshTokens(id);
    }

    res
      .status(200)
      .json({ message: "User favorite updated successfully", result });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return res.status(409).json({ error: ALREADY_EXISTS });
    }
    console.error("Error updating user favorite:", errorReason(error));
    res.status(500).json({ error: "Internal Server Error" });
  }
};

export const deleteUser = async (
  req: NextApiRequest,
  res: NextApiResponse,
  caller: Caller,
) => {
  const uuid = req.query.id;

  if (!uuid || typeof uuid !== "string") {
    return res.status(400).json({ error: "UUID is required" });
  }

  try {
    if (caller.role === "admin") {
      const target = await findAuthAccount(uuid);
      if (target && (await isOnlyAdmin(resolveRole(target.customClaims)))) {
        return res.status(409).json({ error: NO_ADMIN_LEFT });
      }
    }

    // Delete from database
    await db.delete(users).where(eq(users.uuid, uuid));

    // Delete from Firebase Auth (using admin SDK)
    await getAdminAuth()
      .deleteUser(uuid)
      .catch((error: unknown) => {
        if (!isAuthUserNotFound(error)) throw error;
      });

    return res.status(200).json({ message: "User deleted successfully" });
  } catch (error) {
    console.error("Error deleting user:", errorReason(error));
    return res.status(500).json({ error: "Failed to delete user" });
  }
};
