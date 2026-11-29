import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getAdminAuth } from "~/lib/firebase/firebaseAdmin";
import { ID_TOKEN_COOKIE } from "~/lib/idTokenCookie";
import { resolveRole } from "~/lib/roles";

/** Ensures the request carries a valid Admin session cookie; redirects otherwise. */
export async function requireAdmin(): Promise<{ uid: string }> {
  const token = (await cookies()).get(ID_TOKEN_COOKIE)?.value;
  if (!token) redirect("/login");

  let decoded: { uid: string } & Record<string, unknown>;
  try {
    decoded = await getAdminAuth().verifyIdToken(token, true);
  } catch {
    redirect("/login");
  }

  if (resolveRole(decoded) !== "admin") redirect("/unauthorized");
  return { uid: decoded.uid };
}
