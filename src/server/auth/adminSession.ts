import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getAdminAuth } from "~/lib/firebase/firebaseAdmin";
import { ID_TOKEN_COOKIE } from "~/lib/idTokenCookie";
import { resolveRole } from "~/lib/roles";

function loginUrl(nextPath: string): string {
  return `/login?${new URLSearchParams({ next: nextPath })}`;
}

/** Ensures the request carries a valid Admin session cookie; redirects otherwise. */
export async function requireAdmin(nextPath: string): Promise<{ uid: string }> {
  const token = (await cookies()).get(ID_TOKEN_COOKIE)?.value;
  if (!token) redirect(loginUrl(nextPath));

  let decoded: { uid: string } & Record<string, unknown>;
  try {
    decoded = await getAdminAuth().verifyIdToken(token, true);
  } catch {
    redirect(loginUrl(nextPath));
  }

  if (resolveRole(decoded) !== "admin") redirect("/unauthorized");
  return { uid: decoded.uid };
}
