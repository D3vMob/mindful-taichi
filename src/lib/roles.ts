import type { UserRole } from "~/types/auth";

/** A User's Role from their token claims: Admin only on an explicit admin claim, Participant otherwise. */
export function resolveRole(
  claims: Record<string, unknown> | undefined,
): UserRole {
  return claims?.role === "admin" ? "admin" : "user";
}
